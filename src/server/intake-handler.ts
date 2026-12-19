import { isIP } from "node:net";
import { descriptionSchema, MAX_DESCRIPTION } from "../domain/intake.ts";
import type { reserveRequest } from "./limits.ts";
import { makePayload, MAX_CALL_MICROS, readSuggestions } from "./openai.ts";

export type IntakeServices = {
  apiKey: string;
  reserve: (micros: number) => ReturnType<typeof reserveRequest>;
  send: typeof fetch;
  timeoutMs?: number;
};

const privateHeaders = { "Cache-Control": "no-store" };
const maxBytes = 8192;
const tooLarge = Symbol("too large");

export function requestIP(headers: Headers, vercel: boolean) {
  // Local development uses one shared bucket. Never trust client IP headers there.
  if (!vercel) return "127.0.0.1";
  const ip = headers.get("x-vercel-forwarded-for") ?? "";
  return isIP(ip) ? ip : "";
}

function error(status: number, code: string) {
  return Response.json({ error: code }, { status, headers: privateHeaders });
}

async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > maxBytes) return tooLarge;
  const reader = request.body?.getReader();
  if (!reader) return null;
  // Count real bytes too, including chunked bodies with no Content-Length.
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > maxBytes) {
        void reader.cancel().catch(() => {});
        return tooLarge;
      }
      bytes.set(value, size);
      size += value.length;
    }
    const input = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)),
    );
    if (typeof input?.description === "string" && input.description.length > MAX_DESCRIPTION)
      return tooLarge;
    return descriptionSchema.safeParse(input).data;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function handleIntake(request: Request, services: IntakeServices | null) {
  if (!services) return error(503, "disabled");
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json" || request.headers.get("sec-fetch-site") === "cross-site") {
    return error(400, "invalid_input");
  }
  const data = await readBody(request);
  if (data === tooLarge) return error(413, "too_large");
  if (!data) return error(400, "invalid_input");
  if (request.signal.aborted) return error(504, "timeout");

  try {
    const decision = await services.reserve(MAX_CALL_MICROS);
    if (decision === "daily_limit" || decision === "rate_limit") return error(429, decision);
    if (decision !== "allowed") return error(503, "unavailable");
  } catch {
    return error(503, "unavailable");
  }

  const signal = AbortSignal.any([
    request.signal,
    AbortSignal.timeout(services.timeoutMs ?? 10_000),
  ]);
  try {
    signal.throwIfAborted();
    const response = await services.send("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${services.apiKey}`,
      },
      signal,
      redirect: "error",
      cache: "no-store",
      body: JSON.stringify(makePayload(data.description)),
    });
    if (!response.ok) return error(503, "unavailable");
    const parsed = readSuggestions(await response.json(), data.description);
    if (!parsed) return error(502, "invalid_output");
    return Response.json(parsed, { headers: privateHeaders });
  } catch {
    if (signal.aborted) return error(504, "timeout");
    return error(503, "unavailable");
  }
}

import { error, privateHeaders, readBody, tooLarge } from "./request.ts";
import { descriptionSchema, MAX_DESCRIPTION } from "../domain/intake.ts";
import type { reserveRequest } from "./limits.ts";
import { makePayload, MAX_CALL_MICROS, readSuggestions } from "./openai.ts";

export type IntakeServices = {
  apiKey: string;
  reserve: (micros: number) => ReturnType<typeof reserveRequest>;
  send: typeof fetch;
  timeoutMs?: number;
};

export async function handleIntake(request: Request, services: IntakeServices | null) {
  if (!services) return error(503, "disabled");
  const input = await readBody(request);
  if (
    input === tooLarge ||
    (typeof input === "object" &&
      input !== null &&
      "description" in input &&
      typeof input.description === "string" &&
      input.description.length > MAX_DESCRIPTION)
  ) {
    return error(413, "too_large");
  }
  const data = descriptionSchema.safeParse(input).data;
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

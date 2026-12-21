import { isIP } from "node:net";

export const privateHeaders = { "Cache-Control": "no-store" };
const maxBytes = 8192;
export const tooLarge = Symbol("too large");

export function requestIP(headers: Headers, vercel: boolean) {
  // Local development uses one shared bucket. Never trust client IP headers there.
  if (!vercel) return "127.0.0.1";
  const ip = headers.get("x-vercel-forwarded-for") ?? "";
  return isIP(ip) ? ip : "";
}

export function error(status: number, code: string) {
  return Response.json({ error: code }, { status, headers: privateHeaders });
}

export async function readBody(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json" || request.headers.get("sec-fetch-site") === "cross-site") {
    return null;
  }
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
    return input;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

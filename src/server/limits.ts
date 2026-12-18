import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { Pool } from "pg";

type RequestCost = { kind: "lead" } | { kind: "intake"; maxCostMicros: number };
type Decision = "allowed" | "rate_limit" | "daily_limit" | "unavailable";

// The server supplies the trusted IP, a private key and an upper bound on the
// cost. Only a successful reservation may be followed by a provider call.
export async function reserveRequest(
  db: Pick<Pool, "query">,
  ip: string,
  secret: string | undefined,
  request: RequestCost,
): Promise<Decision> {
  const version = isIP(ip);
  if (!version || !secret || secret.length < 32) return "unavailable";
  const cost = request.kind === "intake" ? request.maxCostMicros : 0;
  if (request.kind === "intake" && (!Number.isSafeInteger(cost) || cost < 1 || cost > 5_000_000)) {
    return "unavailable";
  }
  try {
    const address = version === 6 ? new URL(`http://[${ip}]`).hostname : ip;
    const key = createHmac("sha256", secret).update(`${request.kind}|${address}`).digest();
    const { rows } = await db.query<{ decision: string }>(
      "SELECT inferwise_reserve($1, $2, $3) AS decision",
      [request.kind, key, cost],
    );
    const result = rows[0]?.decision;
    if (result === "allowed" || result === "daily_limit" || result === "rate_limit") return result;
  } catch {
    // A lost response could mean the reservation succeeded. Never retry a paid call here.
  }
  return "unavailable";
}

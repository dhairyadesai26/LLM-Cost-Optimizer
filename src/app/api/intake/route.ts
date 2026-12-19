import "server-only";
import { Pool } from "pg";
import { handleIntake, requestIP } from "../../../server/intake-handler";
import { reserveRequest } from "../../../server/limits";

export const runtime = "nodejs";

let pool: Pool | undefined;

function database(connectionString: string) {
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 3,
      connectionTimeoutMillis: 2000,
      query_timeout: 2500,
      idleTimeoutMillis: 10_000,
    });
    // Idle connection errors must not crash the process or reveal connection details.
    pool.on("error", () => console.error("Idle database connection lost."));
  }
  return pool;
}

export async function POST(request: Request) {
  const { OPENAI_API_KEY, DATABASE_URL, RATE_LIMIT_SECRET, INFERWISE_AI_ENABLED } = process.env;
  if (INFERWISE_AI_ENABLED !== "true" || !OPENAI_API_KEY || !DATABASE_URL || !RATE_LIMIT_SECRET) {
    return handleIntake(request, null);
  }
  const ip = requestIP(request.headers, process.env.VERCEL === "1");
  return handleIntake(request, {
    apiKey: OPENAI_API_KEY,
    send: fetch,
    reserve: (maxCostMicros) =>
      reserveRequest(database(DATABASE_URL), ip, RATE_LIMIT_SECRET, {
        kind: "intake",
        maxCostMicros,
      }),
  });
}

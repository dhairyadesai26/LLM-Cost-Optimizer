import "server-only";
import { database } from "../../../server/database";
import { requestIP } from "../../../server/request";
import { handleIntake } from "../../../server/intake-handler";
import { reserveRequest } from "../../../server/limits";

export const runtime = "nodejs";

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

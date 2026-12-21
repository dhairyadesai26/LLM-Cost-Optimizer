import "server-only";
import { database } from "../../../server/database";
import { privateHeaders, requestIP } from "../../../server/request";
import { handleIntake } from "../../../server/intake-handler";
import { reserveRequest } from "../../../server/limits";

export const runtime = "nodejs";

function configuration() {
  const { OPENAI_API_KEY, DATABASE_URL, RATE_LIMIT_SECRET, INFERWISE_AI_ENABLED } = process.env;
  if (
    INFERWISE_AI_ENABLED !== "true" ||
    !OPENAI_API_KEY ||
    !DATABASE_URL ||
    !RATE_LIMIT_SECRET ||
    RATE_LIMIT_SECRET.length < 32
  ) {
    return null;
  }
  return { OPENAI_API_KEY, DATABASE_URL, RATE_LIMIT_SECRET };
}

export function GET() {
  return Response.json({ enabled: configuration() !== null }, { headers: privateHeaders });
}

export async function POST(request: Request) {
  const settings = configuration();
  if (!settings) return handleIntake(request, null);
  const { OPENAI_API_KEY, DATABASE_URL, RATE_LIMIT_SECRET } = settings;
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

import "server-only";
import { z } from "zod";
import { database } from "../../../server/database";
import { emailOrigin, handleLead } from "../../../server/lead-handler";
import { markAccepted, saveLead } from "../../../server/lead-store";
import { reserveRequest } from "../../../server/limits";
import { privateHeaders, requestIP } from "../../../server/request";

export const runtime = "nodejs";

function configuration() {
  const {
    INFERWISE_EMAIL_ENABLED,
    DATABASE_URL,
    RATE_LIMIT_SECRET,
    RESEND_API_KEY,
    RESEND_FROM,
    SITE_URL,
    VERCEL_PROJECT_PRODUCTION_URL,
  } = process.env;
  const origin = emailOrigin(
    SITE_URL ||
      (VERCEL_PROJECT_PRODUCTION_URL ? `https://${VERCEL_PROJECT_PRODUCTION_URL}` : undefined),
  );
  const from = z.email().safeParse(RESEND_FROM).data;
  if (
    INFERWISE_EMAIL_ENABLED !== "true" ||
    !DATABASE_URL ||
    !RATE_LIMIT_SECRET ||
    RATE_LIMIT_SECRET.length < 32 ||
    !RESEND_API_KEY ||
    !from ||
    !origin
  )
    return null;
  return { origin, from, DATABASE_URL, RATE_LIMIT_SECRET, RESEND_API_KEY };
}

export function GET() {
  return Response.json({ enabled: configuration() !== null }, { headers: privateHeaders });
}

export async function POST(request: Request) {
  const settings = configuration();
  if (!settings) return handleLead(request, null);
  const { origin, from, DATABASE_URL, RATE_LIMIT_SECRET, RESEND_API_KEY } = settings;

  const db = database(DATABASE_URL);
  const ip = requestIP(request.headers, process.env.VERCEL === "1");
  return handleLead(request, {
    origin,
    from,
    apiKey: RESEND_API_KEY,
    send: fetch,
    reserve: () => reserveRequest(db, ip, RATE_LIMIT_SECRET, { kind: "lead" }),
    save: (lead, savings) => saveLead(db, lead, savings),
    accepted: (id) => markAccepted(db, id),
  });
}

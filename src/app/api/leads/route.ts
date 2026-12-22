import "server-only";
import { reserveMail } from "../../../server/accounts";
import { database } from "../../../server/database";
import { emailOrigin, handleLead } from "../../../server/lead-handler";
import { markAccepted, saveLead } from "../../../server/lead-store";
import { reserveRequest } from "../../../server/limits";
import { mailConfig } from "../../../server/mail-config";
import { privateHeaders, requestIP } from "../../../server/request";

export const runtime = "nodejs";

function configuration() {
  const mail = mailConfig();
  const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  const origin = emailOrigin(
    SITE_URL ||
      (VERCEL_PROJECT_PRODUCTION_URL ? `https://${VERCEL_PROJECT_PRODUCTION_URL}` : undefined),
  );
  return mail && origin ? { ...mail, origin } : null;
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
    reserve: async () => {
      const decision = await reserveRequest(db, ip, RATE_LIMIT_SECRET, { kind: "lead" });
      if (decision !== "allowed") return decision;
      return (await reserveMail(db)) ? "allowed" : "rate_limit";
    },
    save: (lead, savings) => saveLead(db, lead, savings),
    accepted: (id) => markAccepted(db, id),
  });
}

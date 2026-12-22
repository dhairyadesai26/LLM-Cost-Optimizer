import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readReport } from "../../../domain/share";
import {
  cancelCode,
  changeLibrary,
  deleteAccount,
  issueCode,
  library,
  signOut,
  verifyCode,
} from "../../../server/accounts";
import { sendCode } from "../../../server/code-mail";
import { database } from "../../../server/database";
import { emailOrigin } from "../../../server/lead-handler";
import { mailConfig } from "../../../server/mail-config";
import { error, privateHeaders, readBody, requestIP, tooLarge } from "../../../server/request";

export const runtime = "nodejs";

const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("send"), email: z.string().trim().max(254).pipe(z.email()) }),
  z.strictObject({ action: z.literal("verify"), code: z.string().regex(/^\d{8}$/) }),
  z.strictObject({ action: z.enum(["save", "remove"]), token: z.string().max(1800) }),
  z.strictObject({ action: z.enum(["logout", "delete"]) }),
]);

function config() {
  const mail = mailConfig();
  const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL, VERCEL } = process.env;
  const canonical =
    SITE_URL ||
    (VERCEL_PROJECT_PRODUCTION_URL ? `https://${VERCEL_PROJECT_PRODUCTION_URL}` : undefined);
  const local =
    VERCEL !== "1" && canonical && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(canonical);
  const origin = local ? canonical : emailOrigin(canonical);
  if (!mail || !origin) return null;
  const prefix = local ? "iw-" : "__Host-iw-";
  return {
    ...mail,
    origin,
    session: `${prefix}session`,
    ticket: `${prefix}challenge`,
    secure: !local,
  };
}

const ok = (data: object) => NextResponse.json(data, { headers: privateHeaders });
const cookie = (secure: boolean, maxAge: number) => ({
  httpOnly: true,
  secure,
  sameSite: "strict" as const,
  path: "/",
  maxAge,
});
function key(req: NextRequest, name: string) {
  const value = req.cookies.get(name)?.value;
  return value && /^[a-zA-Z0-9_-]{43}$/.test(value) ? value : undefined;
}

export async function GET(req: NextRequest) {
  const settings = config();
  if (!settings) return ok({ enabled: false });
  const session = key(req, settings.session);
  if (!session) return ok({ enabled: true, reports: null });
  try {
    const reports = await library(database(settings.DATABASE_URL), session);
    return ok({ enabled: true, reports: reports ?? null });
  } catch {
    return error(503, "unavailable");
  }
}

export async function POST(req: NextRequest) {
  const settings = config();
  if (!settings) return error(503, "disabled");
  if (
    req.headers.get("origin") !== settings.origin ||
    (req.headers.has("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin")
  )
    return error(403, "origin");
  const raw = await readBody(req);
  if (raw === tooLarge) return error(413, "too_large");
  const input = command.safeParse(raw).data;
  if (!input) return error(400, "invalid_input");
  const session = key(req, settings.session);
  const { secure, RATE_LIMIT_SECRET: secret } = settings;
  try {
    const db = database(settings.DATABASE_URL);
    if (input.action === "send") {
      const ip = requestIP(req.headers, process.env.VERCEL === "1");
      const challenge = await issueCode(db, ip, input.email, secret);
      if (!challenge) return error(429, "rate_limit");
      if (
        req.signal.aborted ||
        !(await sendCode(
          fetch,
          settings.RESEND_API_KEY,
          settings.from,
          input.email,
          challenge.code,
        ))
      ) {
        await cancelCode(db, challenge.ticket);
        return error(502, "mail_unavailable");
      }
      const res = ok({ sent: true });
      res.cookies.set(settings.ticket, challenge.ticket, cookie(secure, 600));
      return res;
    }
    if (input.action === "verify") {
      const ticket = key(req, settings.ticket);
      if (!ticket) return error(401, "invalid_code");
      const token = await verifyCode(db, secret, ticket, input.code, session);
      if (!token) return error(401, "invalid_code");
      const res = ok({ reports: await library(db, token) });
      res.cookies.set(settings.session, token, cookie(secure, 43200));
      res.cookies.set(settings.ticket, "", cookie(secure, 0));
      return res;
    }
    if (input.action === "logout" || input.action === "delete") {
      if (session) {
        if (input.action === "delete") await deleteAccount(db, session);
        else await signOut(db, session);
      }
      const res = ok({ reports: null });
      res.cookies.set(settings.session, "", cookie(secure, 0));
      res.cookies.set(settings.ticket, "", cookie(secure, 0));
      return res;
    }
    if (!session) return error(401, "expired");
    if (!("token" in input) || !readReport(input.token)) return error(400, "invalid_input");
    const reports = await changeLibrary(db, session, input.action, input.token);
    if (reports === "full") return error(409, "full");
    if (!reports) return error(401, "expired");
    return ok({ reports });
  } catch {
    return error(503, "unavailable");
  }
}

import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { credentials } from "../../../domain/auth";
import { readReport } from "../../../domain/share";
import {
  authenticate,
  changeLibrary,
  deleteAccount,
  library,
  signOut,
} from "../../../server/accounts";
import { database } from "../../../server/database";
import { sessionId, sessionLifetime, signSession } from "../../../server/jwt";
import { emailOrigin } from "../../../server/lead-handler";
import { error, privateHeaders, readBody, requestIP, tooLarge } from "../../../server/request";

export const runtime = "nodejs";

const command = z.discriminatedUnion("action", [
  credentials,
  z.strictObject({ action: z.enum(["save", "remove"]), token: z.string().max(1800) }),
  z.strictObject({ action: z.enum(["logout", "delete"]) }),
]);

function config() {
  const { DATABASE_URL, RATE_LIMIT_SECRET, JWT_SECRET } = process.env;
  const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL, VERCEL } = process.env;
  const canonical =
    SITE_URL ||
    (VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.NODE_ENV === "development"
        ? "http://localhost:3000"
        : undefined);
  const local =
    VERCEL !== "1" && canonical && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(canonical);
  const origin = local ? canonical : emailOrigin(canonical);
  if (
    !DATABASE_URL ||
    !JWT_SECRET ||
    JWT_SECRET.length < 32 ||
    !RATE_LIMIT_SECRET ||
    RATE_LIMIT_SECRET.length < 32 ||
    !origin
  )
    return null;
  const prefix = local ? "iw-" : "__Host-iw-";
  return {
    DATABASE_URL,
    RATE_LIMIT_SECRET,
    JWT_SECRET,
    origin,
    session: `${prefix}session`,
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
export async function GET(req: NextRequest) {
  const settings = config();
  if (!settings) return ok({ enabled: false });
  const session = await sessionId(req.cookies.get(settings.session)?.value, settings.JWT_SECRET);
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
  const session = await sessionId(req.cookies.get(settings.session)?.value, settings.JWT_SECRET);
  const { secure, RATE_LIMIT_SECRET: secret } = settings;
  try {
    const db = database(settings.DATABASE_URL);
    if (input.action === "signup" || input.action === "login") {
      const ip = requestIP(req.headers, process.env.VERCEL === "1");
      const result = await authenticate(db, ip, input, secret, session);
      if (result.error)
        return error(
          result.error === "rate_limit" ? 429 : result.error === "bad_login" ? 401 : 409,
          result.error,
        );
      const res = ok({ reports: await library(db, result.token) });
      res.cookies.set(
        settings.session,
        await signSession(result.token, settings.JWT_SECRET),
        cookie(secure, sessionLifetime),
      );
      return res;
    }
    if (input.action === "logout" || input.action === "delete") {
      if (session) {
        if (input.action === "delete") await deleteAccount(db, session);
        else await signOut(db, session);
      }
      const res = ok({ reports: null });
      res.cookies.set(settings.session, "", cookie(secure, 0));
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

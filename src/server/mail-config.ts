import { z } from "zod";

export function mailConfig() {
  const { INFERWISE_EMAIL_ENABLED, DATABASE_URL, RATE_LIMIT_SECRET, RESEND_API_KEY, RESEND_FROM } =
    process.env;
  const from = z.email().safeParse(RESEND_FROM).data;
  if (
    INFERWISE_EMAIL_ENABLED !== "true" ||
    !DATABASE_URL ||
    !RATE_LIMIT_SECRET ||
    RATE_LIMIT_SECRET.length < 32 ||
    !RESEND_API_KEY ||
    !from ||
    /@(gmail|outlook|live|icloud|hotmail|yahoo)\.|@resend\.dev$/i.test(from)
  )
    return null;
  return { DATABASE_URL, RATE_LIMIT_SECRET, RESEND_API_KEY, from };
}

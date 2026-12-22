import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { credentials } from "../src/domain/auth.ts";
import { sessionId, signSession } from "../src/server/jwt.ts";
import { mailConfig } from "../src/server/mail-config.ts";

test("JWTs enforce the signing key and carry only an opaque session identifier", async () => {
  const secret = randomBytes(32).toString("hex");
  const id = randomBytes(32).toString("base64url");
  const token = await signSession(id, secret);
  assert.equal(await sessionId(token, secret), id);
  assert.equal(await sessionId(token, randomBytes(32).toString("hex")), undefined);
  assert.equal(await sessionId("", secret), undefined);
  assert.equal(await sessionId(token, "short"), undefined);
  const claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());
  assert.deepEqual(Object.keys(claims).sort(), ["aud", "exp", "iat", "iss", "jti"]);
  assert.equal(claims.exp - claims.iat, 43200);
});
test("account input normalizes the email but preserves password spaces and rejects short values", () => {
  const input = {
    action: "signup",
    email: "  ME@example.invalid ",
    password: "  three small words  ",
  };
  const parsed = credentials.parse(input);
  assert.equal(parsed.email, "me@example.invalid");
  assert.equal(parsed.password, input.password);
  for (const password of ["tiny", " ".repeat(18), "a".repeat(129)])
    assert(!credentials.safeParse({ ...input, password }).success);
  assert(!credentials.safeParse({ ...input, owner: "someone" }).success);
});
test("an off switch, missing settings or a personal mailbox cannot enable public delivery", () => {
  const original = process.env;
  try {
    process.env = {
      NODE_ENV: "test",
      INFERWISE_EMAIL_ENABLED: "true",
      RESEND_FROM: "sender@example.invalid",
      RESEND_API_KEY: "test",
      DATABASE_URL: "test",
      RATE_LIMIT_SECRET: "a".repeat(32),
    };
    assert(mailConfig());
    for (const address of [
      "person@gmail.com",
      "onboarding@resend.dev",
      "",
      "a\nb@example.invalid",
    ]) {
      process.env.RESEND_FROM = address;
      assert.equal(mailConfig(), null);
    }
    process.env.RESEND_FROM = "sender@example.invalid";
    process.env.INFERWISE_EMAIL_ENABLED = "false";
    assert.equal(mailConfig(), null);
  } finally {
    process.env = original;
  }
});

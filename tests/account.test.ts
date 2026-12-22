import assert from "node:assert/strict";
import { test } from "node:test";
import { sendCode } from "../src/server/code-mail.ts";
import { mailConfig } from "../src/server/mail-config.ts";

test("the code goes only in the body of one non-redirecting private request", async () => {
  const result = await sendCode(
    async (url, options) => {
      assert.equal(url, "https://api.resend.com/emails");
      assert.equal(options?.redirect, "error");
      assert.equal(options?.cache, "no-store");
      const payload = JSON.parse(String(options?.body));
      assert.deepEqual(payload.to, ["one@example.invalid"]);
      assert(!payload.subject.includes("01234567"));
      assert(payload.text.includes("01234567"));
      assert(!payload.text.includes("private-key"));
      return Response.json({ id: "id" });
    },
    "private-key",
    "sender@example.invalid",
    "one@example.invalid",
    "01234567",
  );
  assert(result);
});
test("mail failures do not trigger retries or return provider responses", async () => {
  let calls = 0;
  for (const response of [new Response("bad", { status: 503 }), Response.json({ id: "" }), null]) {
    const ok = await sendCode(
      async () => {
        calls++;
        if (response) return response;
        throw Error("provider");
      },
      "key",
      "from",
      "to",
      "00000000",
    );
    assert.equal(ok, false);
  }
  assert.equal(calls, 3);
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

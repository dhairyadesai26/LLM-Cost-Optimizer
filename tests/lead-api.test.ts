import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeReport } from "../src/domain/share.ts";
import { handleLead, type LeadServices, emailOrigin } from "../src/server/lead-handler.ts";

const token = encodeReport(
  [
    {
      modelId: "gpt-6.3-astra",
      requests: 40000,
      inputTokens: 6000,
      outputTokens: 450,
      task: "chat",
      quality: "frontier",
      prefixPercent: 70,
      batchPercent: 20,
    },
  ],
  { hitPercent: 80, easyPercent: 20, peakPercent: 100 },
);
const lead = { token, email: "one@example.invalid", company: "Private company", interest: "call" };
const body = JSON.stringify(lead);
const request = (data = body, headers: Record<string, string> = {}) =>
  new Request("https://untrusted.invalid/api/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-host": "fake.invalid", ...headers },
    body: data,
  });
const services: LeadServices = {
  origin: "https://reports.example.invalid",
  from: "reports@example.invalid",
  apiKey: "unused-in-tests",
  reserve: async () => "allowed",
  save: async () => "delivery-1",
  accepted: async () => {},
  send: async () => Response.json({ id: "accepted-1" }),
};
async function check(res: Response, status: number, error: string) {
  assert.equal(res.status, status);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(await res.json(), { error });
}

test("save the recalculated bill before one fixed Resend request and record acceptance", async () => {
  const events: string[] = [];
  const response = await handleLead(request(), {
    ...services,
    reserve: async () => {
      events.push("reserve");
      return "allowed";
    },
    save: async (data, savings) => {
      assert.deepEqual(data, lead);
      assert.equal(savings, 1911.65);
      events.push("save");
      return "delivery-1";
    },
    send: async (url, init) => {
      assert.equal(url, "https://api.resend.com/emails");
      assert.equal(init?.method, "POST");
      assert.equal(init?.redirect, "error");
      assert.equal(new Headers(init?.headers).get("idempotency-key"), "report/delivery-1");
      const email = JSON.parse(String(init?.body));
      assert.deepEqual(email.to, [lead.email]);
      assert.equal(email.from, services.from);
      assert.ok(email.text.includes(`https://reports.example.invalid/r/${token}`));
      assert.doesNotMatch(email.text, /Private company|one@|untrusted|fake.invalid/);
      events.push("send");
      return Response.json({ id: "fake-id" });
    },
    accepted: async (id) => {
      assert.equal(id, "delivery-1");
      events.push("accepted");
    },
  });
  assert.deepEqual(events, ["reserve", "save", "send", "accepted"]);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "accepted" });
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("only a configured HTTPS origin may supply report email links", () => {
  assert.equal(emailOrigin("https://reports.example.invalid/"), "https://reports.example.invalid");
  for (const value of [
    undefined,
    "bad",
    "http://example.invalid",
    "https://x.invalid/p",
    "https://name@x.invalid",
    "https://x.invalid/?query",
    "https://x.invalid/#tag",
  ])
    assert.equal(emailOrigin(value), null);
});

test("invalid requests stop before storage, rate limits or mail", async () => {
  let calls = 0;
  const deps: LeadServices = {
    ...services,
    reserve: async () => {
      calls++;
      return "allowed";
    },
  };
  await check(await handleLead(request(), null), 503, "disabled");
  for (const r of [
    request("{"),
    request(JSON.stringify({ ...lead, token: "bad" })),
    request(body, { "sec-fetch-site": "cross-site" }),
    request(body, { "Content-Type": "text/plain" }),
  ]) {
    await check(await handleLead(r, deps), 400, "invalid_input");
  }
  for (const r of [request("x".repeat(8193)), request(body, { "content-length": "10000" })]) {
    await check(await handleLead(r, deps), 413, "too_large");
  }
  assert.equal(calls, 0);
});

test("a blocked visitor or failed save never triggers an email", async () => {
  let sent = 0;
  const deps: LeadServices = {
    ...services,
    send: async () => {
      sent++;
      return Response.json({});
    },
  };
  await check(
    await handleLead(request(), { ...deps, reserve: async () => "rate_limit" }),
    429,
    "rate_limit",
  );
  await check(
    await handleLead(request(), { ...deps, reserve: async () => "unavailable" }),
    503,
    "unavailable",
  );
  await check(
    await handleLead(request(), {
      ...deps,
      save: async () => {
        throw Error("private");
      },
    }),
    503,
    "unavailable",
  );
  assert.equal(sent, 0);
});

test("mail errors, an invalid provider reply and timeout keep the saved request unconfirmed", async () => {
  let accepted = 0;
  const sends: (typeof fetch)[] = [
    async () => new Response("secret failure", { status: 403 }),
    async () => Response.json({}),
    async (_url, init) =>
      new Promise<Response>((_, reject) => {
        const timer = setTimeout(() => reject(Error("timed out")), 500);
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(Error("aborted"));
        });
      }),
  ];
  for (const send of sends) {
    let signal: AbortSignal | null | undefined;
    await check(
      await handleLead(request(), {
        ...services,
        send: (url, init) => {
          signal = init?.signal;
          return send(url, init);
        },
        timeoutMs: 20,
        accepted: async () => {
          accepted++;
        },
      }),
      502,
      "mail_unconfirmed",
    );
    if (send === sends[2]) assert.ok(signal?.aborted);
  }
  assert.equal(accepted, 0);
});

test("a missed status update after provider acceptance does not ask the visitor to send again", async () => {
  const res = await handleLead(request(), {
    ...services,
    accepted: async () => {
      throw Error("private");
    },
  });
  assert.deepEqual(await res.json(), { status: "accepted" });
});

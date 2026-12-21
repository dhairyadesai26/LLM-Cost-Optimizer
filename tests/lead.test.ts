import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLead } from "../src/domain/lead.ts";
import { encodeReport } from "../src/domain/share.ts";

function report(requests: number) {
  return encodeReport(
    [
      {
        modelId: "gpt-6.3-astra",
        requests,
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
}
const basic = { token: report(40000), email: "reader@example.invalid", interest: "report" };

test("a report request needs no company, role, spend or extra consent", () => {
  assert.deepEqual(parseLead(basic), { lead: basic, monthlySavings: 1911.65 });
  const extra = { ...basic, company: "North", role: "Developer", spendBand: "$100–$999" };
  assert.deepEqual(
    parseLead({ ...extra, email: " reader@example.invalid ", role: " Developer " })?.lead,
    extra,
  );
});

test("only an explicit opt-in matching the recalculated savings is allowed", () => {
  const small = { ...basic, token: report(1) };
  const medium = { ...basic, token: report(5000) };
  for (const line of [basic, small, medium]) assert.ok(parseLead(line));
  assert.ok(parseLead({ ...basic, interest: "call" }));
  assert.ok(parseLead({ ...small, interest: "price-alert" }));
  assert.equal(parseLead({ ...small, interest: "call" }), null);
  assert.equal(parseLead({ ...basic, interest: "price-alert" }), null);
  for (const interest of ["price-alert", "call"])
    assert.equal(parseLead({ ...medium, interest }), null);
});

test("invalid contacts, forged links, injected fields and oversized details are rejected", () => {
  for (const change of [
    { email: "" },
    { email: "a@example.invalid,b@example.invalid" },
    { email: "x@example.invalid\r\nBcc: other@example.invalid" },
    { email: `${"a".repeat(245)}@example.invalid` },
    { role: "a".repeat(81) },
    { company: "a".repeat(101) },
    { company: "a\u0000b" },
    { spendBand: "huge" },
    { token: "https://example.invalid/r/anything" },
    { token: `${basic.token}X` },
    { token: "x".repeat(1801) },
    { interest: undefined },
    { interest: "marketing" },
    { monthlySavings: 2000 },
    { url: "https://example.invalid" },
    { subject: "other" },
  ])
    assert.equal(parseLead({ ...basic, ...change }), null);
});

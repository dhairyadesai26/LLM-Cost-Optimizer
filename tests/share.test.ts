import assert from "node:assert/strict";
import { test } from "node:test";
import { catalog } from "../src/domain/catalog.ts";
import { estimate } from "../src/domain/estimate.ts";
import { encodeReport, readReport } from "../src/domain/share.ts";
import { qualities, tasks, type WorkloadLine } from "../src/domain/workload.ts";

const chat: WorkloadLine = {
  modelId: "gpt-6.3-astra",
  requests: 40_000,
  inputTokens: 6000,
  outputTokens: 450,
  task: "chat",
  quality: "frontier",
  prefixPercent: 70,
  batchPercent: 20,
};
const options = { hitPercent: 80, easyPercent: 20, peakPercent: 100 };

test("the same workload gets distinct links, each with its original bill", () => {
  const rows = [{ ...chat }];
  const first = encodeReport(rows, options);
  const second = encodeReport(rows, options);
  assert.notEqual(first, second);
  rows[0] = { ...chat, requests: 1 };
  for (const token of [first, second]) {
    const result = readReport(token);
    assert.deepEqual(result?.lines, [chat]);
    assert.equal(result?.report.current, 2640);
    assert.equal(result?.report.optimized, 728.35);
    assert.equal(result?.report.monthlySavings, 1911.65);
  }
});

test("all model, task and tier choices fit into one bounded URL with custom settings", () => {
  const lines = Array.from({ length: 20 }, (_, i) => ({
    ...chat,
    modelId: catalog[i % catalog.length]?.id ?? "",
    task: tasks[i % 6] ?? "chat",
    quality: qualities[i % 3] ?? "frontier",
    requests: 1_000_000_000,
    inputTokens: 100_000,
    outputTokens: 16_384,
    prefixPercent: 100,
    batchPercent: 100,
  }));
  const scenario = { hitPercent: 33, easyPercent: 0, peakPercent: 87 };
  const token = encodeReport(lines, scenario);
  assert.match(token, /^[a-zA-Z0-9_-]{1,1800}$/);
  assert.deepEqual(readReport(token)?.lines, lines);
  assert.deepEqual(readReport(token)?.report, estimate(lines, catalog, scenario));
});

test("extra contact fields, prompts and caller-supplied prices fail closed", () => {
  for (const extra of [
    { email: "someone@example.com" },
    { company: "Private" },
    { prompt: "secret" },
    { cost: 0 },
  ]) {
    assert.throws(() => encodeReport([{ ...chat, ...extra }], options));
    assert.throws(() => encodeReport([chat], { ...options, ...extra }));
  }
});

test("old links keep the v1 model and task codes", () => {
  const token = fixture([0, 40000, 6000, 450, 0, 2, 70, 20]);
  assert.deepEqual(readReport(token)?.lines, [chat]);
  assert.equal(readReport(token)?.report.monthlySavings, 1911.65);
});

function fixture(row: unknown[], ...extra: unknown[]) {
  return (
    "v1_" +
    Buffer.from(
      JSON.stringify(["fe2f5a819cfbdcb8412508d7", 80, 20, 100, [row], ...extra]),
    ).toString("base64url")
  );
}

test("invalid paths and tampered data never yield a report", () => {
  const fields = [0, 40000, 6000, 450, 0, 2, 70, 20];
  const valid = fixture(fields);
  for (const token of [
    "",
    "v1_!",
    `v1_${"a".repeat(2000)}`,
    valid.replace("v1_", "v2_"),
    valid.slice(0, -1),
    `${valid}=`,
    fixture(fields, { email: "private@example.com" }),
    fixture([999, ...fields.slice(1)]),
    fixture([...fields, "private"]),
    fixture([0, 0, ...fields.slice(2)]),
    fixture([0, 1, 100, 10, 99, 2, 0, 0]),
    fixture([0, 1, 100, 10, 1, 2, 0, 101]),
  ]) {
    assert.equal(readReport(token), null);
  }
});

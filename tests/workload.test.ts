import assert from "node:assert/strict";
import { test } from "node:test";
import { workloadSchema } from "../src/domain/workload.ts";

const example = {
  modelId: "sample-model",
  requests: 40_000,
  inputTokens: 1200,
  outputTokens: 100,
  task: "chat",
  quality: "balanced",
  prefixPercent: 75,
  batchPercent: 0,
};

const workload = workloadSchema(["sample-model", "second-model"]);

test("a report can mix models, tasks and traffic shares", () => {
  const rows = [example, { ...example, modelId: "second-model", task: "code", batchPercent: 100 }];
  assert.deepEqual(workload.parse(rows), rows);
});

test("empty reports and oversized reports fail before pricing", () => {
  assert.equal(workload.safeParse([]).success, false);
  assert.equal(workload.safeParse(Array(21).fill(example)).success, false);
});

test("invalid units cannot silently change the bill", () => {
  for (const invalid of [
    { requests: 0 },
    { requests: 1.5 },
    { requests: "40000" },
    { requests: Infinity },
    { inputTokens: -1 },
    { inputTokens: 100_001 },
    { outputTokens: NaN },
    { prefixPercent: 101 },
    { batchPercent: -1 },
  ]) {
    assert.equal(
      workload.safeParse([{ ...example, ...invalid }]).success,
      false,
      Object.keys(invalid)[0],
    );
  }
});

test("a bad second row cannot silently disappear from a report", () => {
  for (const invalid of [{ modelId: "unknown" }, { task: "other" }, { quality: "fast" }]) {
    assert.equal(workload.safeParse([example, { ...example, ...invalid }]).success, false);
  }
});

test("pricing overrides and personal data have no place in a workload", () => {
  for (const extra of [{ price: 0 }, { email: "test@example.com" }, { company: "Sample" }]) {
    assert.equal(workload.safeParse([{ ...example, ...extra }]).success, false);
  }
});

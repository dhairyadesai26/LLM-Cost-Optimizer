import assert from "node:assert/strict";
import { test } from "node:test";
import { estimate, type Model } from "../src/domain/estimate.ts";
import type { WorkloadLine } from "../src/domain/workload.ts";

// Synthetic prices keep the arithmetic independent of live provider changes.
const current: Model = {
  id: "a",
  name: "A",
  provider: "Example",
  input: 4,
  output: 16,
  tiers: {
    chat: "frontier",
    extraction: "frontier",
    summary: "frontier",
    code: "frontier",
    rag: "frontier",
    agent: "frontier",
  },
  tradeoff: "High output price",
};
const other: Model = {
  ...current,
  id: "b",
  name: "B",
  input: 2,
  output: 8,
  small: true,
  tiers: { ...current.tiers, chat: "balanced", code: "economy", agent: null },
};
const line: WorkloadLine = {
  modelId: "a",
  task: "chat",
  quality: "balanced",
  requests: 100_000,
  inputTokens: 2000,
  outputTokens: 500,
  prefixPercent: 0,
  batchPercent: 0,
};
const cache = { read: 0.2, write: 2.5, minPrefix: 512 };
const repeated = { ...line, prefixPercent: 50, batchPercent: 50 };

test("a half-cent batch bill rounds the same way in the chart and headline", () => {
  const from = { ...current, input: 2, output: 10 };
  const to: Model = { ...other, input: 0.15, output: 0.6, batch: "separate" };
  const row = { ...line, inputTokens: 100, requests: 10000, batchPercent: 100 };
  const report = estimate([row], [from, to]);
  // $52.00 -> $3.15 -> $1.575, displayed as $1.58.
  assert.equal(report.optimized, 1.58);
  assert.equal(report.monthlySavings, 50.42);
  assert.equal(report.savings.switchModel, 48.85);
  assert.equal(report.savings.batch, 1.57);
});

test("shows the split as an alternative even when a full switch wins", () => {
  const report = estimate([line], [current, other]);
  const first = report.lines[0];
  assert.equal(first?.route, null);
  assert.equal(first?.splitOption?.cost, 1440);
  assert.equal(first?.splitOption?.modelId, "b");
  assert.equal(report.savings.routing, 0);
});

test("no savings from moving calls to the same price at a different provider", () => {
  const equivalent = { ...current, id: "clone", small: true };
  const report = estimate([{ ...line, requests: 101 }], [current, equivalent]);
  assert.equal(report.lines[0]?.route, null);
  assert.equal(report.lines[0]?.splitOption, null);
});

test("charges input and output separately and sums multiple workloads", () => {
  const report = estimate([line, { ...line, modelId: "b" }], [current, other]);
  assert.equal(report.current, 2400);
  assert.equal(report.optimized, 1600);
  assert.equal(report.monthlySavings, 800);
  assert.equal(report.annualSavings, 9600);
});

test("a replacement, cache, batch and optional commitment share one shrinking bill", () => {
  const report = estimate([repeated], [current, { ...other, cache, batch: "stack" }]);
  // 100M prefix tokens cost $50 to write and $16 to read. Half the new bill can batch.
  assert.deepEqual(report.savings, { switchModel: 800, routing: 0, caching: 134, batch: 166.5 });
  assert.equal(report.optimized, 499.5);
  assert.equal(report.monthlySavings, 1100.5);
  assert.equal(report.commitment.extraSavings, 99.9);
  assert.equal(report.commitment.cost, 399.6);
});

test("does not stack cache and batch rates without provider support", () => {
  const report = estimate([repeated], [current, { ...other, cache, batch: "separate" }]);
  // $333 for live traffic plus $200 for the half-price batch.
  assert.equal(report.optimized, 533);
  assert.equal(report.savings.caching, 67);
  assert.equal(report.savings.batch, 200);
});

test("skips short prefixes, cold starts and writes that cost more than they save", () => {
  const catalog = [current, { ...other, cache }];
  assert.equal(estimate([{ ...repeated, prefixPercent: 25 }], catalog).savings.caching, 0);
  assert.equal(
    estimate([{ ...repeated, requests: 1, inputTokens: 100_000 }], catalog).savings.caching,
    0,
  );
  assert.equal(estimate([repeated], catalog, { hitPercent: 5 }).savings.caching, 0);
});

test("counts only complete cache blocks", () => {
  const blocked = { ...other, cache: { ...cache, block: 64, minPrefix: 64 } };
  // 1,000 prefix tokens round down to 960. 96M tokens at $1.34 saved per million.
  assert.equal(estimate([repeated], [current, blocked]).savings.caching, 128.64);
});

test("routes only the easy share when the small model falls short for full replacement", () => {
  const report = estimate([{ ...line, task: "code" }], [current, other], { easyPercent: 30 });
  assert.equal(report.savings.routing, 240);
  assert.equal(report.savings.switchModel, 0);
  assert.equal(report.optimized, 1360);
  assert.equal(report.lines[0]?.route?.requests, 30_000);
});

test("frontier requests and unsupported tasks never leak to a cheaper tier", () => {
  for (const row of [
    { ...line, quality: "frontier" },
    { ...line, task: "agent" },
  ] as const) {
    const report = estimate([row], [current, other]);
    assert.equal(report.monthlySavings, 0);
    assert.equal(report.lines[0]?.route, null);
    assert.equal(report.lines[0]?.options.length, 1);
  }
});

test("ranks three alternatives by the full bill after discounts, not just input price", () => {
  const costly = { ...other, id: "c", input: 1, output: 32 };
  const batch: Model = { ...other, id: "d", input: 3, batch: "stack" };
  const report = estimate([{ ...line, batchPercent: 100 }], [current, other, costly, batch]);
  assert.equal(report.optimized, 500);
  assert.deepEqual(
    report.lines[0]?.options.map((o) => o.modelId),
    ["d", "b", "a"],
  );
});

test("flags a quality gap if the only qualified model costs more", () => {
  const report = estimate([{ ...line, modelId: "b", quality: "frontier" }], [current, other]);
  assert.equal(report.monthlySavings, 0);
  assert.equal(report.lines[0]?.qualityGap, true);
  assert.equal(report.lines[0]?.options[0]?.modelId, "a");
});

test("a voluntary 20% deal cannot turn an efficient setup into a savings lead", () => {
  const report = estimate([line], [current]);
  assert.equal(report.monthlySavings, 0);
  assert.equal(report.commitment.extraSavings, 320);
  assert.equal(report.followUp, "price-alert");
});

test("each task has a separate 20% quote on its remaining bill, outside headline savings", () => {
  const rows = [repeated, { ...line, task: "agent" as const }];
  const report = estimate(rows, [current, { ...other, cache, batch: "stack" }]);
  // Chat falls to $499.50. The agent must stay on its $1,600 model.
  assert.deepEqual(
    report.lines.map((row) => row.commitment),
    [
      { cost: 399.6, extraSavings: 99.9 },
      { cost: 1280, extraSavings: 320 },
    ],
  );
  assert.deepEqual(report.commitment, { cost: 1679.6, extraSavings: 419.9 });
  assert.equal(report.monthlySavings, 1100.5);
  // At $0.016 each, two tasks combined earn one cent even though neither
  // earns a full cent on its own. Never sum the rounded task quotes.
  const tiny = { ...line, requests: 1 };
  const combined = estimate([tiny, tiny], [current]);
  assert.equal(combined.lines[0]?.commitment.extraSavings, 0);
  assert.deepEqual(combined.commitment, { cost: 0.02, extraSavings: 0.01 });
});

test("applies the two lead thresholds strictly", () => {
  for (const [requests, followUp] of [
    [6249, "price-alert"],
    [6250, "save"],
    [125000, "save"],
    [125001, "call"],
  ] as const) {
    assert.equal(estimate([{ ...line, requests }], [current, other]).followUp, followUp);
  }
});

test("weights peak and off-peak prices for the same traffic", () => {
  const result = estimate([line], [{ ...current, offPeak: true }], { peakPercent: 20 });
  assert.equal(result.current, 960);
});

test("does not round tiny amounts away before adding rows", () => {
  const tiny = { ...line, requests: 1, inputTokens: 1000, outputTokens: 0 };
  const report = estimate([tiny, tiny, tiny], [current]);
  assert.equal(report.current, 0.01);
});

test("rejects unknown models and impossible hit rates at the calculation boundary", () => {
  assert.throws(() => estimate([line], [other]), /modelId/);
  assert.throws(() => estimate([line], [current], { hitPercent: 120 }), /hitPercent/);
});

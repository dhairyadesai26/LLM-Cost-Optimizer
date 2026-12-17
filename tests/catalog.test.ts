import assert from "node:assert/strict";
import { test } from "node:test";
import { catalog } from "../src/domain/catalog.ts";
import { estimate } from "../src/domain/estimate.ts";
import { qualities, tasks } from "../src/domain/workload.ts";

test("every model has one billing identity across the six providers", () => {
  const providers = new Set(catalog.map((model) => model.provider));
  assert.deepEqual(
    providers,
    new Set(["OpenAI", "Anthropic", "Google", "Mistral", "DeepSeek", "Together AI"]),
  );
  assert.equal(new Set(catalog.map((model) => model.id)).size, catalog.length);
  for (const model of catalog) {
    assert.ok(model.input > 0 && model.output > 0);
    if (model.cache) assert.ok(model.cache.read < model.input && model.cache.write >= model.input);
  }
});

test("every task and quality choice has three priced options with trade-offs", () => {
  for (const task of tasks) {
    for (const quality of qualities) {
      const report = estimate(
        [
          {
            modelId: "gpt-6.3-astra",
            task,
            quality,
            requests: 40_000,
            inputTokens: 1200,
            outputTokens: 200,
            prefixPercent: 60,
            batchPercent: 25,
          },
        ],
        catalog,
      );
      assert.equal(report.lines[0]?.options.length, 3);
      for (const option of report.lines[0]?.options ?? []) {
        assert.ok(option.tier && qualities.indexOf(option.tier) >= qualities.indexOf(quality));
        assert.ok(option.tradeoff.length > 0);
      }
    }
  }
});

test("a mixed report balances to the cent for every combination of cache and batch shares", () => {
  assert.ok(catalog.length > 0);
  for (const prefixPercent of [0, 25, 100]) {
    for (const batchPercent of [0, 30, 100]) {
      const lines = catalog.map((model, i) => ({
        modelId: model.id,
        task: tasks[i % tasks.length] ?? "chat",
        quality: qualities[i % qualities.length] ?? "balanced",
        requests: 13121 + i,
        inputTokens: 4096,
        outputTokens: 100,
        prefixPercent,
        batchPercent,
      }));
      const report = estimate(lines, catalog);
      const credits = Object.values(report.savings).reduce((sum, n) => sum + n, 0);
      assert.equal(Math.round(credits * 100), Math.round(report.monthlySavings * 100));
      assert.ok(report.optimized >= 0 && report.optimized <= report.current);
    }
  }
});

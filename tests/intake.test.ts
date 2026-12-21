import assert from "node:assert/strict";
import { test } from "node:test";
import { catalog } from "../src/domain/catalog.ts";
import { descriptionSchema, intakeSchema, parseSuggestions } from "../src/domain/intake.ts";

const chat = {
  modelId: "gpt-6.2-sol",
  requests: 40_000,
  inputTokens: 6000,
  outputTokens: 450,
  task: "chat",
  quality: "frontier",
  prefixPercent: 70,
  batchPercent: 0,
  inferred: ["inputTokens", "prefixPercent"],
};

test("validate multiple suggestions without pricing them or removing inference labels", () => {
  const lines = [chat, { ...chat, task: "extraction", batchPercent: 100, inferred: [] }];
  assert.deepEqual(intakeSchema.parse({ lines }), { lines });
  for (const { id } of catalog) {
    assert.ok(intakeSchema.safeParse({ lines: [{ ...chat, modelId: id }] }).success);
  }
});

test("a single invalid or incomplete suggestion invalidates the whole response", () => {
  for (const change of [
    { modelId: "fictional" },
    { inputTokens: 0 },
    { requests: 2.5 },
    { requests: "40000" },
    { outputTokens: 16385 },
    { task: "other" },
    { quality: "unknown" },
    { batchPercent: 101 },
    { batchPercent: 12.7 },
    { prefixPercent: 0.5 },
    { prefixPercent: -1 },
    { inferred: undefined },
    { inferred: ["price"] },
    { inferred: ["task", "task"] },
    { prompt: "unexpected" },
    { cost: 5 },
    { email: "private@example.invalid" },
  ]) {
    assert.equal(intakeSchema.safeParse({ lines: [chat, { ...chat, ...change }] }).success, false);
  }
  for (const data of [
    null,
    {},
    { lines: [] },
    { lines: Array(21).fill(chat) },
    { lines: [chat], price: 42 },
  ]) {
    assert.equal(intakeSchema.safeParse(data).success, false);
  }
});

test("a model absent from the description is always marked for review", () => {
  const result = parseSuggestions({ lines: [chat] }, "We run a GPT-4-class support bot.");
  assert.deepEqual(result?.lines[0]?.inferred, [...chat.inferred, "modelId"]);
  assert.deepEqual(parseSuggestions({ lines: [chat] }, "Using GPT-6.2 Sol"), { lines: [chat] });
  for (const text of [
    "A GPT-6.2 Sol-class bot",
    "Using gpt-6.2-sol-custom",
    "Using GPT-6.2 Solar",
  ]) {
    assert.ok(parseSuggestions({ lines: [chat] }, text)?.lines[0]?.inferred.includes("modelId"));
  }
  assert.deepEqual(parseSuggestions({ lines: [chat] }, "Model (GPT-6.2 SOL)."), { lines: [chat] });
  assert.equal(parseSuggestions({ lines: [] }, "An unrelated question"), null);
});

test("bound the description and reject extra client settings", () => {
  assert.deepEqual(descriptionSchema.parse({ description: "  a bot  " }), { description: "a bot" });
  for (const input of [
    { description: " " },
    { description: "a".repeat(1501) },
    { description: "hi", model: "my-choice" },
    { description: "hi", maxCostMicros: 1 },
  ]) {
    assert.equal(descriptionSchema.safeParse(input).success, false);
  }
});

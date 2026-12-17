import { z } from "zod";

export const tasks = ["chat", "extraction", "summary", "code", "rag", "agent"] as const;
export const qualities = ["economy", "balanced", "frontier"] as const;

const percentage = z.number().min(0).max(100);
const line = z.strictObject({
  // The catalog maps each unique ID to its provider. A second provider field could disagree.
  modelId: z.string(),
  requests: z.int().min(1).max(1_000_000_000),
  inputTokens: z.int().min(1).max(100_000),
  outputTokens: z.int().min(0).max(16_384),
  task: z.enum(tasks),
  quality: z.enum(qualities),
  prefixPercent: percentage,
  batchPercent: percentage,
});

export type WorkloadLine = z.infer<typeof line>;
export type Task = WorkloadLine["task"];
export type Quality = WorkloadLine["quality"];

export function workloadSchema(modelIds: readonly string[]) {
  return z
    .array(line.extend({ modelId: z.enum(modelIds) }))
    .min(1)
    .max(20);
}

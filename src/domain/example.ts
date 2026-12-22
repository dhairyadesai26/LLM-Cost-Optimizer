import type { WorkloadLine } from "./workload";
export const example: WorkloadLine[] = [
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
  {
    modelId: "claude-sonnet-5-5",
    requests: 200000,
    inputTokens: 500,
    outputTokens: 24,
    task: "extraction",
    quality: "balanced",
    prefixPercent: 0,
    batchPercent: 100,
  },
];

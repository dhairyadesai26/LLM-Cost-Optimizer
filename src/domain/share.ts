import { z } from "zod";
import { catalog } from "./catalog.ts";
import { estimate, type Report, settings } from "./estimate.ts";
import { qualities, tasks, type WorkloadLine, workloadSchema } from "./workload.ts";

// These codes are part of the public URL format. Keep this version's order
// and price list available when introducing a new version.
const modelIds = [
  "gpt-6.3-astra",
  "gpt-6.2-sol",
  "gpt-6-luna",
  "claude-fable-5-2",
  "claude-sonnet-5-5",
  "claude-haiku-5-5",
  "gemini-4-carbon",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "mistral-large-4-0",
  "mistral-small-2603",
  "ministral-3b-2512",
  "deepseek-v4-pro",
  "deepseek-flash",
  "meta-models/Muse-Spark-Open-816B-A42B",
  "meta-models/Muse-Glimmer-30B",
  "Qwen/Qwen3.5-9B",
  "deepseek-ai/DeepSeek-V4.1-Flash-1017",
];
const linesSchema = workloadSchema(modelIds);
const code = z.int().nonnegative();
const row = z.tuple([code, code, code, code, code, code, z.number(), z.number()]);
const payload = z.tuple([
  z.string().regex(/^[0-9a-f]{24}$/),
  code,
  code,
  code,
  z.array(row).min(1).max(20),
]);

function toToken(value: z.infer<typeof payload>) {
  const encoded = btoa(JSON.stringify(value))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return `v1_${encoded}`;
}

export function encodeReport(lines: WorkloadLine[], scenario: Report["scenario"]) {
  const valid = linesSchema.parse(lines);
  const { hitPercent, easyPercent, peakPercent } = settings.parse(scenario);
  // This random ID distinguishes two reports with the same inputs.
  // Encoding is reversible. Never add free text or personal data.
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const rows = valid.map((line) => [
    modelIds.indexOf(line.modelId),
    line.requests,
    line.inputTokens,
    line.outputTokens,
    tasks.indexOf(line.task),
    qualities.indexOf(line.quality),
    line.prefixPercent,
    line.batchPercent,
  ]);
  const token = toToken(payload.parse([id, hitPercent, easyPercent, peakPercent, rows]));
  if (token.length > 1800) throw new RangeError("Report link is too long");
  return token;
}

export function readReport(token: string) {
  if (token.length > 1800 || !/^v1_[a-zA-Z0-9_-]+$/.test(token)) return null;
  let decoded: unknown;
  try {
    decoded = JSON.parse(atob(token.slice(3).replaceAll("-", "+").replaceAll("_", "/")));
  } catch {
    return null;
  }
  const result = payload.safeParse(decoded);
  if (!result.success || toToken(result.data) !== token) return null;

  const [, hitPercent, easyPercent, peakPercent, rows] = result.data;
  const scenario = settings.safeParse({ hitPercent, easyPercent, peakPercent });
  const lines = linesSchema.safeParse(
    rows.map(
      ([
        model,
        requests,
        inputTokens,
        outputTokens,
        task,
        quality,
        prefixPercent,
        batchPercent,
      ]) => ({
        modelId: modelIds[model],
        requests,
        inputTokens,
        outputTokens,
        task: tasks[task],
        quality: qualities[quality],
        prefixPercent,
        batchPercent,
      }),
    ),
  );
  if (!lines.success || !scenario.success) return null;
  return { lines: lines.data, report: estimate(lines.data, catalog, scenario.data) };
}

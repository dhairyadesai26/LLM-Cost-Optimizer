import { z } from "zod";
import { catalog } from "./catalog.ts";
import { workloadLineSchema } from "./workload.ts";

export const MAX_DESCRIPTION = 1500;
export const descriptionSchema = z.strictObject({
  description: z.string().max(MAX_DESCRIPTION).trim().min(1),
});

const percentage = z.int().min(0).max(100);
const row = workloadLineSchema(catalog.map((model) => model.id)).extend({
  prefixPercent: percentage,
  batchPercent: percentage,
});
const suggestion = row.extend({
  inferred: z
    .array(row.keyof())
    .max(8)
    .refine((keys) => new Set(keys).size === keys.length),
});

// An empty array lets the model decline irrelevant input. Only a complete,
// nonempty set of rows can enter review.
export const outputSchema = z.strictObject({ lines: z.array(suggestion).max(20) });
export const intakeSchema = outputSchema.refine((data) => data.lines.length > 0);
export type Intake = z.infer<typeof intakeSchema>;

function namesExactModel(text: string, name: string) {
  const needle = name.toLowerCase();
  const partOfName = /[\p{L}\p{N}_/-]/u;
  let start = text.indexOf(needle);
  while (start >= 0) {
    const before = text[start - 1] ?? "";
    const after = text[start + needle.length] ?? "";
    if (!partOfName.test(before) && !partOfName.test(after)) return true;
    start = text.indexOf(needle, start + 1);
  }
  return false;
}

export function parseSuggestions(data: unknown, description: string): Intake | null {
  const parsed = intakeSchema.safeParse(data);
  if (!parsed.success) return null;
  const text = description.toLowerCase();
  for (const line of parsed.data.lines) {
    const model = catalog.find((item) => item.id === line.modelId);
    const named = model && [model.id, model.name].some((name) => namesExactModel(text, name));
    if (!named && !line.inferred.includes("modelId")) line.inferred.push("modelId");
  }
  return parsed.data;
}

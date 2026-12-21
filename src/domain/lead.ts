import { z } from "zod";
import { readReport } from "./share.ts";

export const spendBands = ["Under $100", "$100–$999", "$1,000–$9,999", "$10,000+"] as const;
const detail = (max: number) =>
  z
    .string()
    .max(max)
    .trim()
    .min(1)
    .regex(/^[^\p{Cc}]+$/u)
    .optional();

const leadSchema = z.strictObject({
  token: z.string().max(1800),
  email: z.string().trim().max(254).pipe(z.email()),
  company: detail(100),
  role: detail(80),
  spendBand: z.enum(spendBands).optional(),
  interest: z.enum(["report", "call", "price-alert"]),
});
export type Lead = z.infer<typeof leadSchema>;

export function parseLead(input: unknown) {
  const lead = leadSchema.safeParse(input).data;
  if (!lead) return null;
  // The server derives eligibility from the saved workload. The visitor
  // chooses whether to request contact, even for a high-savings report.
  const saved = readReport(lead.token);
  if (!saved || (lead.interest !== "report" && lead.interest !== saved.report.followUp)) {
    return null;
  }
  return { lead, monthlySavings: saved.report.monthlySavings };
}

import type { Pool } from "pg";
import type { Lead } from "../domain/lead.ts";

type Database = Pick<Pool, "query">;

// A retry should reuse the same email delivery ID. A report-only request
// leaves an earlier explicit request for a call or price alert intact.
export async function saveLead(db: Database, lead: Lead, monthlySavings: number): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO inferwise_leads AS saved
       (email, report_token, company, role, spend_band, interest, monthly_savings_usd)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (email, report_token) DO UPDATE SET
       company = COALESCE(EXCLUDED.company, saved.company),
       role = COALESCE(EXCLUDED.role, saved.role),
       spend_band = COALESCE(EXCLUDED.spend_band, saved.spend_band),
       interest = CASE WHEN EXCLUDED.interest = 'report' THEN saved.interest ELSE EXCLUDED.interest END,
       monthly_savings_usd = EXCLUDED.monthly_savings_usd
     RETURNING id`,
    [
      lead.email,
      lead.token,
      lead.company,
      lead.role,
      lead.spendBand,
      lead.interest,
      monthlySavings,
    ],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error("Could not save the report request.");
  return id;
}

export async function markAccepted(db: Database, id: string): Promise<void> {
  await db.query(
    "UPDATE inferwise_leads SET accepted_at = now() WHERE id = $1 AND accepted_at IS NULL",
    [id],
  );
}

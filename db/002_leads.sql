-- Only the server connects as the table owner. Public report links never query this table.
CREATE TABLE IF NOT EXISTS inferwise_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  report_token text NOT NULL CHECK (
    length(report_token) <= 1800 AND report_token ~ '^v1_[a-zA-Z0-9_-]+$'
  ),
  company text CHECK (length(company) BETWEEN 1 AND 100),
  role text CHECK (length(role) BETWEEN 1 AND 80),
  spend_band text CHECK (spend_band IN ('Under $100', '$100–$999', '$1,000–$9,999', '$10,000+')),
  interest text NOT NULL CHECK (interest IN ('report', 'call', 'price-alert')),
  monthly_savings_usd numeric(16,2) NOT NULL CHECK (
    monthly_savings_usd >= 0 AND monthly_savings_usd <> 'NaN'
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  UNIQUE (email, report_token)
);

REVOKE ALL ON inferwise_leads FROM PUBLIC;
ALTER TABLE inferwise_leads ENABLE ROW LEVEL SECURITY;

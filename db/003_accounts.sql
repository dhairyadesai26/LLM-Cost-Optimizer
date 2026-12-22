-- The same email always maps to a private, keyed handle. No address or code
-- is stored in these tables. Only the application role should own them.
CREATE TABLE IF NOT EXISTS inferwise_accounts (
  handle text PRIMARY KEY,
  reports text[] NOT NULL DEFAULT '{}' CHECK (cardinality(reports) <= 20),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS inferwise_sessions (
  key_hash bytea PRIMARY KEY,
  owner text NOT NULL REFERENCES inferwise_accounts(handle) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '12 hours'
);
CREATE INDEX IF NOT EXISTS inferwise_session_expiry ON inferwise_sessions (expires_at);
CREATE INDEX IF NOT EXISTS inferwise_session_owner ON inferwise_sessions (owner);

CREATE TABLE IF NOT EXISTS inferwise_challenges (
  key_hash bytea PRIMARY KEY,
  owner text NOT NULL UNIQUE,
  code_hash bytea NOT NULL,
  attempts int NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);
CREATE INDEX IF NOT EXISTS inferwise_challenge_expiry ON inferwise_challenges (expires_at);

CREATE TABLE IF NOT EXISTS inferwise_auth_windows (
  visitor text PRIMARY KEY,
  attempts int NOT NULL DEFAULT 1,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_sent timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inferwise_auth_window_age ON inferwise_auth_windows (started_at);

CREATE TABLE IF NOT EXISTS inferwise_mail_budget (
  usage_day date PRIMARY KEY,
  reservations int NOT NULL CHECK (reservations BETWEEN 1 AND 90)
);
-- The same quota covers report mail and sign-in codes, including timeouts.
CREATE OR REPLACE FUNCTION inferwise_reserve_mail() RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO inferwise_mail_budget AS b VALUES ((now() AT TIME ZONE 'UTC')::date,1)
  ON CONFLICT (usage_day) DO UPDATE SET reservations=b.reservations+1 WHERE b.reservations<90;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION inferwise_reserve_mail() FROM PUBLIC;
ALTER TABLE inferwise_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE inferwise_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE inferwise_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE inferwise_auth_windows ENABLE ROW LEVEL SECURITY;
ALTER TABLE inferwise_mail_budget ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON inferwise_accounts, inferwise_sessions, inferwise_challenges, inferwise_auth_windows, inferwise_mail_budget FROM PUBLIC;

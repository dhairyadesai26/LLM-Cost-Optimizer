-- Existing accounts do not get a default password. A password account has
-- its own identity namespace and never inherits data from an email code.
ALTER TABLE inferwise_accounts
  ADD COLUMN IF NOT EXISTS password_salt bytea,
  ADD COLUMN IF NOT EXISTS password_hash bytea;

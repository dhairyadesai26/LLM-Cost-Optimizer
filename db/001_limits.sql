-- Apply once per environment. Reapplying this file keeps existing counters.
CREATE TABLE IF NOT EXISTS inferwise_rate_limits (
  endpoint text NOT NULL CHECK (endpoint IN ('intake', 'lead')),
  visitor_key bytea NOT NULL CHECK (octet_length(visitor_key) = 32),
  started_at timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 5),
  PRIMARY KEY (endpoint, visitor_key)
);

CREATE INDEX IF NOT EXISTS inferwise_window_age ON inferwise_rate_limits (started_at);

-- Integer millionths of a dollar avoid rounding small API charges down to zero.
CREATE TABLE IF NOT EXISTS inferwise_daily_budget (
  usage_day date PRIMARY KEY,
  reserved_micros integer NOT NULL CHECK (reserved_micros BETWEEN 1 AND 5000000)
);

CREATE OR REPLACE FUNCTION inferwise_reserve(
  action_name text, visitor bytea, max_cost integer
) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  requested_at constant timestamptz := statement_timestamp();
  today constant date := (requested_at AT TIME ZONE 'UTC')::date;
  max_attempts constant integer := CASE WHEN action_name = 'intake' THEN 5 ELSE 3 END;
BEGIN
  IF max_cost IS NULL OR
     (action_name = 'intake' AND max_cost NOT BETWEEN 1 AND 5000000) OR
     (action_name = 'lead' AND max_cost <> 0) THEN
    RETURN 'unavailable';
  END IF;

  DELETE FROM inferwise_rate_limits WHERE started_at < requested_at - interval '24 hours';

  INSERT INTO inferwise_rate_limits AS previous (endpoint, visitor_key, started_at, attempts)
  VALUES (action_name, visitor, requested_at, 1)
  ON CONFLICT (endpoint, visitor_key) DO UPDATE SET
    attempts = CASE WHEN previous.started_at <= requested_at - interval '10 minutes'
                    THEN 1 ELSE previous.attempts + 1 END,
    started_at = CASE WHEN previous.started_at <= requested_at - interval '10 minutes'
                      THEN requested_at ELSE previous.started_at END
  WHERE previous.attempts < max_attempts OR previous.started_at <= requested_at - interval '10 minutes';

  IF NOT FOUND THEN RETURN 'rate_limit'; END IF;
  IF action_name = 'lead' THEN RETURN 'allowed'; END IF;

  -- The check runs on the row locked by the upsert. Parallel callers share one balance.
  INSERT INTO inferwise_daily_budget AS budget (usage_day, reserved_micros)
  VALUES (today, max_cost)
  ON CONFLICT (usage_day) DO UPDATE SET reserved_micros = budget.reserved_micros + max_cost
  WHERE budget.reserved_micros + max_cost <= 5000000;

  IF NOT FOUND THEN RETURN 'daily_limit'; END IF;
  RETURN 'allowed';
END;
$$;

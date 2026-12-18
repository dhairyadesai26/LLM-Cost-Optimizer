import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { Pool } from "pg";
import { reserveRequest } from "../src/server/limits.ts";

const url = URL.parse(process.env.TEST_DATABASE_URL ?? "");
assert(
  url &&
    ["postgres:", "postgresql:"].includes(url.protocol) &&
    ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
    url.pathname === "/inferwise_test" &&
    !url.search &&
    !url.hash,
  "Use TEST_DATABASE_URL with a local inferwise_test database and no query parameters.",
);
const schema = `test_${randomBytes(12).toString("hex")}`;
const pool = new Pool({
  connectionString: url.href,
  options: `-c search_path=${schema}`,
  connectionTimeoutMillis: 4000,
  statement_timeout: 8000,
});
const secret = randomBytes(32).toString("hex");
const ip = "192.0.2.1";
const intake = (address = ip, amount = 10_000) =>
  reserveRequest(pool, address, secret, { kind: "intake", maxCostMicros: amount });
const lead = (address = ip) => reserveRequest(pool, address, secret, { kind: "lead" });

before(async () => {
  await pool.query(`CREATE SCHEMA ${schema}`);
  const migration = await readFile(new URL("../db/001_limits.sql", import.meta.url), "utf8");
  await pool.query(migration);
  await pool.query(migration);
});

beforeEach(async () => {
  await pool.query("TRUNCATE inferwise_rate_limits, inferwise_daily_budget");
});

after(async () => {
  try {
    await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  } finally {
    await pool.end();
  }
});

test("two visitors race for the last cent and only one gets it", async () => {
  assert.equal(await intake("192.0.2.3", 4_990_000), "allowed");
  // Make both connections reach the budget table before either can spend.
  const blocker = await pool.connect();
  let race: Promise<string[]>;
  try {
    await blocker.query("BEGIN");
    await blocker.query("LOCK TABLE inferwise_daily_budget IN SHARE MODE");
    race = Promise.all([intake(), intake("192.0.2.2")]);
    const deadline = Date.now() + 4000;
    while (true) {
      const { rowCount } = await blocker.query(
        "SELECT pid FROM pg_locks WHERE relation = 'inferwise_daily_budget'::regclass AND NOT granted",
      );
      if (rowCount === 2) break;
      assert(Date.now() < deadline, "Both callers must reach the budget together");
      await pause(10);
    }
  } finally {
    await blocker.query("ROLLBACK");
    blocker.release();
  }
  const results = await race;
  assert.deepEqual(results.sort(), ["allowed", "daily_limit"]);
  assert.equal(await intake("192.0.2.4", 1), "daily_limit");
  assert.equal(await lead(), "allowed");
  const { rows } = await pool.query("SELECT reserved_micros FROM inferwise_daily_budget");
  assert.deepEqual(rows, [{ reserved_micros: 5_000_000 }]);
});

test("the IP limit is atomic, separate by endpoint and never stores a raw address", async () => {
  const results = await Promise.all(Array.from({ length: 8 }, () => intake()));
  assert.equal(results.filter((result) => result === "allowed").length, 5);
  assert.equal(results.filter((result) => result === "rate_limit").length, 3);
  for (let i = 0; i < 3; i++) assert.equal(await lead(), "allowed");
  assert.equal(await lead(), "rate_limit");
  const { rows } = await pool.query("SELECT * FROM inferwise_rate_limits");
  assert.equal(rows.length, 2);
  assert.doesNotMatch(JSON.stringify(rows), /192\.0\.2\.1/);
  assert.notDeepEqual(rows[0].visitor_key, rows[1].visitor_key);
  const budget = await pool.query("SELECT reserved_micros FROM inferwise_daily_budget");
  assert.equal(budget.rows[0].reserved_micros, 50_000);
  assert.equal(await lead("192.0.2.2"), "allowed");
});

test("an expired IP window and yesterday's budget do not block today's traffic", async () => {
  assert.equal(await intake(ip, 5_000_000), "allowed");
  await pool.query("UPDATE inferwise_daily_budget SET usage_day = usage_day - 1");
  await pool.query(
    "UPDATE inferwise_rate_limits SET started_at = now() - interval '11 minutes', attempts = 5",
  );
  assert.equal(await intake(), "allowed");
  const { rows } = await pool.query("SELECT attempts FROM inferwise_rate_limits");
  assert.deepEqual(rows, [{ attempts: 1 }]);
  const today = await pool.query(
    "SELECT reserved_micros FROM inferwise_daily_budget WHERE usage_day = (now() AT TIME ZONE 'UTC')::date",
  );
  assert.equal(today.rows[0].reserved_micros, 10_000);
});

test("invalid cost bounds, an invalid IP and a missing secret cannot open the gate", async () => {
  for (const cost of [0, -1, 1.25, 5_000_001, Number.NaN]) {
    assert.equal(await intake(ip, cost), "unavailable");
  }
  assert.equal(await intake("bad-ip"), "unavailable");
  assert.equal(await reserveRequest(pool, ip, "", { kind: "lead" }), "unavailable");
  assert.equal(await reserveRequest(pool, ip, undefined, { kind: "lead" }), "unavailable");
  assert.equal((await pool.query("SELECT * FROM inferwise_rate_limits")).rowCount, 0);
});

test("an IPv6 address shares one limit across spellings and old counters expire", async () => {
  const address = "2001:db8::1";
  for (let i = 0; i < 3; i++) assert.equal(await lead(address), "allowed");
  assert.equal(await lead("2001:0db8:0:0:0:0:0:1"), "rate_limit");
  await pool.query("UPDATE inferwise_rate_limits SET started_at = now() - interval '25 hours'");
  assert.equal(await lead(), "allowed");
  assert.equal((await pool.query("SELECT * FROM inferwise_rate_limits")).rowCount, 1);
});

test("a database failure blocks the request", async () => {
  const offline = new Pool({ connectionString: url.href });
  await offline.end();
  assert.equal(await reserveRequest(offline, ip, secret, { kind: "lead" }), "unavailable");
  assert.equal(
    await reserveRequest(offline, ip, secret, { kind: "intake", maxCostMicros: 100 }),
    "unavailable",
  );
});

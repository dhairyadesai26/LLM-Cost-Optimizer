import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { Pool } from "pg";
import {
  authenticate,
  changeLibrary,
  deleteAccount,
  library,
  reserveMail,
  signOut,
} from "../src/server/accounts.ts";

const url = URL.parse(process.env.TEST_DATABASE_URL ?? "");
assert(
  url &&
    ["postgresql:", "postgres:"].includes(url.protocol) &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
    url.pathname === "/inferwise_test" &&
    !url.search &&
    !url.hash,
  "A local inferwise_test database is required.",
);
const schema = `acct_${randomBytes(10).toString("hex")}`;
const pool = new Pool({ connectionString: url.href, options: `-c search_path=${schema}` });
const migration = async () =>
  (
    await Promise.all(
      ["003_accounts", "004_passwords"].map((n) =>
        readFile(new URL(`../db/${n}.sql`, import.meta.url), "utf8"),
      ),
    )
  ).join("\n");
before(async () => {
  await pool.query(`CREATE SCHEMA ${schema}`);
  await pool.query(await migration());
});
beforeEach(async () => {
  await pool.query(
    "TRUNCATE inferwise_accounts,inferwise_sessions,inferwise_auth_windows,inferwise_challenges,inferwise_mail_budget",
  );
});
after(async () => {
  try {
    await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  } finally {
    await pool.end();
  }
});

const secret = randomBytes(32).toString("hex");
const password = "test phrase for an isolated account";
const attempt = (action: "signup" | "login", id: string, pass = password, previous?: string) =>
  authenticate(
    pool,
    "192.0.2.1",
    { email: `${id}@example.invalid`, action, password: pass },
    secret,
    previous,
  );
async function login(id: string, previous?: string) {
  const result = await attempt("signup", id);
  if (result.token) return result.token;
  const existing = await attempt("login", id, password, previous);
  assert(existing.token);
  return existing.token;
}
test("simultaneous registrations create one private account with a salted password", async () => {
  const results = await Promise.all([attempt("signup", "one"), attempt("signup", "ONE")]);
  assert.equal(results.filter((r) => r.token).length, 1);
  assert((await attempt("signup", "second")).token);
  const { rows } = await pool.query("SELECT * FROM inferwise_accounts");
  assert.equal(rows.length, 2);
  assert(!rows[0].password_hash.equals(rows[1].password_hash));
  assert(!JSON.stringify(rows).includes(password));
  assert(!JSON.stringify(rows).includes("example.invalid"));
});
test("login needs the original password and never inherits an earlier email-code identity", async () => {
  const token = await login("first");
  await changeLibrary(pool, token, "save", "private");
  assert.equal((await attempt("login", "first", "incorrect password here")).error, "bad_login");
  assert.equal((await attempt("login", "unknown")).error, "bad_login");
  const second = await attempt("login", "FIRST");
  assert(second.token);
  assert.deepEqual(await library(pool, second.token), ["private"]);
  const legacy = (await import("node:crypto"))
    .createHmac("sha256", secret)
    .update("account|legacy@example.invalid")
    .digest("hex");
  await pool.query("INSERT INTO inferwise_accounts(handle,reports) VALUES ($1,ARRAY['old'])", [
    legacy,
  ]);
  const newToken = await login("legacy");
  assert.deepEqual(await library(pool, newToken), []);
});
test("report email reservations stop at the daily limit", async () => {
  await pool.query(
    "INSERT INTO inferwise_mail_budget VALUES ((now() AT TIME ZONE 'UTC')::date,89)",
  );
  const outcomes = await Promise.all([reserveMail(pool), reserveMail(pool)]);
  assert.equal(outcomes.filter(Boolean).length, 1);
  assert.equal(await reserveMail(pool), false);
});
test("login attempts stop before password work when the account or IP hits its limit", async () => {
  await pool.query("INSERT INTO inferwise_auth_windows(visitor,attempts) VALUES ($1,20)", [
    (await import("node:crypto"))
      .createHmac("sha256", secret)
      .update("password-ip|192.0.2.1")
      .digest("hex"),
  ]);
  assert.equal((await attempt("signup", "first")).error, "rate_limit");
  await pool.query("UPDATE inferwise_auth_windows SET started_at=now()-interval '11 minutes'");
  assert((await attempt("signup", "first")).token);
  await pool.query("UPDATE inferwise_auth_windows SET attempts=8");
  assert.equal((await attempt("login", "first")).error, "rate_limit");
});
test("only the signed-in owner can read and update saved reports", async () => {
  const first = await login("first"),
    second = await login("second");
  assert.deepEqual(await changeLibrary(pool, first, "save", "one"), ["one"]);
  assert.deepEqual(await changeLibrary(pool, first, "save", "one"), ["one"]);
  assert.deepEqual(await changeLibrary(pool, second, "remove", "one"), []);
  await pool.query(await migration());
  assert.deepEqual(await library(pool, first), ["one"]);
  assert.equal(await changeLibrary(pool, "no-session", "save", "one"), undefined);
  await pool.query("UPDATE inferwise_auth_windows SET last_sent=now()-interval '61 seconds'");
  const rotated = await login("first", first);
  assert.equal(await library(pool, first), undefined);
  await signOut(pool, rotated);
  assert.equal(await library(pool, rotated), undefined);
  assert.deepEqual(await library(pool, second), []);
  await pool.query("UPDATE inferwise_sessions SET expires_at=now()");
  assert.equal(await library(pool, second), undefined);
});
test("concurrent saves respect the limit and account deletion revokes all sessions", async () => {
  const a = await login("owner");
  await pool.query("UPDATE inferwise_auth_windows SET last_sent=now()-interval '61 seconds'");
  const b = await login("owner");
  await Promise.all(
    Array.from({ length: 23 }, (_, i) => changeLibrary(pool, a, "save", String(i))),
  );
  const items = await library(pool, b);
  assert.equal(items?.length, 20);
  assert.equal(await changeLibrary(pool, a, "save", "overflow"), "full");
  await changeLibrary(pool, b, "remove", items?.[0] ?? "");
  assert.equal((await library(pool, a))?.length, 19);
  await deleteAccount(pool, a);
  assert.equal(await library(pool, b), undefined);
  assert.equal((await pool.query("SELECT handle FROM inferwise_accounts")).rowCount, 0);
});

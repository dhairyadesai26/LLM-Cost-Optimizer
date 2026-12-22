import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { Pool } from "pg";
import {
  cancelCode,
  changeLibrary,
  deleteAccount,
  issueCode,
  library,
  reserveMail,
  signOut,
  verifyCode,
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
const migration = () => readFile(new URL("../db/003_accounts.sql", import.meta.url), "utf8");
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
const issue = (email = "user@example.invalid", ip = "192.0.2.1") =>
  issueCode(pool, ip, email, secret);
async function login(id: string, previous?: string) {
  const email = `${id}@example.invalid`;
  const pending = await issue(email);
  assert(pending);
  const token = await verifyCode(pool, secret, pending.ticket, pending.code, previous);
  assert(token);
  return token;
}

test("only one session can be created per code, even with simultaneous requests", async () => {
  const pending = await issue();
  assert(pending);
  assert.match(pending.code, /^[0-9]{8}$/);
  const attempt = () => verifyCode(pool, secret, pending.ticket, pending.code);
  const results = await Promise.all([attempt(), attempt()]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await attempt(), null);
  const { rows } = await pool.query("SELECT * FROM inferwise_challenges");
  assert(!JSON.stringify(rows).includes("user@example.invalid"));
  assert(!JSON.stringify(rows).includes(pending.ticket));
});

test("a code is bound to one browser, expires and stops after five mistakes", async () => {
  const pending = await issue();
  assert(pending);
  const { ticket, code } = pending;
  assert.equal(await verifyCode(pool, secret, "another browser", code), null);
  for (let i = 0; i < 5; i++)
    assert.equal(
      await verifyCode(pool, secret, ticket, code === "00000000" ? "11111111" : "00000000"),
      null,
    );
  assert.equal(await verifyCode(pool, secret, ticket, code), null);
  const next = await issue("two@example.invalid");
  assert(next);
  await pool.query("UPDATE inferwise_challenges SET expires_at=now()");
  assert.equal(await verifyCode(pool, secret, next.ticket, next.code), null);
  const failed = await issue("three@example.invalid");
  assert(failed);
  await cancelCode(pool, failed.ticket);
  assert.equal(await verifyCode(pool, secret, failed.ticket, failed.code), null);
});

test("resends enforce cooldown across IPs, invalidate old codes and share a mail cap", async () => {
  const old = await issue();
  assert(old);
  assert.equal(await issue("USER@example.invalid", "192.0.2.2"), null);
  await pool.query("UPDATE inferwise_auth_windows SET last_sent=now()-interval '61 seconds'");
  assert(await issue());
  assert.equal(await verifyCode(pool, secret, old.ticket, old.code), null);
  await pool.query("UPDATE inferwise_mail_budget SET reservations=89");
  const outcomes = await Promise.all([reserveMail(pool), reserveMail(pool)]);
  assert.equal(outcomes.filter(Boolean).length, 1);
  assert.equal(await issue("x@example.invalid"), null);
});

test("an address and IP have separate ten-minute request limits", async () => {
  for (let i = 0; i < 3; i++) {
    await pool.query("UPDATE inferwise_auth_windows SET last_sent=now()-interval '61 seconds'");
    assert(await issue());
  }
  await pool.query("UPDATE inferwise_auth_windows SET last_sent=now()-interval '61 seconds'");
  assert.equal(await issue(), null);
  for (let i = 0; i < 4; i++) assert(await issue(`${i}@example.invalid`));
  assert.equal(await issue("other@example.invalid"), null);
  await pool.query("UPDATE inferwise_auth_windows SET started_at=now()-interval '11 minutes'");
  assert(await issue("other@example.invalid"));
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

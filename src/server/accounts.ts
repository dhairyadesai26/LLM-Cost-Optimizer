import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { Pool } from "pg";
import type { Credentials } from "../domain/auth.ts";

function newKey() {
  return randomBytes(32).toString("base64url");
}
function digest(key: string) {
  return createHash("sha256").update(key).digest();
}
function keyed(secret: string, message: string) {
  return createHmac("sha256", secret).update(message).digest("hex");
}

export async function reserveMail(db: Pool) {
  const result = await db.query("SELECT inferwise_reserve_mail() AS allowed");
  return result.rows[0]?.allowed === true;
}

async function reserveWindow(db: Pool, key: string, limit: number, pauseSeconds: number) {
  const result = await db.query(
    `INSERT INTO inferwise_auth_windows AS w(visitor) VALUES ($1)
 ON CONFLICT (visitor) DO UPDATE SET
   attempts = CASE WHEN w.started_at <= now()-interval '10 minutes' THEN 1 ELSE w.attempts+1 END,
   started_at = CASE WHEN w.started_at <= now()-interval '10 minutes' THEN now() ELSE w.started_at END,
   last_sent = now()
 WHERE (w.attempts<$2 OR w.started_at<=now()-interval '10 minutes')
   AND w.last_sent <= now()-make_interval(secs=>$3)`,
    [key, limit, pauseSeconds],
  );
  return result.rowCount === 1;
}

// scrypt, N=2^15, r=8, p=3. Use a fresh salt per account and an asynchronous
// implementation so password checks do not block the server event loop.
function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, result) =>
      err ? reject(err) : resolve(result),
    );
  });
}

export async function authenticate(
  db: Pool,
  ip: string,
  input: Credentials,
  secret: string,
  previous?: string,
) {
  if (!isIP(ip) || secret.length < 32) throw Error("Invalid settings");
  const address = isIP(ip) === 6 ? new URL(`http://[${ip}]`).hostname : ip;
  const owner = keyed(secret, `password-v1|${input.email.toLowerCase()}`);
  if (
    !(await reserveWindow(db, keyed(secret, `password-ip|${address}`), 20, 0)) ||
    !(await reserveWindow(db, owner, 8, 0))
  )
    return { error: "rate_limit" } as const;
  await db.query(`DELETE FROM inferwise_sessions WHERE expires_at<=now();
 DELETE FROM inferwise_auth_windows WHERE started_at<now()-interval '24 hours'`);

  if (input.action === "signup") {
    const salt = randomBytes(16);
    const hash = await derive(input.password, salt);
    const result = await db.query(
      "INSERT INTO inferwise_accounts(handle,password_salt,password_hash) VALUES ($1,$2,$3) ON CONFLICT(handle) DO NOTHING",
      [owner, salt, hash],
    );
    if (!result.rowCount) return { error: "unavailable_address" } as const;
  } else {
    const result = await db.query<{ password_salt: Buffer; password_hash: Buffer }>(
      "SELECT password_salt,password_hash FROM inferwise_accounts WHERE handle=$1 AND password_hash IS NOT NULL",
      [owner],
    );
    const row = result.rows[0];
    // Always perform the expensive work, even for an unknown account.
    const hash = await derive(input.password, row?.password_salt ?? randomBytes(16));
    if (!row || !timingSafeEqual(hash, row.password_hash)) return { error: "bad_login" } as const;
  }
  const token = newKey();
  const auth = await db.query(
    `WITH old AS (DELETE FROM inferwise_sessions WHERE key_hash=$3)
 INSERT INTO inferwise_sessions(key_hash,owner) SELECT $1,handle FROM inferwise_accounts WHERE handle=$2`,
    [digest(token), owner, previous ? digest(previous) : null],
  );
  if (auth.rowCount !== 1) throw Error("Session unavailable");
  return { token } as const;
}

export async function signOut(db: Pool, session: string) {
  await db.query("DELETE FROM inferwise_sessions WHERE key_hash=$1", [digest(session)]);
}

// Every query derives the owner from a live session, never from the client.
const owner = "(SELECT owner FROM inferwise_sessions WHERE key_hash=$1 AND expires_at>now())";
export async function library(db: Pool, session: string) {
  const result = await db.query<{ reports: string[] }>(
    `SELECT reports FROM inferwise_accounts WHERE handle=${owner}`,
    [digest(session)],
  );
  return result.rows[0]?.reports;
}

export async function changeLibrary(
  db: Pool,
  session: string,
  action: "save" | "remove",
  token: string,
) {
  const sql =
    action === "save"
      ? `UPDATE inferwise_accounts SET reports=array_prepend($2,array_remove(reports,$2))
 WHERE handle=${owner} AND (cardinality(reports)<20 OR $2=ANY(reports)) RETURNING reports`
      : `UPDATE inferwise_accounts SET reports=array_remove(reports,$2)
 WHERE handle=${owner} RETURNING reports`;
  const { rows } = await db.query<{ reports: string[] }>(sql, [digest(session), token]);
  if (rows[0]) return rows[0].reports;
  return (await library(db, session)) ? "full" : undefined;
}

export async function deleteAccount(db: Pool, session: string) {
  await db.query(`DELETE FROM inferwise_accounts WHERE handle=${owner}`, [digest(session)]);
}

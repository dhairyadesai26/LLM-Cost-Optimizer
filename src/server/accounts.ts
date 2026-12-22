import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { isIP } from "node:net";
import type { Pool } from "pg";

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

export async function issueCode(db: Pool, ip: string, email: string, secret: string) {
  if (!isIP(ip) || secret.length < 32) throw Error("Account settings missing");
  const address = isIP(ip) === 6 ? new URL(`http://[${ip}]`).hostname : ip;
  const owner = keyed(secret, `account|${email.toLowerCase()}`);
  if (!(await reserveWindow(db, keyed(secret, `sign-in|${address}`), 8, 0))) return null;
  if (!(await reserveWindow(db, owner, 3, 60))) return null;
  if (!(await reserveMail(db))) return null;
  await db.query(`DELETE FROM inferwise_challenges WHERE expires_at<=now();
 DELETE FROM inferwise_sessions WHERE expires_at<=now();
 DELETE FROM inferwise_auth_windows WHERE started_at<now()-interval '24 hours'`);
  const ticket = newKey();
  const code = randomInt(100_000_000).toString().padStart(8, "0");
  await db.query(
    `INSERT INTO inferwise_challenges (key_hash,owner,code_hash) VALUES ($1,$2,$3)
 ON CONFLICT (owner) DO UPDATE SET key_hash=$1,code_hash=$3,attempts=0,expires_at=now()+interval '10 minutes'`,
    [digest(ticket), owner, codeHash(secret, ticket, code)],
  );
  return { ticket, code };
}

function codeHash(secret: string, ticket: string, code: string) {
  return Buffer.from(keyed(secret, `email-code|${ticket}|${code}`), "hex");
}

export async function cancelCode(db: Pool, ticket: string) {
  await db.query("DELETE FROM inferwise_challenges WHERE key_hash=$1", [digest(ticket)]);
}

// A successful code consumes all remaining attempts in the same row update.
// Concurrent requests recheck the attempt limit after the first write.
export async function verifyCode(
  db: Pool,
  secret: string,
  ticket: string,
  code: string,
  previous?: string,
) {
  const token = newKey();
  const result = await db.query(
    `WITH attempt AS (
 UPDATE inferwise_challenges SET attempts=CASE WHEN code_hash=$2 THEN 5 ELSE attempts+1 END
 WHERE key_hash=$1 AND expires_at>now() AND attempts<5
 RETURNING owner,code_hash=$2 AS valid
 ), account AS (
 INSERT INTO inferwise_accounts(handle) SELECT owner FROM attempt WHERE valid
 ON CONFLICT(handle) DO UPDATE SET handle=excluded.handle RETURNING handle
 ), old AS (
 DELETE FROM inferwise_sessions WHERE key_hash=$4 AND EXISTS(SELECT 1 FROM account)
 )
 INSERT INTO inferwise_sessions(key_hash,owner) SELECT $3,handle FROM account`,
    [
      digest(ticket),
      codeHash(secret, ticket, code),
      digest(token),
      previous ? digest(previous) : null,
    ],
  );
  return result.rowCount === 1 ? token : null;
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

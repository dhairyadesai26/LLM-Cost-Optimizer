import { readFile } from "node:fs/promises";
import { Client } from "pg";

async function setup() {
  const url = URL.parse(process.env.DATABASE_URL ?? "");
  if (!url || !["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname) {
    console.error("Set DATABASE_URL to the InferWise Postgres connection string first.");
    process.exitCode = 1;
    return;
  }
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (!local && !["require", "verify-full"].includes(url.searchParams.get("sslmode") ?? "")) {
    console.error("Use the secure connection string from Neon with sslmode=require or verify-full.");
    process.exitCode = 1;
    return;
  }

  const sql = await readFile(new URL("../db/001_limits.sql", import.meta.url), "utf8");
  const client = new Client({
    connectionString: url.href,
    connectionTimeoutMillis: 10_000,
    query_timeout: 15_000,
  });
  try {
    await client.connect();
    await client.query(sql);
    console.log("The request limits and daily budget are ready.");
  } finally {
    await client.end();
  }
}

setup().catch(() => {
  // Some driver errors include connection details. Do not print them in logs.
  console.error("Database setup failed. Check the connection, network and database permissions.");
  process.exitCode = 1;
});

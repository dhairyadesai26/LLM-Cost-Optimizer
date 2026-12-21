import "server-only";
import { Pool } from "pg";

let pool: Pool | undefined;

export function database(connectionString: string) {
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 3,
      connectionTimeoutMillis: 2000,
      query_timeout: 2500,
      idleTimeoutMillis: 10_000,
    });
    // Idle connection errors must not crash the process or reveal connection details.
    pool.on("error", () => console.error("Idle database connection lost."));
  }
  return pool;
}

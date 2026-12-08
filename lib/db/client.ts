import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let sql: NeonQueryFunction<false, false> | null = null;

/** Neon HTTP client. Created on first use, so builds without DATABASE_URL still succeed. */
export function db() {
  if (!sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");
    sql = neon(url);
  }
  return sql;
}

export const dbConfigured = () => Boolean(process.env.DATABASE_URL);

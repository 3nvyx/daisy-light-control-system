// Applies db/schema.sql + db/seed.sql to DATABASE_URL in one transaction.
// Usage: npm run db:setup   (reads .env.local if present). WARNING: drops and recreates the 10 tables.
import { readFile } from "node:fs/promises";
import { Pool } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Add it to .env.local (see .env.example).");
  process.exit(1);
}

const dir = new URL(".", import.meta.url);
const schema = await readFile(new URL("schema.sql", dir), "utf8");
const seed = await readFile(new URL("seed.sql", dir), "utf8");

const pool = new Pool({ connectionString: url });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(schema);
  await client.query(seed);
  await client.query("COMMIT");

  const { rows } = await client.query(`
    SELECT 'designer' AS t, count(*)::int AS n FROM designer UNION ALL
    SELECT 'client', count(*) FROM client UNION ALL
    SELECT 'hue_bridge', count(*) FROM hue_bridge UNION ALL
    SELECT 'load', count(*) FROM load UNION ALL
    SELECT 'scene', count(*) FROM scene UNION ALL
    SELECT 'scene_assignment', count(*) FROM scene_assignment UNION ALL
    SELECT 'scene_assignment_removed', count(*) FROM scene_assignment_removed UNION ALL
    SELECT 'light_group', count(*) FROM light_group UNION ALL
    SELECT 'scene_load', count(*) FROM scene_load UNION ALL
    SELECT 'light_group_load', count(*) FROM light_group_load`);
  console.log("Schema and seed applied. Row counts:");
  for (const r of rows) console.log(`  ${r.t.padEnd(26)} ${r.n}`);
} catch (err) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("db:setup failed, rolled back:", err.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}

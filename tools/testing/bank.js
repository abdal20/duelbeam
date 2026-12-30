import { openBank } from '../../bank.js';

/* Tests keep everything in memory. With TEST_DATABASE_URL they run on a real Postgres, each in its own empty schema. */
export async function makeBank() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return openBank();
  const { default: pg } = await import('pg');
  const schema = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const first = new pg.Client({ connectionString: url });
  await first.connect();
  await first.query(`create schema ${schema}`);
  await first.end();
  const pool = new pg.Pool({ connectionString: url, max: 6, options: `-c search_path=${schema}`, allowExitOnIdle: true });
  return openBank({ pool });
}

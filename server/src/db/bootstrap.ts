import { pool } from "./index";
import { logger } from "../lib/logger";

/**
 * Ensures required PostgreSQL extensions, FTS/geo indexes, and updated_at triggers exist.
 * Safe to execute idempotently after Drizzle migrations.
 */
export async function ensurePostgresExtensionsAndTriggers(): Promise<void> {
  const statements = [
    `CREATE EXTENSION IF NOT EXISTS pgcrypto;`,
    `CREATE EXTENSION IF NOT EXISTS citext;`,
    `CREATE EXTENSION IF NOT EXISTS pg_trgm;`,
    `CREATE EXTENSION IF NOT EXISTS cube;`,
    `CREATE EXTENSION IF NOT EXISTS earthdistance;`,
    `CREATE OR REPLACE FUNCTION public.set_updated_at()
     RETURNS TRIGGER LANGUAGE plpgsql AS $$
     BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;`,
    // Full-text & trigram search indexes on tasks
    `CREATE INDEX IF NOT EXISTS tasks_title_trgm_idx ON tasks USING GIN (title gin_trgm_ops);`,
    `CREATE INDEX IF NOT EXISTS tasks_fts_idx ON tasks USING GIN (to_tsvector('english', coalesce(title,'') || ' ' || coalesce(description,'')));`,
    // Geospatial GiST indexes using cube/earthdistance
    `CREATE INDEX IF NOT EXISTS tasks_geo_idx ON tasks USING GIST (ll_to_earth(location_lat, location_lng)) WHERE location_lat IS NOT NULL AND location_lng IS NOT NULL;`,
    `CREATE INDEX IF NOT EXISTS profiles_geo_idx ON profiles USING GIST (ll_to_earth(location_lat, location_lng)) WHERE location_lat IS NOT NULL AND location_lng IS NOT NULL;`,
  ];

  for (const sql of statements) {
    await pool.query(sql);
  }

  const tablesWithUpdatedAt = [
    "users",
    "profiles",
    "tasks",
    "task_requests",
    "wallets",
    "escrow_holds",
    "transactions",
    "disputes",
    "blog_posts",
  ];

  for (const table of tablesWithUpdatedAt) {
    await pool.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = '${table}_set_updated_at') THEN
          CREATE TRIGGER ${table}_set_updated_at
          BEFORE UPDATE ON ${table}
          FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
        END IF;
      END $$;
    `);
  }

  logger.info("PostgreSQL extensions, geo/FTS indexes, and triggers verified");
}

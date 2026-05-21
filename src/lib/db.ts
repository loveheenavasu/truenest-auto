import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";
import { validateEnv } from "@/lib/schemas";

let pool: Pool | undefined;

function getPool(): Pool {
  if (!pool) {
    const env = validateEnv();
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return pool;
}

export const db = {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>> {
    return getPool().query<T>(text, params);
  },

  connect(): Promise<PoolClient> {
    return getPool().connect();
  },
};

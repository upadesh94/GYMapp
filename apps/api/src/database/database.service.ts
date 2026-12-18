import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ResolvedTenant {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
}

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const connectionString =
      process.env.APP_DATABASE_URL ??
      'postgresql://gymapp_app:gymapp_app_password@localhost:5432/gymapp';

    this.pool = new Pool({
      connectionString,
      max: 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  /**
   * Resolves a public tenant record by slug via SECURITY DEFINER SQL function
   * without bypassing RLS on any other tables.
   */
  async resolveTenantBySlug(slug: string): Promise<ResolvedTenant | null> {
    const res = await this.pool.query<ResolvedTenant>(
      `SELECT id, name, slug, timezone, currency FROM resolve_tenant_by_slug($1)`,
      [slug],
    );
    return res.rows[0] ?? null;
  }

  /**
   * Executes a callback inside a PostgreSQL transaction with `app.current_tenant_id`
   * scoped via `SET LOCAL`, ensuring Row-Level Security (RLS) is strictly enforced.
   */
  async withTenant<T>(
    tenantId: string,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    if (!UUID_REGEX.test(tenantId)) {
      throw new Error('Invalid tenantId UUID');
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        "SELECT set_config('app.current_tenant_id', $1, true)",
        [tenantId],
      );
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async queryWithTenant<T extends QueryResultRow = QueryResultRow>(
    tenantId: string,
    text: string,
    params: unknown[] = [],
  ): Promise<QueryResult<T>> {
    return this.withTenant(tenantId, (client) => client.query<T>(text, params));
  }
}

/**
 * Optional Durable PostgreSQL Document Store for Multi-Tenant SaaS Persistence
 *
 * When DATABASE_URL is configured (e.g. Render Postgres, Neon, Supabase),
 * platform metadata and isolated tenant stores are mirrored in PostgreSQL
 * so cooperatives, users, and records survive Render free-tier container
 * spin-downs and redeployments without data loss.
 */
export class PersistentDocumentStore {
  constructor() {
    this.pool = null;
    this.enabled = false;
    this.initError = null;
    this.writeQueue = Promise.resolve();
  }

  async init() {
    const connectionString = (process.env.DATABASE_URL || '').trim();
    if (!connectionString) {
      return { enabled: false, mode: 'filesystem' };
    }

    try {
      const pgModule = await import('pg');
      const Pool = pgModule.Pool || pgModule.default?.Pool;
      if (!Pool) {
        throw new Error('pg Pool export not found');
      }

      const isLocalDb =
        connectionString.includes('localhost') ||
        connectionString.includes('127.0.0.1');
      const useSsl =
        process.env.PGSSLMODE !== 'disable' &&
        (!isLocalDb || process.env.PGSSLMODE === 'require');

      this.pool = new Pool({
        connectionString,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 15000
      });

      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS dairy_kv_store (
          store_key TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      this.enabled = true;
      this.initError = null;
      console.log('[PersistentStore] PostgreSQL durable backend connected and ready.');
      return { enabled: true, mode: 'postgresql' };
    } catch (err) {
      this.initError = err?.message || String(err);
      this.enabled = false;
      this.pool = null;
      console.error('[PersistentStore] Failed to initialize PostgreSQL store:', this.initError);
      return { enabled: false, mode: 'filesystem', error: this.initError };
    }
  }

  async loadDocument(key) {
    if (!this.enabled || !this.pool) return null;
    try {
      const res = await this.pool.query(
        'SELECT payload FROM dairy_kv_store WHERE store_key = $1',
        [key]
      );
      if (res.rows && res.rows.length > 0) {
        return res.rows[0].payload;
      }
      return null;
    } catch (err) {
      console.error(`[PersistentStore] Error loading key "${key}":`, err.message);
      return null;
    }
  }

  async loadAllTenants() {
    if (!this.enabled || !this.pool) return [];
    try {
      const res = await this.pool.query(
        "SELECT store_key, payload FROM dairy_kv_store WHERE store_key LIKE 'tenant:%'"
      );
      return (res.rows || [])
        .map(row => ({
          tenantId: Number(String(row.store_key).replace('tenant:', '')),
          data: row.payload
        }))
        .filter(item => Number.isFinite(item.tenantId) && item.tenantId > 0 && item.data);
    } catch (err) {
      console.error('[PersistentStore] Error loading tenants:', err.message);
      return [];
    }
  }

  enqueueWrite(taskFn) {
    if (!this.enabled || !this.pool) return Promise.resolve();
    const run = this.writeQueue.then(taskFn, taskFn);
    this.writeQueue = run.catch(err => {
      console.error('[PersistentStore] Async write error:', err?.message || err);
    });
    return run;
  }

  saveDocument(key, data) {
    if (!this.enabled || !this.pool) return Promise.resolve();
    const snapshot = JSON.stringify(data);
    return this.enqueueWrite(async () => {
      await this.pool.query(
        `
        INSERT INTO dairy_kv_store (store_key, payload, updated_at)
        VALUES ($1, $2::jsonb, NOW())
        ON CONFLICT (store_key)
        DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW();
        `,
        [key, snapshot]
      );
    });
  }

  deleteDocument(key) {
    if (!this.enabled || !this.pool) return Promise.resolve();
    return this.enqueueWrite(async () => {
      await this.pool.query('DELETE FROM dairy_kv_store WHERE store_key = $1', [key]);
    });
  }

  async flush() {
    if (!this.enabled) return;
    await this.writeQueue;
  }
}

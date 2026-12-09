import pg from 'pg';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';

// Return NUMERIC as JS numbers and DATE as 'YYYY-MM-DD' strings.
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://dairy:dairy@localhost:5432/dairy',
});

export const q = (text, params) => pool.query(text, params);

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await fn(client);
    await client.query('COMMIT');
    return r;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export const DEFAULT_SETTINGS = {
  centre_name: 'My Dairy Collection Centre',
  centre_address: '',
  centre_phone: '',
  payment_cycle_days: 10,
  default_snf: 8.5,
  sms_enabled: false,
};

export async function migrate() {
  const sql = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  await q(sql);
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    await q('INSERT INTO settings(key, value) VALUES ($1, $2) ON CONFLICT DO NOTHING', [k, JSON.stringify(v)]);
  }
  const { rows } = await q('SELECT count(*)::int AS n FROM users');
  if (rows[0].n === 0) {
    const pw = process.env.ADMIN_PASSWORD || 'admin123';
    await q("INSERT INTO users(name, username, password_hash, role) VALUES ('Owner', 'admin', $1, 'owner')", [
      bcrypt.hashSync(pw, 10),
    ]);
    console.log('Created owner login: admin /', process.env.ADMIN_PASSWORD ? '(ADMIN_PASSWORD)' : 'admin123 — change it!');
  }
}

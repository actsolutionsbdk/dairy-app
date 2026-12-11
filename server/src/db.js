import mysql from 'mysql2/promise';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';

// Connection: DATABASE_URL=mysql://user:password@host:3306/dbname
const url = new URL(process.env.DATABASE_URL || 'mysql://dairy:dairy@localhost:3306/dairy');

export const pool = mysql.createPool({
  host: url.hostname,
  port: +url.port || 3306,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: url.pathname.slice(1),
  connectionLimit: 10,
  // MySQL 8's default login method needs this when not using TLS; safe on the same PC.
  allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(url.hostname) || process.env.MYSQL_ALLOW_PUBLIC_KEY === '1',
  multipleStatements: true,
  dateStrings: ['DATE'], // DATE columns as 'YYYY-MM-DD'
  decimalNumbers: true, // DECIMAL as JS numbers
  timezone: 'Z',
  typeCast(field, next) {
    if (field.type === 'TINY' && field.length === 1) {
      const v = field.string();
      return v === null ? null : v === '1';
    }
    if (field.type === 'NEWDECIMAL') {
      const v = field.string();
      return v === null ? null : Number(v);
    }
    return next();
  },
});

// Error codes used by the routes (kept from the original Postgres version).
const ERR = { 1062: '23505', 1451: '23503', 1452: '23503', 3819: '23514', 1292: '22P02', 1366: '22P02', 1264: '22P02', 1048: '22P02' };

// Queries are written with $1, $2 placeholders (a number may repeat); convert to MySQL's ?.
function convert(text, params = []) {
  const values = [];
  const sql = text.replace(/\$(\d+)/g, (_, n) => {
    values.push(params[+n - 1]);
    return '?';
  });
  return [sql, values.map((v) => (typeof v === 'boolean' ? (v ? 1 : 0) : v))];
}

async function run(conn, text, params) {
  const [sql, values] = convert(text, params);
  try {
    const [res] = await conn.query(sql, values);
    if (Array.isArray(res)) return { rows: res, rowCount: res.length };
    return { rows: [], rowCount: res.affectedRows, insertId: res.insertId };
  } catch (e) {
    if (ERR[e.errno]) e.code = ERR[e.errno];
    throw e;
  }
}

export const q = (text, params) => run(pool, text, params);

export async function tx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const r = await fn({ query: (t, p) => run(conn, t, p) });
    await conn.commit();
    return r;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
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
  await pool.query(sql);
  // Upgrades for databases made by older versions.
  for (const [col, type] of [['bank_name', 'VARCHAR(60)'], ['aadhaar', 'VARCHAR(20)'], ['address', 'VARCHAR(255)'], ['category', 'VARCHAR(10)'], ['account_holder', 'VARCHAR(100)'], ['bank_branch', 'VARCHAR(60)']]) {
    const { rows } = await q(`SHOW COLUMNS FROM farmers LIKE '${col}'`);
    if (!rows.length) await q(`ALTER TABLE farmers ADD COLUMN ${col} ${type}`);
  }
  if (!(await q("SHOW COLUMNS FROM collections LIKE 'can_id'")).rows.length) await q('ALTER TABLE collections ADD COLUMN can_id INT NULL');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    await q('INSERT IGNORE INTO settings(`key`, value) VALUES ($1, $2)', [k, JSON.stringify(v)]);
  }
  const { rows } = await q('SELECT count(*) AS n FROM users');
  if (rows[0].n === 0) {
    const pw = process.env.ADMIN_PASSWORD || 'admin123';
    await q("INSERT INTO users(name, username, password_hash, role) VALUES ('Owner', 'admin', $1, 'owner')", [bcrypt.hashSync(pw, 10)]);
    console.log('Created owner login: admin /', process.env.ADMIN_PASSWORD ? '(ADMIN_PASSWORD)' : 'admin123 — change it!');
  }
}

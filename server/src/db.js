import mysql from 'mysql2/promise';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { AsyncLocalStorage } from 'node:async_hooks';

// Connection: DATABASE_URL=mysql://user:password@host:3306/dbname
const url = new URL(process.env.DATABASE_URL || 'mysql://dairy:dairy@localhost:3306/dairy');

export const MASTER_DB = url.pathname.slice(1);
const poolOptions = (database) => ({
  host: url.hostname,
  port: +url.port || 3306,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database,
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

// ---------- Many farms ----------
// Every farm has its own MySQL database; a request only ever talks to its own farm's database.
export const pool = mysql.createPool(poolOptions(MASTER_DB));
const pools = new Map([[MASTER_DB, pool]]);
export const poolFor = (dbName) => {
  if (!pools.has(dbName)) pools.set(dbName, mysql.createPool(poolOptions(dbName)));
  return pools.get(dbName);
};
export const rootConnection = (password) => mysql.createConnection({ ...poolOptions(undefined), user: 'root', password, connectionLimit: undefined });
export async function closeAll() { await Promise.all([...pools.values()].map((p) => p.end())); }

const als = new AsyncLocalStorage();
const currentPool = () => als.getStore()?.pool || pool;
export const currentFarm = () => als.getStore()?.farm || { id: 1, code: 'main', db_name: MASTER_DB };
export const inFarm = (farm, fn) => als.run({ farm, pool: poolFor(farm.db_name) }, fn);
// Same, for Express: everything after next() runs against this farm's database.
export const enterFarm = (farm, next) => als.run({ farm, pool: poolFor(farm.db_name) }, next);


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

export const q = (text, params) => run(currentPool(), text, params);
export const qMaster = (text, params) => run(pool, text, params);

export async function tx(fn) {
  const conn = await currentPool().getConnection();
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

export async function migrate({ createAdmin = true } = {}) {
  const sql = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  await currentPool().query(sql);
  // Upgrades for databases made by older versions.
  for (const [col, type] of [['bank_name', 'VARCHAR(60)'], ['aadhaar', 'VARCHAR(20)'], ['address', 'VARCHAR(255)'], ['category', 'VARCHAR(10)'], ['account_holder', 'VARCHAR(100)'], ['bank_branch', 'VARCHAR(60)'], ['name_or', 'VARCHAR(100) CHARACTER SET utf8mb4']]) {
    const { rows } = await q(`SHOW COLUMNS FROM farmers LIKE '${col}'`);
    if (!rows.length) await q(`ALTER TABLE farmers ADD COLUMN ${col} ${type}`);
  }
  if (!(await q("SHOW COLUMNS FROM collections LIKE 'can_id'")).rows.length) await q('ALTER TABLE collections ADD COLUMN can_id INT NULL');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    await q('INSERT IGNORE INTO settings(`key`, value) VALUES ($1, $2)', [k, JSON.stringify(v)]);
  }
  const { rows } = await q('SELECT count(*) AS n FROM users');
  if (createAdmin && rows[0].n === 0) {
    const pw = process.env.ADMIN_PASSWORD || 'admin123';
    await q("INSERT INTO users(name, username, password_hash, role) VALUES ('Owner', 'admin', $1, 'owner')", [bcrypt.hashSync(pw, 10)]);
    console.log('Created owner login: admin /', process.env.ADMIN_PASSWORD ? '(ADMIN_PASSWORD)' : 'admin123 — change it!');
  }
}

// The list of farms lives in the main database; the existing data there is farm 1 ("main").
export async function ensureFarms() {
  await qMaster(`CREATE TABLE IF NOT EXISTS farms (
    id INT AUTO_INCREMENT PRIMARY KEY, code VARCHAR(20) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL,
    db_name VARCHAR(64) NOT NULL UNIQUE, active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  const s = (await qMaster("SELECT value FROM settings WHERE `key`='centre_name'")).rows[0];
  await qMaster("INSERT IGNORE INTO farms(id, code, name, db_name) VALUES (1, 'main', $1, $2)", [s ? JSON.parse(s.value) : 'Main farm', MASTER_DB]);
  if (!(await qMaster("SHOW COLUMNS FROM users LIKE 'is_super'")).rows.length) await qMaster('ALTER TABLE users ADD COLUMN is_super BOOLEAN NOT NULL DEFAULT FALSE');
  if (!(await qMaster('SELECT id FROM users WHERE is_super')).rows.length)
    await qMaster("UPDATE users SET is_super=TRUE WHERE id=(SELECT id FROM (SELECT min(id) AS id FROM users WHERE role='owner') x)");
}

const upgraded = new Set([MASTER_DB]);
export async function farmBy(col, val) {
  const { rows } = await qMaster(`SELECT * FROM farms WHERE ${col === 'id' ? 'id' : 'code'}=$1`, [val]);
  const f = rows[0];
  if (f && !upgraded.has(f.db_name) && f.active) {
    await inFarm(f, () => migrate({ createAdmin: false }));
    upgraded.add(f.db_name);
  }
  return f;
}

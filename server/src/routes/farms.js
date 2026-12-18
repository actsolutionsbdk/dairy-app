// Many farms: only the main administrator (super admin of farm 1) can see and manage them.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { qMaster, q, farmBy, inFarm, migrate, MASTER_DB, rootConnection } from '../db.js';
import { superOnly, HttpError } from '../auth.js';
import { insert } from '../crud.js';

export const farms = Router();
const master = { query: qMaster };
const quoteDb = (n) => '`' + String(n).replace(/`/g, '') + '`';

function farmCode(c) {
  c = String(c || '').trim().toLowerCase();
  if (!/^[a-z0-9]{2,20}$/.test(c)) throw new HttpError(400, 'Farm code: 2 to 20 letters or numbers, no spaces');
  return c;
}

farms.get('/farms', superOnly, async (req, res) => {
  const { rows } = await qMaster('SELECT id, code, name, db_name, active, created_at FROM farms ORDER BY id');
  for (const f of rows) {
    const db = quoteDb(f.db_name);
    try {
      f.farmers = (await qMaster(`SELECT count(*) AS n FROM ${db}.farmers WHERE active`)).rows[0].n;
      f.users = (await qMaster(`SELECT count(*) AS n FROM ${db}.users WHERE active`)).rows[0].n;
      f.last_entry = (await qMaster(`SELECT max(date) AS d FROM ${db}.collections`)).rows[0].d;
    } catch {
      f.farmers = null;
    }
    delete f.db_name;
  }
  res.json(rows);
});

// With the MySQL root password: create the database and let the app's MySQL user manage all farm databases.
async function grantFarmDatabases(rootPw, dbName) {
  let root;
  try {
    root = await rootConnection(rootPw);
  } catch {
    throw new HttpError(400, 'NEEDS_ROOT: MySQL root password is not correct.');
  }
  try {
    await root.query(`CREATE DATABASE IF NOT EXISTS ${quoteDb(dbName)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    const pattern = MASTER_DB.replace(/_/g, '\\_') + '\\_%';
    const user = decodeURIComponent(new URL(process.env.DATABASE_URL || 'mysql://dairy@x/dairy').username);
    const [hosts] = await root.query('SELECT host FROM mysql.user WHERE user=?', [user]);
    for (const { host } of hosts) await root.query(`GRANT ALL PRIVILEGES ON ${quoteDb(pattern)}.* TO ?@?`, [user, host]);
    await root.query('FLUSH PRIVILEGES');
  } finally {
    await root.end();
  }
}

farms.post('/farms', superOnly, async (req, res) => {
  const b = req.body || {};
  for (const k of ['code', 'name', 'owner_username', 'owner_password'])
    if (!String(b[k] ?? '').trim()) throw new HttpError(400, `${k} is required`);
  const code = farmCode(b.code);
  if (code === 'main' || (await farmBy('code', code))) throw new HttpError(400, 'This farm code is already used');
  if (String(b.owner_password).length < 4) throw new HttpError(400, 'Owner password must be at least 4 characters');
  const dbName = `${MASTER_DB}_${code}`;
  try {
    await qMaster(`CREATE DATABASE IF NOT EXISTS ${quoteDb(dbName)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } catch {
    if (!b.mysql_root_password)
      throw new HttpError(400, 'NEEDS_ROOT: The app is not yet allowed to make new databases. Enter the MySQL root password once (the same one used in setup).');
    await grantFarmDatabases(String(b.mysql_root_password), dbName);
  }
  const username = String(b.owner_username).trim().toLowerCase();
  await inFarm({ id: 0, db_name: dbName }, async () => {
    await migrate({ createAdmin: false });
    await q('INSERT INTO settings(`key`,value) VALUES ($1,$2) ON DUPLICATE KEY UPDATE value=VALUES(value)', ['centre_name', JSON.stringify(String(b.name).trim())]);
    if (!(await q('SELECT id FROM users WHERE username=$1', [username])).rows.length)
      await q("INSERT INTO users(name, username, password_hash, role) VALUES ($1, $2, $3, 'owner')",
        [String(b.owner_name || '').trim() || 'Owner', username, bcrypt.hashSync(String(b.owner_password), 10)]);
  });
  const f = await insert('farms', { code, name: String(b.name).trim(), db_name: dbName }, master);
  delete f.db_name;
  res.status(201).json(f);
});

farms.put('/farms/:id', superOnly, async (req, res) => {
  const f = (await qMaster('SELECT * FROM farms WHERE id=$1', [req.params.id])).rows[0];
  if (!f) throw new HttpError(404, 'Not found');
  const b = req.body || {};
  const data = {};
  if (String(b.name ?? '').trim()) data.name = String(b.name).trim();
  if ('active' in b) {
    if (f.id === 1 && !b.active) throw new HttpError(400, 'The main farm cannot be switched off');
    data.active = !!b.active;
  }
  const keys = Object.keys(data);
  if (keys.length)
    await qMaster(`UPDATE farms SET ${keys.map((k, i) => `${k}=$${i + 1}`).join(',')} WHERE id=$${keys.length + 1}`, [...Object.values(data), f.id]);
  // Reset a farm user's password (for an owner who forgot it).
  if (b.reset_username && b.reset_password) {
    if (String(b.reset_password).length < 4) throw new HttpError(400, 'Password must be at least 4 characters');
    const n = await inFarm(f, async () =>
      (await q('UPDATE users SET password_hash=$1, active=TRUE WHERE username=$2',
        [bcrypt.hashSync(String(b.reset_password), 10), String(b.reset_username).trim().toLowerCase()])).rowCount);
    if (!n) throw new HttpError(400, 'No user with this username in that farm');
  }
  res.json((await qMaster('SELECT id, code, name, active, created_at FROM farms WHERE id=$1', [f.id])).rows[0]);
});

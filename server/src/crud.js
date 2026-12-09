// Small helpers for simple list/create/update/delete endpoints.
import { q } from './db.js';
import { HttpError } from './auth.js';

export function pick(body, fields) {
  const out = {};
  for (const f of fields) if (body[f] !== undefined) out[f] = body[f] === '' ? null : body[f];
  return out;
}

export async function insert(table, data, db = { query: q }) {
  const keys = Object.keys(data);
  if (!keys.length) throw new HttpError(400, 'Nothing to save');
  const r = await db.query(
    `INSERT INTO ${table}(${keys.join(',')}) VALUES (${keys.map((_, i) => '$' + (i + 1)).join(',')})`,
    Object.values(data)
  );
  const { rows } = await db.query(`SELECT * FROM ${table} WHERE id=$1`, [r.insertId]);
  return rows[0];
}

export async function update(table, id, data, db = { query: q }) {
  const keys = Object.keys(data);
  if (!keys.length) throw new HttpError(400, 'Nothing to save');
  await db.query(
    `UPDATE ${table} SET ${keys.map((k, i) => `${k}=$${i + 1}`).join(',')} WHERE id=$${keys.length + 1}`,
    [...Object.values(data), id]
  );
  const { rows } = await db.query(`SELECT * FROM ${table} WHERE id=$1`, [id]);
  if (!rows[0]) throw new HttpError(404, 'Not found');
  return rows[0];
}

export async function remove(table, id) {
  const { rowCount } = await q(`DELETE FROM ${table} WHERE id=$1`, [id]);
  if (!rowCount) throw new HttpError(404, 'Not found');
  return { ok: true };
}

export function need(body, fields) {
  const missing = fields.filter((f) => body[f] === undefined || body[f] === null || body[f] === '');
  if (missing.length) throw new HttpError(400, `Missing: ${missing.join(', ')}`);
}

// Mount standard routes for a simple table.
export function simpleCrud(router, path, table, fields, { required = [], order = 'id DESC', ownerWrite, filters = {} } = {}) {
  const guard = ownerWrite ? [ownerWrite] : [];
  router.get(path, async (req, res) => {
    const where = [];
    const params = [];
    for (const [param, sql] of Object.entries(filters)) {
      if (req.query[param]) {
        params.push(req.query[param]);
        where.push(sql.replace('?', '$' + params.length));
      }
    }
    const { rows } = await q(
      `SELECT * FROM ${table} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order} LIMIT 2000`,
      params
    );
    res.json(rows);
  });
  router.post(path, ...guard, async (req, res) => {
    need(req.body, required);
    res.status(201).json(await insert(table, pick(req.body, fields)));
  });
  router.put(`${path}/:id`, ...guard, async (req, res) => {
    res.json(await update(table, req.params.id, pick(req.body, fields)));
  });
  router.delete(`${path}/:id`, ...guard, async (req, res) => {
    res.json(await remove(table, req.params.id));
  });
}

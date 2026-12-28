import { Router } from 'express';
import { q, tx } from '../db.js';
import { HttpError, ownerOnly } from '../auth.js';
import { pick, insert, update, need } from '../crud.js';
import { statement, balanceAsOf } from '../ledger.js';

const FIELDS = ['code', 'name', 'name_or', 'father_name', 'village', 'address', 'phone', 'milk_type', 'bank_account', 'bank_name', 'ifsc', 'upi', 'aadhaar', 'category', 'account_holder', 'bank_branch', 'opening_balance', 'active'];
export const CATEGORIES = ['Gen', 'OBC', 'SEBC', 'SC', 'ST'];
// Social category: accepts any spelling (gen, General, obc, ...) and stores Gen / OBC / SEBC / SC / ST.
function farmerData(body) {
  const d = pick(body, FIELDS);
  if ('category' in d) {
    const c = String(d.category ?? '').trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (!c) d.category = null;
    else if (c === 'GEN' || c === 'GENERAL' || c === 'UR') d.category = 'Gen';
    else if (CATEGORIES.includes(c)) d.category = c;
    else throw new HttpError(400, `Category must be one of ${CATEGORIES.join(', ')}`);
  }
  return d;
}
export const farmers = Router();

farmers.get('/farmers', async (req, res) => {
  const params = [];
  let where = 'TRUE';
  if (req.query.search) {
    params.push('%' + req.query.search + '%');
    params.push(Number(req.query.search) || -1);
    where += ' AND (name LIKE $1 OR name_or LIKE $1 OR village LIKE $1 OR phone LIKE $1 OR code = $2)';
  }
  if (req.query.active !== 'all') where += ' AND active';
  const { rows } = await q(`SELECT f.*, (SELECT UNIX_TIMESTAMP(p.updated_at) FROM farmer_photos p WHERE p.farmer_id=f.id) AS photo_v FROM farmers f WHERE ${where} ORDER BY code`, params);
  if (req.query.with_balance) {
    const today = new Date().toISOString().slice(0, 10);
    for (const f of rows) f.balance = await balanceAsOf(f.id, today);
  }
  res.json(rows);
});

farmers.get('/farmers/next-code', async (req, res) => {
  const { rows } = await q('SELECT COALESCE(max(code),0)+1 AS code FROM farmers');
  res.json(rows[0]);
});

farmers.get('/farmers/by-code/:code', async (req, res) => {
  const { rows } = await q('SELECT * FROM farmers WHERE code=$1', [req.params.code]);
  if (!rows[0]) throw new HttpError(404, 'No farmer with this code');
  res.json(rows[0]);
});

farmers.get('/farmers/:id', async (req, res) => {
  const { rows } = await q('SELECT f.*, (SELECT UNIX_TIMESTAMP(p.updated_at) FROM farmer_photos p WHERE p.farmer_id=f.id) AS photo_v FROM farmers f WHERE id=$1', [req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'Not found');
  rows[0].balance = await balanceAsOf(rows[0].id, new Date().toISOString().slice(0, 10));
  res.json(rows[0]);
});

farmers.post('/farmers', async (req, res) => {
  need(req.body, ['code', 'name']);
  try {
    res.status(201).json(await insert('farmers', farmerData(req.body)));
  } catch (e) {
    if (e.code === '23505') throw new HttpError(400, 'This farmer code is already used');
    throw e;
  }
});

farmers.put('/farmers/:id', async (req, res) => {
  const data = farmerData(req.body);
  if (req.user.role !== 'owner') delete data.opening_balance;
  res.json(await update('farmers', req.params.id, data));
});

farmers.delete('/farmers/:id', ownerOnly, async (req, res) => {
  // Keep history: deactivate instead of deleting.
  res.json(await update('farmers', req.params.id, { active: false }));
});

// Bulk import: adds farmers whose code is new; with update_existing, fills in details of existing codes.
farmers.post('/farmers/import', ownerOnly, async (req, res) => {
  const list = Array.isArray(req.body?.farmers) ? req.body.farmers : [];
  let added = 0, updated = 0, skipped = 0;
  await tx(async (db) => {
    for (const raw of list) {
      const f = farmerData(raw);
      if (!f.code || !f.name) { skipped++; continue; }
      const { rows } = await db.query('SELECT id FROM farmers WHERE code=$1', [f.code]);
      if (!rows[0]) { await insert('farmers', f, db); added++; }
      else if (req.body.update_existing) {
        const data = Object.fromEntries(Object.entries(f).filter(([k, v]) => v != null && k !== 'code' && k !== 'opening_balance'));
        if (Object.keys(data).length) await update('farmers', rows[0].id, data, db);
        updated++;
      } else skipped++;
    }
  });
  res.json({ added, updated, skipped });
});

// ---------- Photos ----------
farmers.get('/farmers/:id/photo', async (req, res) => {
  const { rows } = await q('SELECT mime, data FROM farmer_photos WHERE farmer_id=$1', [req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'No photo');
  res.setHeader('Content-Type', rows[0].mime);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.send(rows[0].data);
});

farmers.post('/farmers/:id/photo', async (req, res) => {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(req.body?.data || ''));
  if (!m) throw new HttpError(400, 'Please choose a JPG or PNG photo');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 1.5 * 1024 * 1024) throw new HttpError(400, 'Photo is too large');
  await q('REPLACE INTO farmer_photos(farmer_id, mime, data) VALUES ($1,$2,$3)', [req.params.id, m[1], buf]);
  res.json({ ok: true });
});

farmers.delete('/farmers/:id/photo', async (req, res) => {
  await q('DELETE FROM farmer_photos WHERE farmer_id=$1', [req.params.id]);
  res.json({ ok: true });
});

farmers.get('/farmers/:id/statement', async (req, res) => {
  need(req.query, ['from', 'to']);
  res.json(await statement(req.params.id, req.query.from, req.query.to));
});

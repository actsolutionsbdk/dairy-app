import { Router } from 'express';
import { q, tx } from '../db.js';
import { HttpError, ownerOnly } from '../auth.js';
import { pick, insert, update, remove, need, simpleCrud } from '../crud.js';
import { computeRate, amountFor } from '../rates.js';

export const milk = Router();

// ---------- Rate charts ----------
const CHART_FIELDS = ['name', 'milk_type', 'effective_from', 'method', 'fat_rate', 'snf_rate', 'base_rate', 'min_fat', 'min_snf'];

milk.get('/rate-charts', async (req, res) => {
  const { rows } = await q(
    'SELECT c.*, (SELECT count(*) FROM rate_chart_entries e WHERE e.chart_id=c.id) AS entry_count FROM rate_charts c ORDER BY milk_type, effective_from DESC'
  );
  res.json(rows);
});

milk.get('/rate-charts/:id', async (req, res) => {
  const c = await q('SELECT * FROM rate_charts WHERE id=$1', [req.params.id]);
  if (!c.rows[0]) throw new HttpError(404, 'Not found');
  const e = await q('SELECT fat, snf, rate FROM rate_chart_entries WHERE chart_id=$1 ORDER BY fat, snf', [req.params.id]);
  res.json({ ...c.rows[0], entries: e.rows });
});

async function saveEntries(db, chartId, entries) {
  if (!Array.isArray(entries)) return;
  await db.query('DELETE FROM rate_chart_entries WHERE chart_id=$1', [chartId]);
  for (const e of entries) {
    if (e.fat === '' || e.snf === '' || e.rate === '' || e.rate == null) continue;
    await db.query('INSERT INTO rate_chart_entries(chart_id, fat, snf, rate) VALUES ($1,$2,$3,$4) ON DUPLICATE KEY UPDATE rate=VALUES(rate)', [
      chartId, e.fat, e.snf, e.rate,
    ]);
  }
}

milk.post('/rate-charts', ownerOnly, async (req, res) => {
  need(req.body, ['name', 'milk_type', 'effective_from', 'method']);
  const chart = await tx(async (db) => {
    const c = await insert('rate_charts', pick(req.body, CHART_FIELDS), db);
    await saveEntries(db, c.id, req.body.entries);
    return c;
  });
  res.status(201).json(chart);
});

milk.put('/rate-charts/:id', ownerOnly, async (req, res) => {
  const chart = await tx(async (db) => {
    const c = await update('rate_charts', req.params.id, pick(req.body, CHART_FIELDS), db);
    await saveEntries(db, c.id, req.body.entries);
    return c;
  });
  res.json(chart);
});

milk.delete('/rate-charts/:id', ownerOnly, async (req, res) => res.json(await remove('rate_charts', req.params.id)));

milk.get('/rate', async (req, res) => {
  need(req.query, ['milk_type', 'fat', 'snf']);
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const { rate, chart } = await computeRate(req.query.milk_type, date, +req.query.fat, +req.query.snf);
  res.json({ rate, chart: chart && { id: chart.id, name: chart.name } });
});

// ---------- Milk cans ----------
function canData(b) {
  const name = String(b.name ?? '').trim();
  if (!name) throw new HttpError(400, 'Give the can a name or number');
  const capacity = +b.capacity;
  if (!(capacity > 0) || capacity > 10000) throw new HttpError(400, 'Can size (litres) must be more than 0');
  return { name, capacity, active: b.active === undefined || b.active ? 1 : 0, note: b.note || null };
}
const canDup = (e) => { if (e.code === '23505') throw new HttpError(409, 'A can with this name already exists'); throw e; };

milk.get('/cans', async (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const params = [date];
  let sf = '';
  if (req.query.shift) { params.push(req.query.shift); sf = ' AND shift=$2'; }
  const { rows } = await q(`SELECT k.*, COALESCE(c.filled,0) AS filled, COALESCE(c.entries,0) AS entries FROM cans k
    LEFT JOIN (SELECT can_id, sum(qty) AS filled, count(*) AS entries FROM collections WHERE date=$1${sf} AND can_id IS NOT NULL GROUP BY can_id) c ON c.can_id=k.id
    ORDER BY k.active DESC, k.name`, params);
  res.json(rows.map((r) => ({ ...r, filled: Number(r.filled), entries: Number(r.entries) })));
});

milk.post('/cans', ownerOnly, async (req, res) => {
  res.status(201).json(await insert('cans', canData(req.body || {})).catch(canDup));
});

milk.put('/cans/:id', ownerOnly, async (req, res) => {
  const old = (await q('SELECT * FROM cans WHERE id=$1', [req.params.id])).rows[0];
  if (!old) throw new HttpError(404, 'Not found');
  res.json(await update('cans', req.params.id, canData({ ...old, ...req.body })).catch(canDup));
});

milk.delete('/cans/:id', ownerOnly, async (req, res) => {
  await q('UPDATE collections SET can_id=NULL WHERE can_id=$1', [req.params.id]);
  res.json(await remove('cans', req.params.id));
});

// ---------- Collections ----------
async function buildCollection(body, user, db) {
  need(body, ['farmer_id', 'date', 'shift', 'milk_type', 'qty', 'fat', 'snf']);
  const qty = +body.qty, fat = +body.fat, snf = +body.snf;
  if (!(qty > 0)) throw new HttpError(400, 'Quantity must be more than 0');
  if (fat < 0 || fat > 15 || snf < 0 || snf > 15) throw new HttpError(400, 'Fat/SNF look wrong');
  let rate = body.rate != null && body.rate !== '' && user.role === 'owner' ? +body.rate : null;
  if (rate == null) {
    const r = await computeRate(body.milk_type, body.date, fat, snf, db);
    if (r.rate == null) throw new HttpError(400, `No rate chart for ${body.milk_type} milk. Add one under Rate chart.`);
    rate = r.rate;
  }
  return {
    farmer_id: body.farmer_id, date: body.date, shift: body.shift, milk_type: body.milk_type,
    qty, fat, snf, clr: body.clr ?? null, rate, amount: amountFor(qty, rate),
    source: body.source || 'manual', entered_by: user.id,
    can_id: body.can_id === undefined || body.can_id === '' || body.can_id === null ? null : +body.can_id,
  };
}

milk.get('/collections', async (req, res) => {
  const where = [], params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', '$' + params.length)); };
  if (req.query.date) add('c.date = ?', req.query.date);
  if (req.query.from) add('c.date >= ?', req.query.from);
  if (req.query.to) add('c.date <= ?', req.query.to);
  if (req.query.shift) add('c.shift = ?', req.query.shift);
  if (req.query.farmer_id) add('c.farmer_id = ?', req.query.farmer_id);
  const { rows } = await q(
    `SELECT c.*, f.code AS farmer_code, f.name AS farmer_name, f.name_or, k.name AS can_name FROM collections c JOIN farmers f ON f.id=c.farmer_id LEFT JOIN cans k ON k.id=c.can_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.date DESC, c.shift, c.created_at DESC LIMIT 5000`,
    params
  );
  res.json(rows);
});

milk.post('/collections', async (req, res) => {
  const data = await buildCollection(req.body, req.user, { query: q });
  try {
    res.status(201).json(await insert('collections', data));
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, 'Milk for this farmer, shift and milk type is already entered. Edit that entry instead.');
    throw e;
  }
});

milk.put('/collections/:id', async (req, res) => {
  const old = await q('SELECT * FROM collections WHERE id=$1', [req.params.id]);
  if (!old.rows[0]) throw new HttpError(404, 'Not found');
  if (req.user.role !== 'owner' && old.rows[0].date !== new Date().toISOString().slice(0, 10))
    throw new HttpError(403, "Staff can only edit today's entries");
  const data = await buildCollection({ ...old.rows[0], rate: null, ...req.body }, req.user, { query: q });
  delete data.entered_by;
  res.json(await update('collections', req.params.id, data));
});

milk.delete('/collections/:id', ownerOnly, async (req, res) => res.json(await remove('collections', req.params.id)));

// ---------- Sales of milk (to dairy plant / local) ----------
milk.use('/sales', (req, res, next) => {
  if (req.body && req.body.qty && req.body.rate && (req.body.amount == null || req.body.amount === ''))
    req.body.amount = amountFor(+req.body.qty, +req.body.rate);
  next();
});
simpleCrud(milk, '/sales', 'sales', ['date', 'shift', 'buyer', 'milk_type', 'qty', 'fat', 'snf', 'rate', 'amount', 'received', 'note'], {
  required: ['date', 'buyer', 'qty', 'rate'],
  order: 'date DESC, id DESC',
  ownerWrite: ownerOnly,
  filters: { from: 'date >= ?', to: 'date <= ?' },
});

// ---------- Expenses ----------
simpleCrud(milk, '/expenses', 'expenses', ['date', 'category', 'amount', 'note'], {
  required: ['date', 'category', 'amount'],
  order: 'date DESC, id DESC',
  ownerWrite: ownerOnly,
  filters: { from: 'date >= ?', to: 'date <= ?' },
});

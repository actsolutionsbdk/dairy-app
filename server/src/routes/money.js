import { Router } from 'express';
import { q, tx } from '../db.js';
import { HttpError, ownerOnly } from '../auth.js';
import { pick, insert, remove, need, simpleCrud } from '../crud.js';
import { makeBill } from '../ledger.js';
import { amountFor } from '../rates.js';

export const money = Router();

// ---------- Cattle feed ----------
simpleCrud(money, '/feed/items', 'feed_items', ['name', 'unit', 'sale_price', 'active'], {
  required: ['name'], order: 'name', ownerWrite: ownerOnly,
});

money.get('/feed/stock', async (req, res) => {
  const { rows } = await q(`
    SELECT i.*,
      COALESCE((SELECT sum(qty) FROM feed_purchases p WHERE p.item_id=i.id),0) AS purchased,
      COALESCE((SELECT sum(qty) FROM feed_issues s WHERE s.item_id=i.id),0) AS issued
    FROM feed_items i ORDER BY i.name`);
  res.json(rows.map((r) => ({ ...r, stock: Math.round((r.purchased - r.issued) * 100) / 100 })));
});

money.get('/feed/purchases', async (req, res) => {
  const { rows } = await q('SELECT p.*, i.name AS item_name, i.unit FROM feed_purchases p JOIN feed_items i ON i.id=p.item_id ORDER BY p.date DESC, p.id DESC LIMIT 1000');
  res.json(rows);
});
money.post('/feed/purchases', ownerOnly, async (req, res) => {
  need(req.body, ['item_id', 'date', 'qty']);
  res.status(201).json(await insert('feed_purchases', pick(req.body, ['item_id', 'date', 'qty', 'cost', 'supplier', 'note'])));
});
money.delete('/feed/purchases/:id', ownerOnly, async (req, res) => res.json(await remove('feed_purchases', req.params.id)));

money.get('/feed/issues', async (req, res) => {
  const where = [], params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', '$' + params.length)); };
  if (req.query.farmer_id) add('s.farmer_id = ?', req.query.farmer_id);
  if (req.query.from) add('s.date >= ?', req.query.from);
  if (req.query.to) add('s.date <= ?', req.query.to);
  const { rows } = await q(
    `SELECT s.*, i.name AS item_name, i.unit, f.code AS farmer_code, f.name AS farmer_name, f.name_or
     FROM feed_issues s JOIN feed_items i ON i.id=s.item_id JOIN farmers f ON f.id=s.farmer_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY s.date DESC, s.id DESC LIMIT 2000`, params);
  res.json(rows);
});

money.post('/feed/issues', async (req, res) => {
  need(req.body, ['farmer_id', 'item_id', 'date', 'qty']);
  const item = (await q('SELECT * FROM feed_items WHERE id=$1', [req.body.item_id])).rows[0];
  if (!item) throw new HttpError(400, 'Unknown feed item');
  const rate = req.body.rate != null && req.body.rate !== '' ? +req.body.rate : item.sale_price;
  const qty = +req.body.qty;
  res.status(201).json(await insert('feed_issues', {
    farmer_id: req.body.farmer_id, item_id: item.id, date: req.body.date, qty, rate,
    amount: amountFor(qty, rate), note: req.body.note || null, entered_by: req.user.id,
  }));
});
money.delete('/feed/issues/:id', ownerOnly, async (req, res) => res.json(await remove('feed_issues', req.params.id)));

// ---------- Advances & payments ----------
const join = (t) => `SELECT x.*, f.code AS farmer_code, f.name AS farmer_name, f.name_or FROM ${t} x JOIN farmers f ON f.id=x.farmer_id`;
for (const [path, table, fields] of [
  ['/advances', 'advances', ['farmer_id', 'date', 'amount', 'note']],
  ['/payments', 'payments', ['farmer_id', 'date', 'amount', 'mode', 'reference', 'bill_id']],
]) {
  money.get(path, async (req, res) => {
    const where = [], params = [];
    const add = (sql, v) => { params.push(v); where.push(sql.replace('?', '$' + params.length)); };
    if (req.query.farmer_id) add('x.farmer_id = ?', req.query.farmer_id);
    if (req.query.from) add('x.date >= ?', req.query.from);
    if (req.query.to) add('x.date <= ?', req.query.to);
    const { rows } = await q(`${join(table)} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY x.date DESC, x.id DESC LIMIT 2000`, params);
    res.json(rows);
  });
  money.post(path, ownerOnly, async (req, res) => {
    need(req.body, ['farmer_id', 'date', 'amount']);
    res.status(201).json(await insert(table, pick(req.body, fields)));
  });
  money.delete(`${path}/:id`, ownerOnly, async (req, res) => res.json(await remove(table, req.params.id)));
}

// ---------- Bills (payment cycle) ----------
money.post('/bills/generate', ownerOnly, async (req, res) => {
  need(req.body, ['from', 'to']);
  const { from, to } = req.body;
  if (from > to) throw new HttpError(400, 'From date is after To date');
  const bills = await tx(async (db) => {
    const { rows } = await db.query(
      `SELECT id FROM farmers f WHERE active OR EXISTS (SELECT 1 FROM collections c WHERE c.farmer_id=f.id AND c.date BETWEEN $1 AND $2) ORDER BY code`,
      [from, to]);
    const out = [];
    for (const f of rows) out.push(await makeBill(db, f.id, from, to));
    return out;
  });
  res.json({ count: bills.length });
});

money.get('/bills', async (req, res) => {
  const params = [], where = [];
  if (req.query.from) { params.push(req.query.from); where.push(`b.period_from = $${params.length}`); }
  if (req.query.to) { params.push(req.query.to); where.push(`b.period_to = $${params.length}`); }
  if (req.query.farmer_id) { params.push(req.query.farmer_id); where.push(`b.farmer_id = $${params.length}`); }
  const { rows } = await q(
    `SELECT b.*, f.code AS farmer_code, f.name AS farmer_name, f.name_or, f.village, f.phone, f.bank_account, f.ifsc, f.upi,
       COALESCE((SELECT sum(amount) FROM payments p WHERE p.bill_id=b.id),0) AS paid_against
     FROM bills b JOIN farmers f ON f.id=b.farmer_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY b.period_to DESC, f.code LIMIT 3000`, params);
  res.json(rows);
});

money.get('/bill-periods', async (req, res) => {
  const { rows } = await q('SELECT period_from, period_to, count(*) AS farmers, sum(closing_balance) AS total FROM bills GROUP BY 1,2 ORDER BY 2 DESC LIMIT 100');
  res.json(rows);
});

// Pay every bill in a period that has a positive balance, in one go.
money.post('/bills/pay-all', ownerOnly, async (req, res) => {
  need(req.body, ['from', 'to', 'date']);
  const n = await tx(async (db) => {
    const { rows } = await db.query(
      `SELECT b.* FROM bills b WHERE period_from=$1 AND period_to=$2 AND closing_balance > 0
       AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.bill_id=b.id)`, [req.body.from, req.body.to]);
    for (const b of rows)
      await db.query('INSERT INTO payments(farmer_id, date, amount, mode, reference, bill_id) VALUES ($1,$2,$3,$4,$5,$6)',
        [b.farmer_id, req.body.date, b.closing_balance, req.body.mode || 'bank', req.body.reference || null, b.id]);
    return rows.length;
  });
  res.json({ paid: n });
});

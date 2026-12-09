import { Router } from 'express';
import { q } from '../db.js';
import { HttpError } from '../auth.js';
import { pick, insert, update, remove, need } from '../crud.js';

const FIELDS = ['tag', 'name', 'species', 'breed', 'sex', 'dob', 'status', 'mother_id', 'purchase_date', 'purchase_price', 'notes'];
const EVENT_FIELDS = ['date', 'kind', 'qty', 'details', 'cost', 'next_due'];
export const cattle = Router();

cattle.get('/cattle', async (req, res) => {
  const { rows } = await q(`
    SELECT c.*,
      (SELECT avg(qty) FROM cattle_events e WHERE e.cattle_id=c.id AND kind='yield' AND date > CURDATE() - INTERVAL 7 DAY) AS avg_yield_7d,
      (SELECT max(date) FROM cattle_events e WHERE e.cattle_id=c.id AND kind='insemination') AS last_insemination,
      (SELECT max(date) FROM cattle_events e WHERE e.cattle_id=c.id AND kind='calving') AS last_calving
    FROM cattle c ORDER BY (status IN ('sold','dead')), tag`);
  res.json(rows);
});

cattle.get('/cattle/reminders', async (req, res) => {
  const days = +req.query.days || 14;
  const { rows } = await q(
    `SELECT e.*, c.tag, c.name AS cattle_name FROM cattle_events e JOIN cattle c ON c.id=e.cattle_id
     WHERE e.next_due IS NOT NULL AND e.next_due <= CURDATE() + INTERVAL $1 DAY AND c.status NOT IN ('sold','dead')
       AND NOT EXISTS (SELECT 1 FROM cattle_events l WHERE l.cattle_id=e.cattle_id AND l.kind=e.kind AND l.date >= e.next_due - INTERVAL 3 DAY AND l.id <> e.id AND l.date > e.date)
     ORDER BY e.next_due`, [days]);
  res.json(rows);
});

cattle.get('/cattle/:id', async (req, res) => {
  const c = await q('SELECT * FROM cattle WHERE id=$1', [req.params.id]);
  if (!c.rows[0]) throw new HttpError(404, 'Not found');
  const e = await q('SELECT * FROM cattle_events WHERE cattle_id=$1 ORDER BY date DESC, id DESC', [req.params.id]);
  res.json({ ...c.rows[0], events: e.rows });
});

cattle.post('/cattle', async (req, res) => {
  need(req.body, ['tag', 'species']);
  try {
    res.status(201).json(await insert('cattle', pick(req.body, FIELDS)));
  } catch (e) {
    if (e.code === '23505') throw new HttpError(400, 'This tag number is already used');
    throw e;
  }
});
cattle.put('/cattle/:id', async (req, res) => res.json(await update('cattle', req.params.id, pick(req.body, FIELDS))));
cattle.delete('/cattle/:id', async (req, res) => res.json(await remove('cattle', req.params.id)));

// Suggested next-due dates (days) when not given.
const NEXT = { insemination: 21, pregnancy_check: null, deworming: 90, vaccination: 180 };

cattle.post('/cattle/:id/events', async (req, res) => {
  need(req.body, ['date', 'kind']);
  const data = { ...pick(req.body, EVENT_FIELDS), cattle_id: +req.params.id };
  if (!data.next_due && NEXT[data.kind]) {
    const d = new Date(data.date + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + NEXT[data.kind]);
    data.next_due = d.toISOString().slice(0, 10);
  }
  const ev = await insert('cattle_events', data);
  // Keep the animal's status in step with key events.
  const status = { calving: 'milking', dry_off: 'dry' }[data.kind];
  if (status) await q('UPDATE cattle SET status=$1 WHERE id=$2', [status, req.params.id]);
  if (data.kind === 'pregnancy_check' && /positive|yes|confirmed/i.test(data.details || ''))
    await q("UPDATE cattle SET status='pregnant' WHERE id=$1", [req.params.id]);
  res.status(201).json(ev);
});
cattle.delete('/cattle-events/:id', async (req, res) => res.json(await remove('cattle_events', req.params.id)));

// Daily yield for many animals at once.
cattle.post('/cattle-yields', async (req, res) => {
  need(req.body, ['date', 'yields']);
  let n = 0;
  for (const y of req.body.yields) {
    if (!(+y.qty > 0)) continue;
    await q("DELETE FROM cattle_events WHERE cattle_id=$1 AND date=$2 AND kind='yield' AND COALESCE(details,'')=$3", [y.cattle_id, req.body.date, y.shift || '']);
    await q("INSERT INTO cattle_events(cattle_id, date, kind, qty, details) VALUES ($1,$2,'yield',$3,$4)", [y.cattle_id, req.body.date, +y.qty, y.shift || '']);
    n++;
  }
  res.json({ saved: n });
});

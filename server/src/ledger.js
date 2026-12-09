// Farmer account: positive balance = centre owes the farmer.
import { q } from './db.js';

const round2 = (n) => Math.round(n * 100) / 100;

const SUMS = `
  SELECT
    COALESCE((SELECT sum(amount) FROM collections WHERE farmer_id=$1 AND date BETWEEN $2 AND $3),0) AS milk_amount,
    COALESCE((SELECT sum(qty) FROM collections WHERE farmer_id=$1 AND date BETWEEN $2 AND $3),0) AS milk_qty,
    COALESCE((SELECT sum(amount) FROM feed_issues WHERE farmer_id=$1 AND date BETWEEN $2 AND $3),0) AS feed_amount,
    COALESCE((SELECT sum(amount) FROM advances WHERE farmer_id=$1 AND date BETWEEN $2 AND $3),0) AS advance_amount,
    COALESCE((SELECT sum(amount) FROM payments WHERE farmer_id=$1 AND date BETWEEN $2 AND $3),0) AS paid
`;

export async function totals(farmerId, from, to, db = { query: q }) {
  const { rows } = await db.query(SUMS, [farmerId, from, to]);
  return rows[0];
}

export async function balanceAsOf(farmerId, date, db = { query: q }) {
  const f = await db.query('SELECT opening_balance FROM farmers WHERE id=$1', [farmerId]);
  if (!f.rows[0]) return 0;
  const t = await totals(farmerId, '1900-01-01', date, db);
  return round2(f.rows[0].opening_balance + t.milk_amount - t.feed_amount - t.advance_amount - t.paid);
}

const dayBefore = (d) => {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() - 1);
  return x.toISOString().slice(0, 10);
};

export async function statement(farmerId, from, to) {
  const opening = await balanceAsOf(farmerId, dayBefore(from));
  const { rows } = await q(
    `SELECT * FROM (
       SELECT date, created_at, 'milk' AS kind,
              (CASE shift WHEN 'M' THEN 'Morning' ELSE 'Evening' END) || ' ' || milk_type || ' ' || qty || ' L, fat ' || fat || ', SNF ' || snf || ' @ ' || rate AS details,
              qty, amount AS credit, 0::numeric AS debit FROM collections WHERE farmer_id=$1 AND date BETWEEN $2 AND $3
       UNION ALL
       SELECT fi.date, fi.created_at, 'feed', i.name || ' ' || fi.qty || ' ' || i.unit || ' @ ' || fi.rate, fi.qty, 0, fi.amount
         FROM feed_issues fi JOIN feed_items i ON i.id=fi.item_id WHERE fi.farmer_id=$1 AND fi.date BETWEEN $2 AND $3
       UNION ALL
       SELECT date, created_at, 'advance', COALESCE(note,'Advance'), NULL, 0, amount FROM advances WHERE farmer_id=$1 AND date BETWEEN $2 AND $3
       UNION ALL
       SELECT date, created_at, 'payment', mode || COALESCE(' ' || reference,''), NULL, 0, amount FROM payments WHERE farmer_id=$1 AND date BETWEEN $2 AND $3
     ) t ORDER BY date, created_at`,
    [farmerId, from, to]
  );
  let bal = opening;
  const lines = rows.map((r) => {
    bal = round2(bal + r.credit - r.debit);
    return { ...r, balance: bal };
  });
  return { opening, closing: bal, lines };
}

export async function makeBill(db, farmerId, from, to) {
  const opening = await balanceAsOf(farmerId, dayBefore(from), db);
  const t = await totals(farmerId, from, to, db);
  const closing = round2(opening + t.milk_amount - t.feed_amount - t.advance_amount - t.paid);
  const { rows } = await db.query(
    `INSERT INTO bills(farmer_id, period_from, period_to, milk_qty, milk_amount, feed_amount, advance_amount, paid_in_period, opening_balance, closing_balance)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (farmer_id, period_from, period_to) DO UPDATE SET
       milk_qty=EXCLUDED.milk_qty, milk_amount=EXCLUDED.milk_amount, feed_amount=EXCLUDED.feed_amount,
       advance_amount=EXCLUDED.advance_amount, paid_in_period=EXCLUDED.paid_in_period,
       opening_balance=EXCLUDED.opening_balance, closing_balance=EXCLUDED.closing_balance, created_at=now()
     RETURNING *`,
    [farmerId, from, to, t.milk_qty, t.milk_amount, t.feed_amount, t.advance_amount, t.paid, opening, closing]
  );
  return rows[0];
}

import { Router } from 'express';
import { q } from '../db.js';
import { ownerOnly } from '../auth.js';
import { need } from '../crud.js';

export const reports = Router();
const today = () => new Date().toISOString().slice(0, 10);

function sendCsv(res, name, rows) {
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
  res.send('﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n'));
}

reports.get('/reports/dashboard', async (req, res) => {
  const d = req.query.date || today();
  const [shifts, month, feed, due, farmers] = await Promise.all([
    q(`SELECT shift, milk_type, count(*) AS entries, sum(qty) AS qty, sum(amount) AS amount,
         round(sum(qty*fat)/NULLIF(sum(qty),0),2) AS avg_fat, round(sum(qty*snf)/NULLIF(sum(qty),0),2) AS avg_snf
       FROM collections WHERE date=$1 GROUP BY 1,2 ORDER BY 1 DESC,2`, [d]),
    q(`SELECT date, sum(qty) AS qty, sum(amount) AS amount FROM collections
       WHERE date > CAST($1 AS DATE) - INTERVAL 30 DAY AND date <= $1 GROUP BY 1 ORDER BY 1`, [d]),
    q(`SELECT i.name, i.unit, COALESCE((SELECT sum(qty) FROM feed_purchases p WHERE p.item_id=i.id),0)
         - COALESCE((SELECT sum(qty) FROM feed_issues s WHERE s.item_id=i.id),0) AS stock FROM feed_items i WHERE active ORDER BY 1`),
    q(`SELECT count(*) AS n FROM cattle_events e JOIN cattle c ON c.id=e.cattle_id
       WHERE next_due <= CURDATE() + INTERVAL 7 DAY AND next_due >= CURDATE() - INTERVAL 30 DAY AND c.status NOT IN ('sold','dead')`),
    q(`SELECT count(*) AS active,
         (SELECT count(DISTINCT farmer_id) FROM collections WHERE date=$1) AS supplied_today FROM farmers WHERE active`, [d]),
  ]);
  res.json({ date: d, shifts: shifts.rows, last30: month.rows, feed: feed.rows, reminders_due: due.rows[0].n, farmers: farmers.rows[0] });
});

// Daily shift sheet: every entry for a date (and optional shift).
reports.get('/reports/daily', async (req, res) => {
  const d = req.query.date || today();
  const params = [d];
  let extra = '';
  if (req.query.shift) { params.push(req.query.shift); extra = ' AND c.shift=$2'; }
  const { rows } = await q(
    `SELECT f.code, f.name, c.shift, c.milk_type, c.qty, c.fat, c.snf, c.rate, c.amount
     FROM collections c JOIN farmers f ON f.id=c.farmer_id WHERE c.date=$1 ${extra} ORDER BY c.shift DESC, f.code`, params);
  if (req.query.format === 'csv') return sendCsv(res, `milk-${d}`, rows);
  res.json(rows);
});

// Per-farmer totals for a period.
reports.get('/reports/farmers', async (req, res) => {
  need(req.query, ['from', 'to']);
  const { rows } = await q(
    `SELECT f.code, f.name, f.village,
       COALESCE(c.days,0) AS days, COALESCE(c.qty,0) AS qty, c.avg_fat, c.avg_snf, COALESCE(c.amount,0) AS milk_amount,
       COALESCE(fi.amount,0) AS feed_amount, COALESCE(a.amount,0) AS advance_amount, COALESCE(p.amount,0) AS paid
     FROM farmers f
     LEFT JOIN (SELECT farmer_id, count(DISTINCT date) AS days, sum(qty) AS qty, sum(amount) AS amount,
                  round(sum(qty*fat)/NULLIF(sum(qty),0),2) AS avg_fat, round(sum(qty*snf)/NULLIF(sum(qty),0),2) AS avg_snf
                FROM collections WHERE date BETWEEN $1 AND $2 GROUP BY 1) c ON c.farmer_id=f.id
     LEFT JOIN (SELECT farmer_id, sum(amount) AS amount FROM feed_issues WHERE date BETWEEN $1 AND $2 GROUP BY 1) fi ON fi.farmer_id=f.id
     LEFT JOIN (SELECT farmer_id, sum(amount) AS amount FROM advances WHERE date BETWEEN $1 AND $2 GROUP BY 1) a ON a.farmer_id=f.id
     LEFT JOIN (SELECT farmer_id, sum(amount) AS amount FROM payments WHERE date BETWEEN $1 AND $2 GROUP BY 1) p ON p.farmer_id=f.id
     WHERE f.active OR c.qty IS NOT NULL ORDER BY f.code`, [req.query.from, req.query.to]);
  if (req.query.format === 'csv') return sendCsv(res, `farmers-${req.query.from}-to-${req.query.to}`, rows);
  res.json(rows);
});

// Profit & loss style summary for the owner.
reports.get('/reports/summary', ownerOnly, async (req, res) => {
  need(req.query, ['from', 'to']);
  const p = [req.query.from, req.query.to];
  const one = async (sql) => (await q(sql, p)).rows[0];
  const [collected, sold, feedSold, feedBought, expenses, cattleCost, byDay, expByCat] = await Promise.all([
    one('SELECT COALESCE(sum(qty),0) AS qty, COALESCE(sum(amount),0) AS amount FROM collections WHERE date BETWEEN $1 AND $2'),
    one('SELECT COALESCE(sum(qty),0) AS qty, COALESCE(sum(amount),0) AS amount, COALESCE(sum(received),0) AS received FROM sales WHERE date BETWEEN $1 AND $2'),
    one('SELECT COALESCE(sum(amount),0) AS amount FROM feed_issues WHERE date BETWEEN $1 AND $2'),
    one('SELECT COALESCE(sum(cost),0) AS amount FROM feed_purchases WHERE date BETWEEN $1 AND $2'),
    one('SELECT COALESCE(sum(amount),0) AS amount FROM expenses WHERE date BETWEEN $1 AND $2'),
    one('SELECT COALESCE(sum(cost),0) AS amount FROM cattle_events WHERE date BETWEEN $1 AND $2'),
    q(`WITH RECURSIVE days(date) AS (SELECT CAST($1 AS DATE) UNION ALL SELECT date + INTERVAL 1 DAY FROM days WHERE date < $2)
       SELECT DATE_FORMAT(d.date, '%Y-%m-%d') AS date, COALESCE(c.qty,0) AS collected_qty, COALESCE(s.qty,0) AS sold_qty FROM days d
         LEFT JOIN (SELECT date, sum(qty) qty FROM collections GROUP BY 1) c ON c.date=d.date
         LEFT JOIN (SELECT date, sum(qty) qty FROM sales GROUP BY 1) s ON s.date=d.date ORDER BY 1`, p),
    q('SELECT category, sum(amount) AS amount FROM expenses WHERE date BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC', p),
  ]);
  const income = sold.amount + feedSold.amount;
  const cost = collected.amount + feedBought.amount + expenses.amount + cattleCost.amount;
  res.json({
    collected, sold, feed_sales: feedSold.amount, feed_purchases: feedBought.amount,
    expenses: expenses.amount, cattle_costs: cattleCost.amount, expenses_by_category: expByCat.rows,
    milk_gap_qty: Math.round((collected.qty - sold.qty) * 100) / 100,
    profit: Math.round((income - cost) * 100) / 100, by_day: byDay.rows,
  });
});

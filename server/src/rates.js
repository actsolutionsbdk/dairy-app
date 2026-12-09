// Milk rate calculation from fat/SNF using the chart in effect on a date.
import { q } from './db.js';

const round2 = (n) => Math.round(n * 100) / 100;

export async function activeChart(milkType, date, db = { query: q }) {
  const { rows } = await db.query(
    `SELECT * FROM rate_charts WHERE milk_type=$1 AND effective_from <= $2
     ORDER BY effective_from DESC, id DESC LIMIT 1`,
    [milkType, date]
  );
  return rows[0] || null;
}

// Pure function so it is easy to test.
// matrix entries: pick the entry with the highest fat <= given fat, then highest snf <= given snf.
export function rateFromChart(chart, entries, fat, snf) {
  if (!chart) return null;
  if (chart.min_fat != null && fat < chart.min_fat) return 0;
  if (chart.min_snf != null && snf < chart.min_snf) return 0;
  if (chart.method === 'formula') {
    return round2((chart.base_rate || 0) + fat * (chart.fat_rate || 0) + snf * (chart.snf_rate || 0));
  }
  let best = null;
  for (const e of entries) {
    if (e.fat <= fat + 1e-9 && e.snf <= snf + 1e-9) {
      if (!best || e.fat > best.fat || (e.fat === best.fat && e.snf > best.snf)) best = e;
    }
  }
  return best ? best.rate : 0;
}

export async function computeRate(milkType, date, fat, snf, db = { query: q }) {
  const chart = await activeChart(milkType, date, db);
  if (!chart) return { rate: null, chart: null };
  let entries = [];
  if (chart.method === 'matrix') {
    const r = await db.query('SELECT fat, snf, rate FROM rate_chart_entries WHERE chart_id=$1', [chart.id]);
    entries = r.rows;
  }
  return { rate: rateFromChart(chart, entries, fat, snf), chart };
}

export const amountFor = (qty, rate) => round2(qty * rate);

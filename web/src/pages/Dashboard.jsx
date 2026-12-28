import { Link, useNavigate } from 'react-router-dom';
import { useT } from '../i18n.jsx';
import { Card, Table, useLoad } from '../ui.jsx';
import { rs, num, fmtDate } from '../util.js';
import { KIND_NAME } from './Cattle.jsx';

// Tap a day's bar to open that day's milk entries (Reports > Daily sheet).
function Bars({ data }) {
  const { t } = useT();
  const nav = useNavigate();
  if (!data?.length) return null;
  const max = Math.max(...data.map((d) => d.qty), 1);
  return (
    <div className="bars" role="img" aria-label={t('Milk collected')}>
      {data.map((d) => (
        <button key={d.date} type="button" className="bar" title={`${fmtDate(d.date)}: ${num(d.qty)} L`}
          aria-label={`${fmtDate(d.date)}: ${num(d.qty)} L`} onClick={() => nav(`/reports?kind=daily&date=${d.date}`)}>
          <div style={{ height: `${(d.qty / max) * 100}%` }} />
          <span>{d.date.slice(8)}</span>
        </button>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { t } = useT();
  const [d] = useLoad('/reports/dashboard');
  const [rem] = useLoad('/cattle/reminders?days=7');
  if (!d) return <p className="muted">…</p>;
  const total = d.shifts.reduce((a, s) => ({ qty: a.qty + s.qty, amount: a.amount + s.amount }), { qty: 0, amount: 0 });
  const shift = (k) => d.shifts.filter((s) => s.shift === k).reduce((a, s) => a + s.qty, 0);

  return (
    <>
      <div className="tiles">
        <div className="tile"><span>{t('Morning')}</span><b>{num(shift('M'))} L</b></div>
        <div className="tile"><span>{t('Evening')}</span><b>{num(shift('E'))} L</b></div>
        <div className="tile"><span>{t('Today')} {t('Amount')}</span><b>{rs(total.amount)}</b></div>
        <div className="tile"><span>{t('Farmers supplied')}</span><b>{d.farmers.supplied_today} / {d.farmers.active}</b></div>
      </div>
      <Card title={t('Today')} actions={<Link className="btn primary" to="/collection">🥛 {t('Milk entry')}</Link>}>
        <Table rows={d.shifts} cols={[
          { key: 'shift', label: t('Shift'), render: (r) => t(r.shift === 'M' ? 'Morning' : 'Evening') },
          { key: 'milk_type', label: t('Milk type'), render: (r) => t(r.milk_type === 'cow' ? 'Cow' : 'Buffalo') },
          { key: 'entries', label: t('Entries'), num: true },
          { key: 'qty', label: t('Litres'), num: true, render: (r) => num(r.qty) },
          { key: 'avg_fat', label: t('Avg fat'), num: true },
          { key: 'avg_snf', label: t('Avg SNF'), num: true },
          { key: 'amount', label: t('Amount'), num: true, render: (r) => rs(r.amount) },
        ]} />
      </Card>
      <Card title={`${t('Milk collected')} · ${t('Last 30 days')}`}><Bars data={d.last30} /></Card>
      <div className="grid2">
        <Card title={t('Feed stock')} actions={<Link to="/feed">{t('More')} →</Link>}>
          <Table rows={d.feed} cols={[
            { key: 'name', label: t('Name') },
            { key: 'stock', label: t('Stock'), num: true, render: (r) => <span className={r.stock <= 5 ? 'danger' : ''}>{num(r.stock)} {r.unit}</span> },
          ]} />
        </Card>
        <Card title={t('Cattle reminders')} actions={<Link to="/cattle">{t('More')} →</Link>}>
          <Table rows={rem} cols={[
            { key: 'tag', label: t('Tag'), render: (r) => <Link to={`/cattle/${r.cattle_id}`}>{r.tag} {r.cattle_name || ''}</Link> },
            { key: 'kind', label: t('Details'), render: (r) => t(KIND_NAME[r.kind]) },
            { key: 'next_due', label: t('Next due'), render: (r) => fmtDate(r.next_due) },
          ]} />
        </Card>
      </div>
    </>
  );
}

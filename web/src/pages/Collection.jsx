import { useEffect, useMemo, useRef, useState } from 'react';
import { get, post, put, del } from '../api.js';
import { useT, nameMatches } from '../i18n.jsx';
import { Card, Field, DigitInput, Select, Msg, Table, useAction, useLoad, sum, MilkCan, canLabel } from '../ui.jsx';
import { today, currentShift, rs as rupees, num as number, addDays, weekday, shortDate } from '../util.js';
import { printSlip, slipText, whatsappLink } from '../print.js';
import { FarmerPhoto } from '../photo.jsx';

const blank = (milkType = 'cow') => ({ code: '', milk_type: milkType, qty: '', fat: '', snf: '' });

export default function Collection({ isOwner }) {
  const { t, who, digits } = useT();
  const num = (n) => digits(number(n));
  const rs = (n) => digits(rupees(n));
  const canText = (name) => digits(canLabel(name, t));
  const [date, setDate] = useState(today());
  const [shift, setShift] = useState(currentShift());
  const [form, setForm] = useState(blank());
  const [editing, setEditing] = useState(null);
  const [preview, setPreview] = useState(null);
  const [last, setLast] = useState(null);
  const [farmers] = useLoad('/farmers');
  const [settings] = useLoad('/settings');
  const [rows, reload] = useLoad(`/collections?date=${date}&shift=${shift}`);
  const [cans, reloadCans] = useLoad(`/cans?date=${date}&shift=${shift}`);
  // The can being filled stays chosen for the next entries.
  const [canId, setCanId] = useState(() => localStorage.getItem('dairy.can') || '');
  const chooseCan = (v) => { setCanId(v); localStorage.setItem('dairy.can', v); };
  // Cans in order (Can 1, Can 2, …): Can 1 is filled first, then the next one that still has space.
  const activeCans = (cans || []).filter((c) => c.active || String(c.id) === String(canId))
    .sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));
  const isFull = (c) => c.filled >= c.capacity - 0.001;
  const nextCan = (after) => activeCans.find((c) => c.active && !isFull(c) && c.id !== after?.id) || null;
  const can = activeCans.find((c) => String(c.id) === String(canId));
  const [canAlert, setCanAlert] = useState(null); // { full, next, extra }
  // When the shift starts or the chosen can is full, pick the first can that still has space.
  const shiftSeen = useRef('');
  useEffect(() => {
    if (!cans || !activeCans.length) return;
    const key = date + shift;
    if (shiftSeen.current !== key) { // a new shift: start again from the first can with space
      shiftSeen.current = key;
      const c = nextCan(null);
      if (c) { if (String(c.id) !== String(canId)) chooseCan(String(c.id)); return; }
    }
    if (!can || (isFull(can) && !canAlert)) {
      const c = nextCan(can);
      if (c && String(c.id) !== String(canId)) chooseCan(String(c.id));
    }
  }, [cans]); // eslint-disable-line react-hooks/exhaustive-deps
  const { msg, setMsg, busy, run } = useAction();
  const refs = { code: useRef(), qty: useRef(), fat: useRef(), snf: useRef() };

  const byCode = useMemo(() => Object.fromEntries((farmers || []).map((f) => [String(f.code), f])), [farmers]);
  // The farmer box takes a code, a name or a mobile number.
  const [picked, setPicked] = useState(null); // farmer chosen from the list
  const [hi, setHi] = useState(0); // highlighted suggestion
  const query = String(form.code).trim();
  const farmer = picked || byCode[query];
  const matches = useMemo(() => {
    if (!query || farmer) return [];
    const digits = query.replace(/\D/g, '');
    return (farmers || [])
      .filter((f) => String(f.code).startsWith(query) || nameMatches(f, query)
        || (digits.length >= 3 && String(f.phone || '').includes(digits)))
      .sort((a, b) => (String(b.code).startsWith(query) - String(a.code).startsWith(query)) || a.code - b.code)
      .slice(0, 8);
  }, [query, farmer, farmers]);
  const choose = (f) => {
    setPicked(f);
    setForm((x) => ({ ...x, code: String(f.code) }));
    setHi(0);
    refs.qty.current?.focus();
  };
  const onFarmerKey = (e) => {
    if (e.key === 'ArrowDown' && matches.length) { e.preventDefault(); setHi((h) => Math.min(h + 1, matches.length - 1)); }
    else if (e.key === 'ArrowUp' && matches.length) { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (farmer) refs.qty.current?.focus();
      else if (matches[hi]) choose(matches[hi]);
    } else if (e.key === 'Escape') setForm((x) => ({ ...x, code: '' }));
  };

  // Fill milk type from farmer, and default SNF from settings.
  useEffect(() => {
    if (farmer && !editing) setForm((f) => ({ ...f, milk_type: farmer.milk_type === 'buffalo' ? 'buffalo' : 'cow' }));
  }, [farmer?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live rate preview.
  useEffect(() => {
    setPreview(null);
    const snf = form.snf === '' ? settings?.default_snf ?? '' : form.snf;
    if (form.fat === '' || snf === '') return;
    const h = setTimeout(() => {
      get(`/rate?milk_type=${form.milk_type}&date=${date}&fat=${form.fat}&snf=${snf}`)
        .then((r) => setPreview(r.rate))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(h);
  }, [form.fat, form.snf, form.milk_type, date, settings?.default_snf]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const next = (k) => (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (k === 'save') save();
      else refs[k].current?.focus();
    }
  };

  const save = () =>
    run(async () => {
      if (!farmer) throw new Error(t('Farmer code') + '?');
      const body = { farmer_id: farmer.id, date, shift, milk_type: form.milk_type, qty: form.qty, fat: form.fat, snf: form.snf || settings?.default_snf, can_id: form.can_id !== undefined ? form.can_id : (can ? can.id : null) };
      const saved = editing ? await put(`/collections/${editing}`, body) : await post('/collections', body);
      const full = { ...saved, farmer_code: farmer.code, farmer_name: farmer.name, name_or: farmer.name_or, phone: farmer.phone };
      setLast(full);
      const nowFilled = can ? can.filled + +saved.qty : 0;
      const canNote = can && !editing && nowFilled >= can.capacity - 0.001 ? ` · ⚠ ${canText(can.name)} ${t('is full')}` : '';
      if (canNote) {
        // This can is now full: tell the staff to change the can, and move entries to the next can.
        const next = nextCan(can);
        setCanAlert({ full: can.name, next: next?.name || null, extra: Math.max(0, Math.round((nowFilled - can.capacity) * 100) / 100) });
        if (next) chooseCan(String(next.id));
        navigator.vibrate?.([300, 150, 300]);
        setTimeout(() => document.querySelector('.can-alert')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
      }
      setMsg({ ok: true, text: `${saved._pending ? '📱 ' + t('Saved on this device, will sync when online') + ' · ' : '✓ '}${who(farmer)}: ${num(saved.qty)} ${t('L')} × ₹${digits(saved.rate)} = ${rs(saved.amount)}${canNote}` });
      setForm(blank());
      setPicked(null);
      setEditing(null);
      reload();
      reloadCans();
      refs.code.current?.focus();
    });

  // The list is below the form: go back up to it. On computers the page scrolls inside .content.
  const showForm = () => [window, document.querySelector('.content')].forEach((x) => x?.scrollTo({ top: 0, behavior: 'smooth' }));

  const edit = (r) => {
    setEditing(r.id);
    setPicked(null);
    setForm({ code: String(r.farmer_code), milk_type: r.milk_type, qty: r.qty, fat: r.fat, snf: r.snf, can_id: r.can_id });
    refs.qty.current?.focus();
    showForm();
  };

  const remove = (r) => {
    if (confirm(`${t('Delete')} ${who(r)} ${num(r.qty)} ${t('L')}?`)) run(async () => { await del(`/collections/${r.id}`); reload(); reloadCans(); });
  };

  const missing = (farmers || []).filter((f) => !(rows || []).some((r) => r.farmer_id === f.id));
  const [q, setQ] = useState('');
  const shown = (rows || []).filter((r) => !q || String(r.farmer_code).startsWith(q.trim()) || nameMatches(r, q));
  const totalQty = sum(rows, 'qty');
  const avgFat = totalQty ? Math.round((rows || []).reduce((a, r) => a + r.qty * r.fat, 0) / totalQty * 100) / 100 : 0;
  const isToday = date === today();
  const dayLabel = digits(`${weekday(date, t)}, ${shortDate(date, t)} ${date.slice(0, 4)}`);
  const amountNow = preview != null && form.qty ? preview * form.qty : null;
  const pickMissing = (f) => { choose(f); showForm(); };

  return (
    <>
      <div className="entry-top">
        <div className="stepper">
          <button onClick={() => setDate(addDays(date, -1))} aria-label={t('Previous day')}>◀</button>
          <label className="date-pick"><b>{dayLabel}</b>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} max={isOwner ? undefined : today()} />
          </label>
          <button onClick={() => setDate(addDays(date, 1))} disabled={!isOwner && isToday} aria-label={t('Next day')}>▶</button>
        </div>
        {!isToday && <button className="link" onClick={() => setDate(today())}>{t('Today')}</button>}
        <div className="shift-toggle">
          {[['M', '🌅', t('Morning')], ['E', '🌇', t('Evening')]].map(([k, icon, l]) => (
            <button key={k} className={shift === k ? 'on ' + k : ''} onClick={() => setShift(k)}><span>{icon}</span>{l}</button>
          ))}
        </div>
        {activeCans.length > 0 && (
          <div className="can-pick">
            <span>🪣</span>
            <Select value={canId} onChange={chooseCan} options={[['', t('Can') + ': —'], ...activeCans.map((c) => [String(c.id),
              `${digits(c.name)} · ${num(c.filled)}/${num(c.capacity)} ${t('L')}${c.filled >= c.capacity ? ' ✔ ' + t('full') : ''}`])]} />
            {can && (
              <div className="can-mini" title={`${num(can.filled)}/${num(can.capacity)} ${t('L')}`}>
                <MilkCan pct={can.filled / can.capacity * 100} size={60} full={isFull(can)} name={digits(can.name)} />
                <span className="can-mini-text"><b>{num(can.filled)}</b>/{num(can.capacity)} {t('L')}<br /><span className="muted">{num(Math.max(0, can.capacity - can.filled))} {t('L')} {t('left')}</span></span>
              </div>
            )}
          </div>
        )}
      </div>

      {canAlert && (
        <div className="can-alert" role="alert">
          <span className="big">🪣</span>
          <div>
            <b>{canText(canAlert.full)} {t('is full')}!</b>
            <div>{canAlert.next
              ? <>{t('Change the can. Put')} <b>{canText(canAlert.next)}</b> {t('now. New entries go into it.')}</>
              : t('No empty can left. Add a can or empty one.')}</div>
            {canAlert.extra > 0 && <div className="muted">{num(canAlert.extra)} {t('L')} {t('more than the can size: pour the extra into the next can.')}</div>}
          </div>
          <button className="primary" onClick={() => setCanAlert(null)}>{t('OK, changed')}</button>
        </div>
      )}

      <div className="tiles report-tiles">
        <div className="tile c-blue"><span>{t('Entries')}</span><b>{num(rows?.length ?? 0)}<small> / {num(farmers?.length ?? 0)}</small></b></div>
        <div className="tile c-teal"><span>{t('Milk')}</span><b>{num(totalQty)} {t('L')}</b></div>
        <div className="tile c-amber"><span>{t('Avg fat')}</span><b>{avgFat ? num(avgFat) + '%' : '–'}</b></div>
        <div className="tile c-green"><span>{t('Amount')}</span><b>{rs(sum(rows, 'amount'))}</b></div>
      </div>

      <section className={'card entry-card' + (editing ? ' editing' : '')}>
        <div className="card-head">
          <h2>{editing ? '✏️ ' + t('Edit entry') : '🥛 ' + t('Milk entry')}</h2>
          <span className="muted hint">{t('Farmer') + ' → ' + t('Litres') + ' → ' + t('Fat') + ' → ' + t('SNF') + ' → Enter'}</span>
        </div>
        <div className="entry2">
          <div className="farmer-box">
            <Field label={t('Farmer: code / name / mobile')} className="farmer-search">
              <DigitInput ref={refs.code} value={form.code} onChange={(v) => { setPicked(null); setHi(0); set('code')(v); }}
                onKeyDown={onFarmerKey} autoFocus autoComplete="off" placeholder={digits('12 / Sunita / 98…')} />
              {matches.length > 0 && (
                <ul className="suggest" role="listbox">
                  {matches.map((f, i) => (
                    <li key={f.id} role="option" aria-selected={i === hi} className={i === hi ? 'on' : ''}
                      onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.preventDefault(); choose(f); }} onMouseEnter={() => setHi(i)}>
                      <FarmerPhoto farmer={f} size={30} /><b>{digits(f.code)}</b> {who(f)}<span className="muted">{[f.village, f.phone].filter(Boolean).join(' · ')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Field>
            <div className={'farmer-card' + (farmer ? ' ok' : query ? ' bad' : '')}>
              {farmer ? (
                <>
                  <FarmerPhoto farmer={farmer} size={64} />
                  <div>
                    <b>{who(farmer)}</b>
                    <span>#{digits(farmer.code)}{farmer.village ? ' · ' + farmer.village : ''}</span>
                    {farmer.phone && <span>📞 {farmer.phone}</span>}
                  </div>
                </>
              ) : query ? (
                <p>{matches.length ? '↑ ' + t('Choose a farmer from the list') : '❌ ' + t('No farmer found')}</p>
              ) : <p className="muted">👨‍🌾 {t('Type a code, name or mobile number')}</p>}
            </div>
          </div>
          <div className="nums">
            <Field label={'🥛 ' + t('Litres')}><DigitInput ref={refs.qty} value={form.qty} onChange={set('qty')} inputMode="decimal" onKeyDown={next('fat')} placeholder={digits('0.0')} /></Field>
            <Field label={'🧈 ' + t('Fat') + ' %'}><DigitInput ref={refs.fat} value={form.fat} onChange={set('fat')} inputMode="decimal" onKeyDown={next('snf')} placeholder={digits('0.0')} /></Field>
            <Field label={'🔬 ' + t('SNF') + ' %'}><DigitInput ref={refs.snf} value={form.snf} onChange={set('snf')} inputMode="decimal" placeholder={String(digits(settings?.default_snf ?? ''))} onKeyDown={next('save')} /></Field>
          </div>
          <div className="amount-box">
            <span>{t('Rate')}</span>
            <b className="rate">{preview != null ? `₹${digits(preview)}/${t('L')}` : '—'}</b>
            <span>{t('Amount')}</span>
            <b className="amt">{amountNow != null ? rs(amountNow) : rs(0)}</b>
            <button className="primary big" onClick={save} disabled={busy}>{editing ? '✓ ' + t('Save') : '＋ ' + t('Add')}</button>
            {editing && <button onClick={() => { setEditing(null); setForm(blank()); }}>{t('Cancel')}</button>}
          </div>
        </div>
        <Msg msg={msg} />
        {last && (
          <div className="row">
            <button onClick={() => printSlip(settings, last)}>🖨 {t('Print slip')}</button>
            {last.phone && <a className="btn" href={whatsappLink(last.phone, slipText(settings, last))} target="_blank" rel="noreferrer">💬 WhatsApp</a>}
          </div>
        )}
      </section>

      <Card title={`${shift === 'M' ? '🌅' : '🌇'} ${isToday ? t("Today's entries") : t('Entries')} (${num(rows?.length ?? 0)})`}
        actions={rows?.length > 0 && (
          <label className="search"><span>🔍</span><DigitInput value={q} onChange={setQ} placeholder={t('Search farmer: code / name')} /></label>
        )}>
        {rows && !rows.length ? <div className="empty">🥛<p>{t('No milk entered yet in this shift')}</p></div> : (
          <div className="report-table">
            <Table
              rows={rows && shown}
              cols={[
                { key: 'farmer_code', label: t('Code'), render: (r) => digits(r.farmer_code) },
                { key: 'farmer_name', label: t('Name'), render: (r) => <>{who(r)}{r._pending && <span className="badge pending" title={t('Waiting to sync')}>⏳ {t('not synced')}</span>}</> },
                { key: 'qty', label: t('Litres'), num: true, render: (r) => <b>{num(r.qty)}</b> },
                ...((cans || []).length ? [{ key: 'can_name', label: t('Can'), render: (r) => r.can_name && digits(r.can_name) }] : []),
                { key: 'fat', label: t('Fat'), num: true, render: (r) => digits(r.fat) },
                { key: 'snf', label: t('SNF'), num: true, render: (r) => digits(r.snf) },
                { key: 'rate', label: t('Rate'), num: true, render: (r) => digits(r.rate) },
                { key: 'amount', label: t('Amount'), num: true, render: (r) => <span className="net">{rs(r.amount)}</span> },
                { key: 'act', label: '', render: (r) => (
                  <span className="actions">
                    <button className="icon" title={t('Edit')} onClick={() => edit(r)}>✏️</button>
                    <button className="icon" title={t('Print slip')} onClick={() => printSlip(settings, r)}>🖨</button>
                    {isOwner && <button className="icon" title={t('Delete')} onClick={() => remove(r)}>🗑</button>}
                  </span>
                ) },
              ]}
              foot={{ farmer_name: `${t('Total')} (${num(shown.length)})`, qty: num(sum(shown, 'qty')), amount: rs(sum(shown, 'amount')) }}
            />
          </div>
        )}
        {rows && missing.length > 0 && (
          <div className="missing">
            <p>⏳ {t('Not yet entered')} ({num(missing.length)}) <span className="muted">— {t('tap a name to enter milk')}</span></p>
            <div className="chips">
              {missing.map((f) => <button key={f.id} onClick={() => pickMissing(f)}><b>{digits(f.code)}</b> {who(f)}</button>)}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { get, post, put, del } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Table, useAction, useLoad, sum } from '../ui.jsx';
import { today, currentShift, rs, num } from '../util.js';
import { printSlip, slipText, whatsappLink } from '../print.js';

const blank = (milkType = 'cow') => ({ code: '', milk_type: milkType, qty: '', fat: '', snf: '' });

export default function Collection({ isOwner }) {
  const { t } = useT();
  const [date, setDate] = useState(today());
  const [shift, setShift] = useState(currentShift());
  const [form, setForm] = useState(blank());
  const [editing, setEditing] = useState(null);
  const [preview, setPreview] = useState(null);
  const [last, setLast] = useState(null);
  const [farmers] = useLoad('/farmers');
  const [settings] = useLoad('/settings');
  const [rows, reload] = useLoad(`/collections?date=${date}&shift=${shift}`);
  const { msg, setMsg, busy, run } = useAction();
  const refs = { code: useRef(), qty: useRef(), fat: useRef(), snf: useRef() };

  const byCode = useMemo(() => Object.fromEntries((farmers || []).map((f) => [String(f.code), f])), [farmers]);
  const farmer = byCode[form.code];

  // Fill milk type from farmer, and default SNF from settings.
  useEffect(() => {
    if (farmer && !editing) setForm((f) => ({ ...f, milk_type: farmer.milk_type === 'buffalo' ? 'buffalo' : 'cow' }));
  }, [farmer?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live rate preview.
  useEffect(() => {
    setPreview(null);
    if (form.fat === '' || form.snf === '') return;
    const h = setTimeout(() => {
      get(`/rate?milk_type=${form.milk_type}&date=${date}&fat=${form.fat}&snf=${form.snf}`)
        .then((r) => setPreview(r.rate))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(h);
  }, [form.fat, form.snf, form.milk_type, date]);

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
      const body = { farmer_id: farmer.id, date, shift, milk_type: form.milk_type, qty: form.qty, fat: form.fat, snf: form.snf || settings?.default_snf };
      const saved = editing ? await put(`/collections/${editing}`, body) : await post('/collections', body);
      const full = { ...saved, farmer_code: farmer.code, farmer_name: farmer.name, phone: farmer.phone };
      setLast(full);
      setMsg({ ok: true, text: `✓ ${farmer.name}: ${saved.qty} L × ₹${saved.rate} = ${rs(saved.amount)}` });
      setForm(blank());
      setEditing(null);
      reload();
      refs.code.current?.focus();
    });

  const edit = (r) => {
    setEditing(r.id);
    setForm({ code: String(r.farmer_code), milk_type: r.milk_type, qty: r.qty, fat: r.fat, snf: r.snf });
    refs.qty.current?.focus();
  };

  const remove = (r) => {
    if (confirm(`${t('Delete')} ${r.farmer_name} ${r.qty} L?`)) run(async () => { await del(`/collections/${r.id}`); reload(); });
  };

  const missing = (farmers || []).filter((f) => !(rows || []).some((r) => r.farmer_id === f.id));

  return (
    <>
      <Card title={t('Milk entry')}>
        <div className="row">
          <Field label={t('Date')}><Input type="date" value={date} onChange={setDate} max={isOwner ? undefined : today()} /></Field>
          <Field label={t('Shift')}>
            <div className="seg">
              {[['M', t('Morning')], ['E', t('Evening')]].map(([k, l]) => (
                <button key={k} className={shift === k ? 'on' : ''} onClick={() => setShift(k)}>{l}</button>
              ))}
            </div>
          </Field>
        </div>
        <div className="entry">
          <Field label={t('Farmer code')} className="code">
            <Input ref={refs.code} value={form.code} onChange={set('code')} inputMode="numeric" onKeyDown={next('qty')} autoFocus />
          </Field>
          <div className="farmer-name">{form.code ? (farmer ? `👨‍🌾 ${farmer.name}${farmer.village ? ' · ' + farmer.village : ''}` : '❌ ' + t('Farmer code') + '?') : t('Farmer code') + ' → ' + t('Litres') + ' → ' + t('Fat') + ' → ' + t('SNF') + ' → Enter'}</div>
          <Field label={t('Milk type')}>
            <Select value={form.milk_type} onChange={set('milk_type')} options={[['cow', t('Cow')], ['buffalo', t('Buffalo')]]} />
          </Field>
          <Field label={t('Litres')}><Input ref={refs.qty} value={form.qty} onChange={set('qty')} inputMode="decimal" onKeyDown={next('fat')} /></Field>
          <Field label={t('Fat')}><Input ref={refs.fat} value={form.fat} onChange={set('fat')} inputMode="decimal" onKeyDown={next('snf')} /></Field>
          <Field label={t('SNF')}><Input ref={refs.snf} value={form.snf} onChange={set('snf')} inputMode="decimal" placeholder={String(settings?.default_snf ?? '')} onKeyDown={next('save')} /></Field>
          <div className="preview">
            {preview != null && (
              <>₹{preview}/L{form.qty ? <b> = {rs(preview * form.qty)}</b> : null}</>
            )}
          </div>
          <button className="primary big" onClick={save} disabled={busy}>{editing ? t('Save') : t('Add')}</button>
          {editing && <button onClick={() => { setEditing(null); setForm(blank()); }}>{t('Cancel')}</button>}
        </div>
        <Msg msg={msg} />
        {last && (
          <div className="row">
            <button onClick={() => printSlip(settings, last)}>🖨 {t('Print slip')}</button>
            {last.phone && <a className="btn" href={whatsappLink(last.phone, slipText(settings, last))} target="_blank" rel="noreferrer">💬 WhatsApp</a>}
          </div>
        )}
      </Card>

      <Card title={`${t("Today's entries")} (${rows?.length ?? 0})`}>
        <Table
          rows={rows}
          cols={[
            { key: 'farmer_code', label: t('Code') },
            { key: 'farmer_name', label: t('Name') },
            { key: 'milk_type', label: t('Milk type'), render: (r) => t(r.milk_type === 'cow' ? 'Cow' : 'Buffalo') },
            { key: 'qty', label: t('Litres'), num: true },
            { key: 'fat', label: t('Fat'), num: true },
            { key: 'snf', label: t('SNF'), num: true },
            { key: 'rate', label: t('Rate'), num: true },
            { key: 'amount', label: t('Amount'), num: true, render: (r) => rs(r.amount) },
            { key: 'act', label: '', render: (r) => (
              <span className="actions">
                <button className="link" onClick={() => edit(r)}>{t('Edit')}</button>
                <button className="link" onClick={() => printSlip(settings, r)}>🖨</button>
                {isOwner && <button className="link danger" onClick={() => remove(r)}>{t('Delete')}</button>}
              </span>
            ) },
          ]}
          foot={{ farmer_name: t('Total'), qty: num(sum(rows, 'qty')), amount: rs(sum(rows, 'amount')) }}
        />
        {rows && missing.length > 0 && (
          <p className="muted">Not yet entered: {missing.map((f) => `${f.code} ${f.name}`).join(', ')}</p>
        )}
      </Card>
    </>
  );
}

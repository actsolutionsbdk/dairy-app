import { useEffect, useState } from 'react';
import { get, post, put } from '../api.js';
import { useT, LANGS } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Table, useAction, useLoad } from '../ui.jsx';

export default function Settings({ isOwner }) {
  const { t, lang, setLang } = useT();
  const [s, setS] = useState(null);
  useEffect(() => { get('/settings').then(setS); }, []);
  const [users, reloadUsers] = useLoad(isOwner ? '/users' : null);
  const [nu, setNu] = useState({ role: 'staff' });
  const [pw, setPw] = useState({});
  const a = useAction(), b = useAction(), c = useAction();

  return (
    <>
      <Card title={t('Language')}>
        <Select value={lang} onChange={setLang} options={LANGS} />
      </Card>
      {isOwner && s && (
        <Card title={t('Settings')}>
          <form className="form-grid" onSubmit={(e) => { e.preventDefault(); a.run(() => put('/settings', s), t('Saved')); }}>
            <Field label={t('Centre name')}><Input value={s.centre_name} onChange={(v) => setS({ ...s, centre_name: v })} /></Field>
            <Field label={t('Address')}><Input value={s.centre_address} onChange={(v) => setS({ ...s, centre_address: v })} /></Field>
            <Field label={t('Phone')}><Input value={s.centre_phone} onChange={(v) => setS({ ...s, centre_phone: v })} /></Field>
            <Field label={`${t('Payment cycle')} (${t('days')})`}>
              <Select value={String(s.payment_cycle_days)} onChange={(v) => setS({ ...s, payment_cycle_days: +v })} options={[['7', `7 (${t('weekly')})`], ['10', '10'], ['15', '15'], ['30', `30 (${t('monthly')})`]]} />
            </Field>
            <Field label={t('Default SNF')}><Input value={s.default_snf} onChange={(v) => setS({ ...s, default_snf: v })} inputMode="decimal" /></Field>
            <div className="wide"><Msg msg={a.msg} /><button className="primary">{t('Save')}</button></div>
          </form>
        </Card>
      )}
      {isOwner && (
        <Card title={t('Users')}>
          <Table rows={users} cols={[
            { key: 'name', label: t('Name') }, { key: 'username', label: t('Username') },
            { key: 'role', label: t('Role'), render: (r) => t(r.role === 'owner' ? 'Owner' : 'Staff') },
            { key: 'active', label: t('Active'), render: (r) => (
              <button className="link" onClick={() => b.run(async () => { await put(`/users/${r.id}`, { active: !r.active }); reloadUsers(); })}>{r.active ? '✓' : '✕'}</button>
            ) },
            { key: 'pw', label: '', render: (r) => (
              <button className="link" onClick={() => { const p = prompt(t('New password for {name}', { name: r.username })); if (p) b.run(() => put(`/users/${r.id}`, { password: p }), t('Saved')); }}>{t('Change password')}</button>
            ) },
          ]} />
          <form className="form-grid" onSubmit={(e) => { e.preventDefault(); b.run(async () => { await post('/users', nu); setNu({ role: 'staff' }); reloadUsers(); }, t('Saved')); }}>
            <Field label={t('Name')}><Input value={nu.name} onChange={(v) => setNu({ ...nu, name: v })} required /></Field>
            <Field label={t('Username')}><Input value={nu.username} onChange={(v) => setNu({ ...nu, username: v })} required autoCapitalize="none" /></Field>
            <Field label={t('Password')}><Input value={nu.password} onChange={(v) => setNu({ ...nu, password: v })} required /></Field>
            <Field label={t('Role')}><Select value={nu.role} onChange={(v) => setNu({ ...nu, role: v })} options={[['staff', t('Staff')], ['owner', t('Owner')]]} /></Field>
            <div className="wide"><Msg msg={b.msg} /><button className="primary">+ {t('Add')}</button></div>
          </form>
        </Card>
      )}
      <Card title={t('Change password')}>
        <form className="form-grid" onSubmit={(e) => { e.preventDefault(); c.run(async () => { await post('/me/password', pw); setPw({}); }, t('Saved')); }}>
          <Field label={t('Old password')}><Input type="password" value={pw.old_password} onChange={(v) => setPw({ ...pw, old_password: v })} required /></Field>
          <Field label={t('New password')}><Input type="password" value={pw.new_password} onChange={(v) => setPw({ ...pw, new_password: v })} required minLength={6} /></Field>
          <div className="wide"><Msg msg={c.msg} /><button className="primary">{t('Save')}</button></div>
        </form>
      </Card>
    </>
  );
}

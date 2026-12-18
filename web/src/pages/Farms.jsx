import { useState } from 'react';
import { post, put } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Msg, Modal, useAction, useLoad } from '../ui.jsx';
import { fmtDate } from '../util.js';

// Main administrator only: every farm has its own login code, users and data. No farm can see another's.
export default function Farms() {
  const { t } = useT();
  const [farms, reload] = useLoad('/farms');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);

  return (
    <>
      <Card title={'🏢 ' + t('Farms')} actions={<button className="primary" onClick={() => setAdding(true)}>+ {t('Add farm')}</button>}>
        <p className="muted">{t('Each farm has its own farmers, milk entries, bills and users. Users of one farm can never see another farm.')}</p>
        {!farms && <p className="muted">…</p>}
        <div className="farm-grid">
          {(farms || []).map((f) => (
            <div key={f.id} className={'farm-card' + (f.active ? '' : ' off')}>
              <div className="farm-top">
                <span className="farm-ico">{f.id === 1 ? '⭐' : '🏡'}</span>
                <div>
                  <b>{f.name}</b>
                  <div className="muted">{t('Farm code')}: <code>{f.id === 1 ? t('(empty)') : f.code}</code></div>
                </div>
                <span className={'badge ' + (f.active ? 'good' : 'bad')}>{f.active ? t('Active') : t('Switched off')}</span>
              </div>
              <div className="farm-stats">
                <span>👨‍🌾 <b>{f.farmers ?? '–'}</b> {t('Farmers')}</span>
                <span>👤 <b>{f.users ?? '–'}</b> {t('Users')}</span>
                <span>🥛 {f.last_entry ? fmtDate(f.last_entry) : t('No entries yet')}</span>
              </div>
              <button onClick={() => setEditing(f)}>✏️ {t('Manage')}</button>
            </div>
          ))}
        </div>
      </Card>
      {adding && <AddFarm onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />}
      {editing && <EditFarm farm={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function AddFarm({ onClose, onDone }) {
  const { t } = useT();
  const [f, setF] = useState({ name: '', code: '', owner_name: '', owner_username: '', owner_password: '', mysql_root_password: '' });
  const [needRoot, setNeedRoot] = useState(false);
  const { msg, busy, run } = useAction();
  const set = (k) => (v) => setF({ ...f, [k]: v });

  const save = (e) => {
    e.preventDefault();
    run(async () => {
      try {
        await post('/farms', f);
      } catch (err) {
        if (String(err.message).startsWith('NEEDS_ROOT')) {
          setNeedRoot(true);
          throw new Error(err.message.replace(/^NEEDS_ROOT:\s*/, ''));
        }
        throw err;
      }
      onDone();
    });
  };

  return (
    <Modal title={t('Add farm')} onClose={onClose}>
      <form onSubmit={save}>
        <div className="row">
          <Field label={t('Farm name')}><Input value={f.name} onChange={set('name')} required autoFocus /></Field>
          <Field label={t('Farm code (used to log in)')}>
            <Input value={f.code} onChange={(v) => set('code')(v.toLowerCase().replace(/[^a-z0-9]/g, ''))} placeholder="e.g. kamargan" maxLength={20} required />
          </Field>
        </div>
        <h3 className="sub">{t('Owner login for this farm')}</h3>
        <div className="row">
          <Field label={t('Name')}><Input value={f.owner_name} onChange={set('owner_name')} /></Field>
          <Field label={t('Username')}><Input value={f.owner_username} onChange={set('owner_username')} autoCapitalize="none" required /></Field>
          <Field label={t('Password')}><Input value={f.owner_password} onChange={set('owner_password')} minLength={4} required /></Field>
        </div>
        {needRoot && (
          <Field label={t('MySQL root password (needed only once)')} wide>
            <Input type="password" value={f.mysql_root_password} onChange={set('mysql_root_password')} required />
          </Field>
        )}
        <Msg msg={msg} />
        <div className="actions">
          <button type="button" onClick={onClose}>{t('Cancel')}</button>
          <button className="primary" disabled={busy}>{busy ? '…' : t('Create farm')}</button>
        </div>
      </form>
    </Modal>
  );
}

function EditFarm({ farm, onClose, onDone }) {
  const { t } = useT();
  const [name, setName] = useState(farm.name);
  const [reset, setReset] = useState({ reset_username: '', reset_password: '' });
  const { msg, busy, run } = useAction();
  const main = farm.id === 1;

  const save = (body, done, okText) => run(async () => { await put(`/farms/${farm.id}`, body); done ? done() : onDone(); }, okText);

  return (
    <Modal title={farm.name} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save({ name }); }}>
        <div className="row">
          <Field label={t('Farm name')}><Input value={name} onChange={setName} required /></Field>
        </div>
        <div className="actions"><button className="primary" disabled={busy}>{t('Save')}</button></div>
      </form>
      <h3 className="sub">{t('Reset a password')}</h3>
      <form onSubmit={(e) => { e.preventDefault(); save(reset, () => setReset({ reset_username: '', reset_password: '' }), t('Password changed')); }}>
        <div className="row">
          <Field label={t('Username')}><Input value={reset.reset_username} onChange={(v) => setReset({ ...reset, reset_username: v })} autoCapitalize="none" required /></Field>
          <Field label={t('New password')}><Input value={reset.reset_password} onChange={(v) => setReset({ ...reset, reset_password: v })} minLength={4} required /></Field>
        </div>
        <div className="actions"><button disabled={busy}>🔑 {t('Reset password')}</button></div>
      </form>
      {!main && (
        <>
          <h3 className="sub">{farm.active ? t('Switch off this farm') : t('Switch on this farm')}</h3>
          <p className="muted">{t('When switched off, nobody of this farm can log in. Its data is kept.')}</p>
          <button className={farm.active ? 'danger' : 'primary'} disabled={busy}
            onClick={() => (!farm.active || confirm(t('Switch off this farm?'))) && save({ active: !farm.active })}>
            {farm.active ? '⛔ ' + t('Switch off') : '✅ ' + t('Switch on')}
          </button>
        </>
      )}
      <Msg msg={msg} />
    </Modal>
  );
}

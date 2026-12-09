import { useState } from 'react';
import { post, getServer, setServer, isNativeApp } from '../api.js';
import { useT, LANGS } from '../i18n.jsx';
import { Field, Input, Msg, useAction } from '../ui.jsx';

export default function Login({ onLogin }) {
  const { t, lang, setLang } = useT();
  const [f, setF] = useState({ username: '', password: '', server: getServer() });
  const { msg, busy, run } = useAction();
  const native = isNativeApp() || !!getServer();

  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      if (native) setServer(f.server.trim());
      const s = await post('/login', { username: f.username, password: f.password });
      onLogin(s);
    });
  };

  return (
    <div className="login-page">
      <form className="card login" onSubmit={submit}>
        <h1>🥛 {t('Dairy Centre')}</h1>
        <select className="lang" value={lang} onChange={(e) => setLang(e.target.value)}>
          {LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        {native && (
          <Field label={t('Server address')}>
            <Input value={f.server} onChange={(v) => setF({ ...f, server: v })} placeholder="http://192.168.1.10:8080" inputMode="url" />
          </Field>
        )}
        <Field label={t('Username')}>
          <Input value={f.username} onChange={(v) => setF({ ...f, username: v })} autoCapitalize="none" autoFocus />
        </Field>
        <Field label={t('Password')}>
          <Input type="password" value={f.password} onChange={(v) => setF({ ...f, password: v })} />
        </Field>
        <Msg msg={msg} />
        <button className="primary big" disabled={busy}>{t('Log in')}</button>
      </form>
    </div>
  );
}

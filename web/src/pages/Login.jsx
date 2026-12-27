import { useState } from 'react';
import { post, getServer, setServer, isNativeApp } from '../api.js';
import { useT, LANGS } from '../i18n.jsx';
import { Msg, useAction } from '../ui.jsx';

export default function Login({ onLogin }) {
  const { t, lang, setLang } = useT();
  const [f, setF] = useState({ farm: localStorage.getItem('dairy.farm') || '', username: '', password: '', server: getServer() });
  const [showPw, setShowPw] = useState(false);
  const { msg, busy, run } = useAction();
  const native = isNativeApp() || !!getServer();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      if (native) setServer(f.server.trim());
      const farm = f.farm.trim().toLowerCase();
      const s = await post('/login', { farm, username: f.username, password: f.password });
      localStorage.setItem('dairy.farm', farm);
      onLogin(s);
    });
  };

  return (
    <div className="login-page">
      <div className="login-hero">
        <div className="hero-logo">🥛</div>
        <h1>{t('Dairy Centre')}</h1>
        <p>{t('Milk collection, farmer payments and cattle records in one place.')}</p>
        <ul>
          <li><span>🥛</span>{t('Fast morning and evening milk entry')}</li>
          <li><span>💰</span>{t('10-day bills and farmer payments')}</li>
          <li><span>📈</span>{t('Reports you can print or download')}</li>
        </ul>
      </div>
      <form className="login-card" onSubmit={submit}>
        <div className="login-top">
          <div>
            <h2>{t('Welcome back')} 👋</h2>
            <p className="muted">{t('Log in to continue')}</p>
          </div>
          <select className="lang-pill" value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('Language')}>
            {LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        {native && (
          <label className="ifield"><span className="ico">🌐</span>
            <input value={f.server} onChange={set('server')} placeholder={t('Server address') + ' (https://…)'} inputMode="url" autoCapitalize="none" />
          </label>
        )}
        <label className="ifield"><span className="ico">🏢</span>
          <input value={f.farm} onChange={set('farm')} placeholder={t('Farm code (leave empty for main farm)')} autoCapitalize="none" autoComplete="organization" />
        </label>
        <label className="ifield"><span className="ico">👤</span>
          <input value={f.username} onChange={set('username')} placeholder={t('Username')} autoCapitalize="none" autoComplete="username" autoFocus required />
        </label>
        <label className="ifield"><span className="ico">🔒</span>
          <input type={showPw ? 'text' : 'password'} value={f.password} onChange={set('password')} placeholder={t('Password')} autoComplete="current-password" required />
          <button type="button" className="eye" onClick={() => setShowPw(!showPw)} aria-label={t(showPw ? 'Hide password' : 'Show password')}>{showPw ? '🙈' : '👁️'}</button>
        </label>
        <Msg msg={msg} />
        <button className="primary login-btn" disabled={busy}>{busy ? '…' : t('Log in') + ' →'}</button>
        <p className="muted login-foot">🔐 {t('Ask the owner if you forgot your password.')}</p>
      </form>
    </div>
  );
}

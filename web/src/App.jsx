import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { getSession, setSession, warmCache } from './api.js';
import { startAutoSync, getQueue, clearCache } from './offline.js';
import SyncBadge from './SyncBadge.jsx';
import { FullscreenButton } from './fullscreen.jsx';
import { useT, LANGS } from './i18n.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Collection from './pages/Collection.jsx';
import Farmers from './pages/Farmers.jsx';
import FarmerDetail from './pages/FarmerDetail.jsx';
import RateCharts from './pages/RateCharts.jsx';
import Feed from './pages/Feed.jsx';
import Payments from './pages/Payments.jsx';
import Cattle from './pages/Cattle.jsx';
import CattleDetail from './pages/CattleDetail.jsx';
import Sales from './pages/Sales.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import Cans from './pages/Cans.jsx';
import Farms from './pages/Farms.jsx';
import Preview from './pages/Preview.jsx';

const NAV = [
  ['/', 'Dashboard', '📊'],
  ['/collection', 'Milk entry', '🥛'],
  ['/farmers', 'Farmers', '👨‍🌾'],
  ['/cans', 'Milk cans', '🪣'],
  ['/preview', 'Milk preview', '🖥️'],
  ['/feed', 'Cattle feed', '🌾'],
  ['/payments', 'Payments', '💰', 'owner'],
  ['/cattle', 'My cattle', '🐄'],
  ['/sales', 'Sales', '🚚', 'owner'],
  ['/rates', 'Rate chart', '📋'],
  ['/reports', 'Reports', '📈'],
  ['/settings', 'Settings', '⚙️'],
  ['/farms', 'Farms', '🏢', 'super'],
];

const BOTTOM = [['/', 'Home', '🏠'], ['/collection', 'Milk entry', '🥛'], ['/farmers', 'Farmers', '👨‍🌾'], ['/reports', 'Reports', '📈']];

export default function App() {
  const [session, setS] = useState(getSession());
  const [menuOpen, setMenuOpen] = useState(false);
  const { t, lang, setLang } = useT();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const onPreview = pathname === '/preview';
  useEffect(() => { if (session) { startAutoSync(); warmCache(); } }, [session]);

  if (!session) {
    return (
      <Routes>
        <Route path="*" element={<Login onLogin={(s) => { setSession(s); setS(s); if (!onPreview) nav('/'); }} />} />
      </Routes>
    );
  }
  if (onPreview) return <Preview onExpired={() => { nav('/preview', { replace: true }); setS(null); }} />; // full screen, without the menu
  const isOwner = session.user.role === 'owner';
  const isSuper = !!session.user.super;
  const farmName = session.farm?.name || '';
  const allowed = (n) => !n[3] || (n[3] === 'super' ? isSuper : isOwner);
  const logout = () => {
    const n = getQueue().length;
    if (n && !confirm(`${n} ${t('milk entries are not sent to the server yet. Log out anyway? They stay on this device and are sent after you log in again.')}`)) return;
    clearCache();
    setSession(null); setS(null);
  };

  return (
    <div className={'app' + (pathname === '/collection' ? ' wide' : '')}>
      <header className="topbar">
        <button className="menu-btn" onClick={() => setMenuOpen(!menuOpen)} aria-label={t('Menu')}>☰</button>
        <strong className="brand">🥛 {t('Dairy Centre')}{farmName && <small className="farm-name">{farmName}</small>}</strong>
        <span className="spacer" />
        <SyncBadge />
        <FullscreenButton />
        <select className="lang" value={lang} onChange={(e) => setLang(e.target.value)}>
          {LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <span className="user">{session.user.name}</span>
        <button className="link" onClick={logout}>{t('Log out')}</button>
      </header>
      <nav className={'sidebar' + (menuOpen ? ' open' : '')} onClick={() => setMenuOpen(false)}>
        <div className="drawer-head">
          <b>🥛 {t('Dairy Centre')}</b>
          <span>{session.user.name}{farmName ? ' · ' + farmName : ''}</span>
        </div>
        {NAV.filter(allowed).map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/'}>
            <span className="icon">{icon}</span> {t(label)}
          </NavLink>
        ))}
        <button className="drawer-logout" onClick={logout}>🚪 {t('Log out')}</button>
      </nav>
      {menuOpen && <div className="backdrop" onClick={() => setMenuOpen(false)} />}
      <nav className="bottom-nav">
        {BOTTOM.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/'} onClick={() => setMenuOpen(false)}>
            <span>{icon}</span>{t(label)}
          </NavLink>
        ))}
        <button className={menuOpen ? 'on' : ''} onClick={() => setMenuOpen(!menuOpen)}><span>☰</span>{t('More')}</button>
      </nav>
      <main className="content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/collection" element={<Collection isOwner={isOwner} />} />
          <Route path="/farmers" element={<Farmers isOwner={isOwner} />} />
          <Route path="/farmers/:id" element={<FarmerDetail isOwner={isOwner} />} />
          <Route path="/cans" element={<Cans isOwner={isOwner} />} />
          <Route path="/feed" element={<Feed isOwner={isOwner} />} />
          <Route path="/cattle" element={<Cattle />} />
          <Route path="/cattle/:id" element={<CattleDetail />} />
          <Route path="/rates" element={<RateCharts isOwner={isOwner} />} />
          <Route path="/reports" element={<Reports isOwner={isOwner} />} />
          <Route path="/settings" element={<Settings isOwner={isOwner} />} />
          {isOwner && <Route path="/payments" element={<Payments />} />}
          {isOwner && <Route path="/sales" element={<Sales />} />}
          {isSuper && <Route path="/farms" element={<Farms />} />}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
    </div>
  );
}

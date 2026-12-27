import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { I18nProvider } from './i18n.jsx';
import App from './App.jsx';
import { autoFullscreen } from './fullscreen.jsx';
import { hideKeyboardOnOutsideTap } from './keyboard.js';
import './styles.css';

autoFullscreen();
hideKeyboardOnOutsideTap();

createRoot(document.getElementById('root')).render(
  <HashRouter>
    <I18nProvider>
      <App />
    </I18nProvider>
  </HashRouter>
);

if ('serviceWorker' in navigator && !window.Capacitor && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

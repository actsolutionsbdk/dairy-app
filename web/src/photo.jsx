import { useRef, useState } from 'react';
import { downloadUrl, post, del } from './api.js';
import { useT } from './i18n.jsx';

export const photoUrl = (f) => (f?.photo_v ? downloadUrl(`/farmers/${f.id}/photo`) + '&v=' + f.photo_v : null);

// Small round farmer photo, or a placeholder when there is none.
export function FarmerPhoto({ farmer, size = 40, onClick }) {
  const url = photoUrl(farmer);
  const style = { width: size, height: size };
  return url
    ? <img className="avatar" src={url} alt="" style={style} loading="lazy" onClick={onClick} />
    : <span className="avatar empty" style={{ ...style, fontSize: size * 0.5 }} onClick={onClick}>👤</span>;
}

// Shrinks a camera photo to about 400px so it is small and quick to load.
function resize(file, max = 400) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => reject(new Error('This file is not a photo'));
    img.src = URL.createObjectURL(file);
  });
}

// Photo with buttons: take with camera, choose from gallery, remove.
export function PhotoEditor({ farmer, onChange }) {
  const { t } = useT();
  const cam = useRef();
  const pick = useRef();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [big, setBig] = useState(false);
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setErr('');
    try {
      await post(`/farmers/${farmer.id}/photo`, { data: await resize(file) });
      onChange?.();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!confirm(t('Remove photo') + '?')) return;
    setBusy(true);
    try { await del(`/farmers/${farmer.id}/photo`); onChange?.(); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="photo-edit">
      <FarmerPhoto farmer={farmer} size={110} onClick={() => farmer.photo_v && setBig(true)} />
      <div className="photo-btns">
        <button onClick={() => cam.current.click()} disabled={busy}>📷 {t('Take photo')}</button>
        <button onClick={() => pick.current.click()} disabled={busy}>🖼 {t('Choose photo')}</button>
        {farmer.photo_v && <button className="link danger" onClick={remove} disabled={busy}>{t('Remove photo')}</button>}
        {busy && <span className="muted">…</span>}
        {err && <span className="danger">{t(err)}</span>}
      </div>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={upload} />
      <input ref={pick} type="file" accept="image/*" hidden onChange={upload} />
      {big && <div className="modal-bg" onClick={() => setBig(false)}><img className="photo-big" src={photoUrl(farmer)} alt="" /></div>}
    </div>
  );
}

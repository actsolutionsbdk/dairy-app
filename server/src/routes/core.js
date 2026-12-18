import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { q, farmBy, inFarm } from '../db.js';
import { sign, ownerOnly, HttpError } from '../auth.js';
import { pick, insert, update, need } from '../crud.js';

export const publicRouter = Router();

publicRouter.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  const code = String(req.body?.farm || '').trim().toLowerCase() || 'main';
  const farm = await farmBy('code', code);
  if (!farm) throw new HttpError(401, 'No farm with this code');
  if (!farm.active) throw new HttpError(401, 'This farm is switched off. Ask the administrator.');
  await inFarm(farm, () => login(res, farm, username, password));
});

async function login(res, farm, username, password) {
  const { rows } = await q('SELECT * FROM users WHERE username=$1 AND active', [String(username || '').trim().toLowerCase()]);
  const u = rows[0];
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) throw new HttpError(401, 'Wrong username or password');
  const zuper = farm.id === 1 && !!u.is_super;
  res.json({ token: sign(u), user: { id: u.id, name: u.name, role: u.role, username: u.username, super: zuper },
    farm: { id: farm.id, code: farm.code, name: farm.name } });
}

export const core = Router();

core.get('/me', (req, res) => res.json(req.user));

core.get('/settings', async (req, res) => {
  const { rows } = await q('SELECT `key`, value FROM settings');
  res.json(Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)])));
});

core.put('/settings', ownerOnly, async (req, res) => {
  for (const [k, v] of Object.entries(req.body || {})) {
    await q('INSERT INTO settings(`key`,value) VALUES ($1,$2) ON DUPLICATE KEY UPDATE value=VALUES(value)', [k, JSON.stringify(v)]);
  }
  res.json({ ok: true });
});

// Users (owner only)
core.get('/users', ownerOnly, async (req, res) => {
  const { rows } = await q('SELECT id, name, username, role, active, created_at FROM users ORDER BY id');
  res.json(rows);
});

core.post('/users', ownerOnly, async (req, res) => {
  need(req.body, ['name', 'username', 'password', 'role']);
  const u = await insert('users', {
    name: req.body.name,
    username: req.body.username.trim().toLowerCase(),
    role: req.body.role,
    password_hash: bcrypt.hashSync(req.body.password, 10),
  });
  delete u.password_hash;
  res.status(201).json(u);
});

core.put('/users/:id', ownerOnly, async (req, res) => {
  const data = pick(req.body, ['name', 'role', 'active']);
  if (req.body.password) data.password_hash = bcrypt.hashSync(req.body.password, 10);
  const u = await update('users', req.params.id, data);
  delete u.password_hash;
  res.json(u);
});

core.post('/me/password', async (req, res) => {
  need(req.body, ['old_password', 'new_password']);
  const { rows } = await q('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
  if (!rows[0] || !bcrypt.compareSync(req.body.old_password, rows[0].password_hash)) throw new HttpError(400, 'Old password is wrong');
  await q('UPDATE users SET password_hash=$1 WHERE id=$2', [bcrypt.hashSync(req.body.new_password, 10), req.user.id]);
  res.json({ ok: true });
});

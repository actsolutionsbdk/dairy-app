import jwt from 'jsonwebtoken';
import { farmBy, enterFarm, currentFarm } from './db.js';

const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

export const sign = (user) => {
  const farm = currentFarm();
  return jwt.sign({ id: user.id, name: user.name, role: user.role, farm: farm.id, super: farm.id === 1 && !!user.is_super }, SECRET, { expiresIn: '30d' });
};

export function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : req.query.token;
  try {
    req.user = jwt.verify(token, SECRET);
  } catch {
    return res.status(401).json({ error: 'Please log in again' });
  }
  farmBy('id', req.user.farm || 1).then((farm) => {
    if (!farm) return res.status(401).json({ error: 'Please log in again' });
    if (!farm.active) return res.status(401).json({ error: 'This farm is switched off. Ask the administrator.' });
    enterFarm(farm, next);
  }, next);
}

export function superOnly(req, res, next) {
  if (!req.user?.super || (req.user.farm || 1) !== 1) return res.status(403).json({ error: 'Only the main administrator can manage farms' });
  next();
}

export function ownerOnly(req, res, next) {
  if (req.user?.role !== 'owner') return res.status(403).json({ error: 'Only the owner can do this' });
  next();
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { requireAuth } from './auth.js';
import { publicRouter, core } from './routes/core.js';
import { farmers } from './routes/farmers.js';
import { milk } from './routes/milk.js';
import { money } from './routes/money.js';
import { cattle } from './routes/cattle.js';
import { reports } from './routes/reports.js';
import { farms } from './routes/farms.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));
  // The web app sends PUT/DELETE as POST + X-HTTP-Method (for IIS/PHP hosting); accept that here too.
  app.use((req, res, next) => {
    const m = String(req.headers['x-http-method'] || '').toUpperCase();
    if (req.method === 'POST' && (m === 'PUT' || m === 'DELETE')) req.method = m;
    next();
  });
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api', publicRouter);
  app.use('/api', requireAuth, core, farms, farmers, milk, money, cattle, reports);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // Serve the built web app if present.
  const web = process.env.WEB_DIR || path.resolve(import.meta.dirname, '../../web/dist');
  if (fs.existsSync(web)) {
    app.use(express.static(web));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(web, 'index.html')));
  }

  app.use((err, req, res, next) => {
    const status = err.status || (err.code === '22P02' || err.code === '23503' || err.code === '23514' ? 400 : 500);
    if (status === 500) console.error(err);
    const msg = err.code === '23503' ? 'This record is linked to other entries and cannot be removed'
      : err.code === '22P02' || err.code === '23514' ? 'Some values are not valid'
      : err.message || 'Server error';
    res.status(status).json({ error: msg });
  });
  return app;
}

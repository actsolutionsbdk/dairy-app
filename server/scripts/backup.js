// Saves a copy of the database to the backups folder and removes copies older than 60 days.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '../..');
if (fs.existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));
const url = new URL(process.env.DATABASE_URL);
const dir = path.join(root, 'backups');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `dairy-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.backup`);
const exe = process.env.PG_BIN ? path.join(process.env.PG_BIN, process.platform === 'win32' ? 'pg_dump.exe' : 'pg_dump') : 'pg_dump';
execFileSync(exe, ['-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username), '-F', 'c', '-f', file, url.pathname.slice(1)], {
  env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) },
  stdio: 'inherit',
});
console.log('Backup saved: ' + file);
const cutoff = Date.now() - 60 * 864e5;
for (const f of fs.readdirSync(dir)) {
  const p = path.join(dir, f);
  if (f.endsWith('.backup') && fs.statSync(p).mtimeMs < cutoff) fs.unlinkSync(p);
}

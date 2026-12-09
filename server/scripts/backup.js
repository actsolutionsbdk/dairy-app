// Saves a copy of the database to the backups folder and removes copies older than 60 days.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '../..');
if (fs.existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));
const url = new URL(process.env.DATABASE_URL);
const dir = path.join(root, 'backups');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `dairy-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.sql`);
const exe = process.env.DB_BIN ? path.join(process.env.DB_BIN, process.platform === 'win32' ? 'mysqldump.exe' : 'mysqldump') : 'mysqldump';

// Pass the password in a temporary options file so it never shows in the process list.
const opts = path.join(os.tmpdir(), `dairy-backup-${process.pid}.cnf`);
fs.writeFileSync(opts, `[client]\nuser=${decodeURIComponent(url.username)}\npassword="${decodeURIComponent(url.password)}"\nhost=${url.hostname}\nport=${url.port || 3306}\n`, { mode: 0o600 });
try {
  execFileSync(exe, [`--defaults-extra-file=${opts}`, '--single-transaction', '--routines', '--no-tablespaces', `--result-file=${file}`, url.pathname.slice(1)], { stdio: 'inherit' });
} finally {
  fs.unlinkSync(opts);
}
console.log('Backup saved: ' + file);
console.log('To restore: mysql -u root -p dairy < "' + file + '"');

const cutoff = Date.now() - 60 * 864e5;
for (const f of fs.readdirSync(dir)) {
  const p = path.join(dir, f);
  if (f.startsWith('dairy-') && f.endsWith('.sql') && fs.statSync(p).mtimeMs < cutoff) fs.unlinkSync(p);
}

// One-time setup on Windows: creates the database and the .env settings file.
// Run through windows\1-setup.bat (not directly).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import pg from 'pg';

const root = path.resolve(import.meta.dirname, '../..');
const envPath = path.join(root, '.env');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator]();
const ask = async (q) => {
  process.stdout.write(q);
  const { value, done } = await lines.next();
  if (done) { console.error('\nNo answer given.'); process.exit(1); }
  return value;
};

if (fs.existsSync(envPath)) {
  console.log('Settings file .env already exists, so the database is already set up. Skipping.');
  process.exit(0);
}

// Find PostgreSQL's bin folder (for backups).
let pgBin = '';
const base = 'C:\\Program Files\\PostgreSQL';
if (fs.existsSync(base)) {
  const versions = fs.readdirSync(base).filter((v) => fs.existsSync(path.join(base, v, 'bin', 'pg_dump.exe'))).sort((a, b) => +b - +a);
  if (versions[0]) pgBin = path.join(base, versions[0], 'bin');
}

console.log('\nEnter the password you chose for the "postgres" user when installing PostgreSQL.');
const superPw = (await ask('PostgreSQL password: ')).trim();
let adminPw = (await ask('Choose a password for the app login "admin" (min 6 letters): ')).trim();
while (adminPw.length < 6) adminPw = (await ask('Too short. Try again: ')).trim();
rl.close();

const dbPw = crypto.randomBytes(12).toString('hex');
const client = new pg.Client({ host: 'localhost', port: 5432, user: 'postgres', password: superPw, database: 'postgres' });
try {
  await client.connect();
} catch (e) {
  console.error('\nCould not connect to PostgreSQL: ' + e.message + '\nCheck the password and that PostgreSQL is installed and running.');
  process.exit(1);
}
const exists = await client.query("SELECT 1 FROM pg_roles WHERE rolname='dairy'");
if (exists.rowCount) await client.query(`ALTER USER dairy WITH PASSWORD '${dbPw}'`);
else await client.query(`CREATE USER dairy WITH PASSWORD '${dbPw}'`);
const db = await client.query("SELECT 1 FROM pg_database WHERE datname='dairy'");
if (!db.rowCount) await client.query('CREATE DATABASE dairy OWNER dairy');
await client.end();

fs.writeFileSync(envPath, [
  `DATABASE_URL=postgres://dairy:${dbPw}@localhost:5432/dairy`,
  `JWT_SECRET=${crypto.randomBytes(32).toString('hex')}`,
  `ADMIN_PASSWORD=${adminPw}`,
  'PORT=8080',
  `PG_BIN=${pgBin}`,
  '',
].join('\n'));
console.log('\nDatabase ready and settings saved to .env');

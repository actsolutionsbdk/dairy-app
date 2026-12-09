// One-time setup on Windows: creates the MySQL database + user and the .env settings file.
// Run through windows\1-setup.bat (not directly).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import mysql from 'mysql2/promise';

const root = path.resolve(import.meta.dirname, '../..');
const envPath = path.join(root, '.env');

if (fs.existsSync(envPath)) {
  console.log('Settings file .env already exists, so the database is already set up. Skipping.');
  process.exit(0);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator]();
const ask = async (q) => {
  process.stdout.write(q);
  const { value, done } = await lines.next();
  if (done) { console.error('\nNo answer given.'); process.exit(1); }
  return value.trim();
};

// Find MySQL's bin folder (for backups with mysqldump).
let dbBin = '';
for (const base of ['C:\\Program Files\\MySQL', 'C:\\Program Files (x86)\\MySQL']) {
  if (!fs.existsSync(base)) continue;
  const found = fs.readdirSync(base)
    .map((d) => path.join(base, d, 'bin'))
    .filter((b) => fs.existsSync(path.join(b, 'mysqldump.exe')))
    .sort()
    .reverse();
  if (found[0]) { dbBin = found[0]; break; }
}

console.log('\nThe app will make its own database called "dairy" in your MySQL. Your other databases are not touched.');
const port = (await ask('MySQL port (press Enter for 3306): ')) || '3306';
const rootUser = (await ask('MySQL admin user (press Enter for root): ')) || 'root';
const rootPw = await ask(`Password of MySQL user "${rootUser}": `);
let adminPw = await ask('Choose a password for the app login "admin" (min 6 letters): ');
while (adminPw.length < 6) adminPw = await ask('Too short. Try again: ');
rl.close();

let conn;
try {
  conn = await mysql.createConnection({ host: 'localhost', port: +port, user: rootUser, password: rootPw, allowPublicKeyRetrieval: true });
} catch (e) {
  console.error('\nCould not connect to MySQL: ' + e.message + '\nCheck the password and that the MySQL service is running.');
  process.exit(1);
}
const dbPw = crypto.randomBytes(12).toString('hex');
await conn.query('CREATE DATABASE IF NOT EXISTS dairy CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
await conn.query("CREATE USER IF NOT EXISTS 'dairy'@'localhost' IDENTIFIED BY ?", [dbPw]);
await conn.query("ALTER USER 'dairy'@'localhost' IDENTIFIED BY ?", [dbPw]);
await conn.query("GRANT ALL PRIVILEGES ON dairy.* TO 'dairy'@'localhost'");
await conn.end();

fs.writeFileSync(envPath, [
  `DATABASE_URL=mysql://dairy:${dbPw}@localhost:${port}/dairy`,
  `JWT_SECRET=${crypto.randomBytes(32).toString('hex')}`,
  `ADMIN_PASSWORD=${adminPw}`,
  'PORT=8080',
  `DB_BIN=${dbBin}`,
  '',
].join('\n'));
console.log('\nDatabase "dairy" ready and settings saved to .env');
if (!dbBin) console.log('Note: mysqldump.exe was not found, so automatic backups need DB_BIN set in .env to MySQL\'s bin folder.');

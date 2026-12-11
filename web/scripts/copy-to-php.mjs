// Copies the built website (dist/) into ../php so that folder is the complete IIS site.
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(import.meta.dirname, '../dist');
const php = path.resolve(import.meta.dirname, '../../php');
fs.rmSync(path.join(php, 'assets'), { recursive: true, force: true }); // old hashed files
for (const name of fs.readdirSync(dist)) {
  fs.cpSync(path.join(dist, name), path.join(php, name), { recursive: true });
}
console.log('Website copied to php/');

// Fills the database with sample data so you can try the app. Run: npm run seed-demo
// Do NOT run on your real database after you start using it.
import { q, migrate, pool } from './db.js';
import { computeRate, amountFor } from './rates.js';

await migrate();
const { rows: existing } = await q('SELECT count(*)::int n FROM farmers');
if (existing[0].n > 0 && !process.argv.includes('--force')) {
  console.log('Database already has farmers; not adding demo data. Use --force to add anyway.');
  process.exit(0);
}
const names = ['Ramesh Yadav', 'Suresh Patel', 'Mahesh Singh', 'Ganesh Pawar', 'Sunita Devi', 'Rajesh Kumar', 'Anil Jadhav', 'Lakshmi Bai',
  'Prakash Gowda', 'Vijay Chauhan', 'Kamla Devi', 'Santosh Reddy', 'Manoj Verma', 'Geeta Patil', 'Dinesh Thakur', 'Raju Naik',
  'Savitri Devi', 'Mohan Lal', 'Shankar Rao', 'Pooja Sharma', 'Bhagwan Das', 'Hari Om', 'Radha Kumari', 'Ashok Mane', 'Kisan Lal'];
const villages = ['Rampur', 'Sitapur', 'Govindpur', 'Nandgaon'];
const today = new Date();
const iso = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return iso(d); };

await q(`INSERT INTO rate_charts(name, milk_type, effective_from, method, fat_rate, snf_rate, base_rate, min_fat, min_snf)
  VALUES ('Cow standard', 'cow', $1, 'formula', 5.5, 1.5, 0, 3.0, 7.5),
         ('Buffalo standard', 'buffalo', $1, 'formula', 6.5, 1.5, 0, 5.0, 8.0)`, [daysAgo(60)]);

for (let i = 0; i < names.length; i++) {
  const type = i % 5 === 0 ? 'buffalo' : 'cow';
  await q('INSERT INTO farmers(code, name, village, phone, milk_type) VALUES ($1,$2,$3,$4,$5)',
    [i + 1, names[i], villages[i % 4], '98' + String(76543210 + i * 1111).slice(0, 8), type]);
}
const { rows: farmers } = await q('SELECT * FROM farmers');
const r = (a, b) => Math.round((a + Math.random() * (b - a)) * 10) / 10;
for (let d = 25; d >= 0; d--) {
  for (const shift of ['M', 'E']) {
    if (d === 0 && shift === 'E') continue;
    for (const f of farmers) {
      if (Math.random() < 0.08) continue;
      const mt = f.milk_type === 'buffalo' ? 'buffalo' : 'cow';
      const fat = mt === 'cow' ? r(3.6, 4.8) : r(6.0, 7.8);
      const snf = r(8.2, 8.9);
      const qty = r(2, 12);
      const { rate } = await computeRate(mt, daysAgo(d), fat, snf);
      await q('INSERT INTO collections(farmer_id,date,shift,milk_type,qty,fat,snf,rate,amount) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [f.id, daysAgo(d), shift, mt, qty, fat, snf, rate, amountFor(qty, rate)]);
    }
    if (d > 0) await q("INSERT INTO sales(date, shift, buyer, milk_type, qty, fat, snf, rate, amount, received) VALUES ($1,$2,'District Dairy Plant','mixed',$3,4.6,8.5,42,$4,$4)",
      [daysAgo(d), shift, 150, 150 * 42]);
  }
}
await q("INSERT INTO feed_items(name, unit, sale_price) VALUES ('Cattle feed 50 kg', 'bag', 1250), ('Mineral mixture 1 kg', 'pack', 140), ('Cotton seed cake 50 kg', 'bag', 1800)");
await q(`INSERT INTO feed_purchases(item_id, date, qty, cost, supplier) VALUES (1,$1,60,66000,'Agro Traders'),(2,$1,40,4800,'Agro Traders'),(3,$1,20,32000,'Agro Traders')`, [daysAgo(28)]);
for (let i = 0; i < 30; i++) {
  const f = farmers[i % farmers.length];
  const item = 1 + (i % 3);
  const price = [1250, 140, 1800][item - 1];
  await q('INSERT INTO feed_issues(farmer_id,item_id,date,qty,rate,amount) VALUES ($1,$2,$3,1,$4,$4)', [f.id, item, daysAgo(i % 20), price]);
}
await q('INSERT INTO advances(farmer_id,date,amount,note) VALUES ($1,$2,2000,$3)', [farmers[2].id, daysAgo(12), 'Medical']);
await q("INSERT INTO cattle(tag,name,species,breed,status,dob) VALUES ('C-01','Gauri','cow','HF','milking','2021-03-10'),('C-02','Lakshmi','cow','Jersey','pregnant','2020-07-22'),('B-01','Kali','buffalo','Murrah','milking','2019-11-02'),('C-03',NULL,'cow','Gir','heifer','2024-09-15')");
await q(`INSERT INTO cattle_events(cattle_id,date,kind,details,next_due,cost) VALUES
  (1,$1,'vaccination','FMD',$2,150),(2,$3,'insemination','HF semen',$4,300),(3,$5,'deworming',NULL,$6,80)`,
  [daysAgo(170), daysAgo(-10), daysAgo(19), daysAgo(-2), daysAgo(85), daysAgo(-5)]);
await q("INSERT INTO expenses(date,category,amount,note) VALUES ($1,'Salary',12000,'Collection staff'),($2,'Electricity',2300,NULL)", [daysAgo(9), daysAgo(4)]);
console.log('Demo data added.');
await pool.end();

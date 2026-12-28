import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL ||= 'mysql://dairy:dairy@localhost:3306/dairy_test';
const { pool, migrate, ensureFarms, closeAll, rootConnection, MASTER_DB } = await import('../src/db.js');
const ROOT_PW = process.env.MYSQL_ROOT_PASSWORD;
const { createApp } = await import('../src/app.js');
const { rateFromChart } = await import('../src/rates.js');

let server, base, token, staffToken;
const call = async (method, path, body, tk = token) => {
  const r = await fetch(base + path, {
    method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tk}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  return { status: r.status, data };
};

before(async () => {
  const [tables] = await pool.query('SHOW TABLES');
  const names = tables.map((t) => '`' + Object.values(t)[0] + '`');
  if (names.length) await pool.query(`SET FOREIGN_KEY_CHECKS=0; DROP TABLE ${names.join(',')}; SET FOREIGN_KEY_CHECKS=1;`);
  if (ROOT_PW) {
    // Remove farm databases left from earlier runs.
    const root = await rootConnection(ROOT_PW);
    const [dbs] = await root.query('SHOW DATABASES LIKE ?', [MASTER_DB.replace(/_/g, '\\_') + '\\_%']);
    for (const d of dbs) await root.query('DROP DATABASE `' + Object.values(d)[0] + '`');
    await root.end();
  }
  if (process.env.API_BASE) {
    base = process.env.API_BASE; // test another server (e.g. the PHP version)
  } else {
    await migrate();
    await ensureFarms();
    server = createApp().listen(0);
    base = `http://localhost:${server.address().port}/api`;
  }
  token = (await call('POST', '/login', { username: 'admin', password: 'admin123' })).data.token;
  await call('POST', '/users', { name: 'Ravi', username: 'ravi', password: 'pw1234', role: 'staff' });
  staffToken = (await call('POST', '/login', { username: 'ravi', password: 'pw1234' })).data.token;
});
after(async () => { server?.close(); await closeAll(); });

test('rate chart maths', () => {
  const formula = { method: 'formula', fat_rate: 6, snf_rate: 2, base_rate: 0 };
  assert.equal(rateFromChart(formula, [], 4.5, 8.5), 44);
  const matrix = { method: 'matrix' };
  const entries = [{ fat: 3.5, snf: 8.0, rate: 30 }, { fat: 4.0, snf: 8.0, rate: 33 }, { fat: 4.0, snf: 8.5, rate: 35 }];
  assert.equal(rateFromChart(matrix, entries, 4.2, 8.6), 35);
  assert.equal(rateFromChart(matrix, entries, 4.2, 8.2), 33);
  assert.equal(rateFromChart(matrix, entries, 3.0, 8.2), 0);
  assert.equal(rateFromChart({ ...formula, min_fat: 3 }, [], 2.5, 8.5), 0);
});

test('full cycle: collection, feed, advance, bill, payment', async () => {
  const f = (await call('POST', '/farmers', { code: 1, name: 'Suresh', village: 'Rampur', milk_type: 'cow' })).data;
  assert.equal((await call('POST', '/farmers', { code: 1, name: 'Dup' })).status, 400);

  // No chart yet -> clear error
  const noChart = await call('POST', '/collections', { farmer_id: f.id, date: '2026-12-01', shift: 'M', milk_type: 'cow', qty: 5, fat: 4.5, snf: 8.5 });
  assert.equal(noChart.status, 400);

  assert.equal((await call('POST', '/rate-charts', { name: 'x', milk_type: 'cow', effective_from: '2026-01-01', method: 'formula', fat_rate: 6, snf_rate: 2 }, staffToken)).status, 403);
  await call('POST', '/rate-charts', { name: 'Cow Dec', milk_type: 'cow', effective_from: '2026-12-01', method: 'formula', fat_rate: 6, snf_rate: 2 });

  const c1 = await call('POST', '/collections', { farmer_id: f.id, date: '2026-12-01', shift: 'M', milk_type: 'cow', qty: 5, fat: 4.5, snf: 8.5 }, staffToken);
  assert.equal(c1.status, 201);
  assert.equal(c1.data.rate, 44);
  assert.equal(c1.data.amount, 220);
  const dup = await call('POST', '/collections', { farmer_id: f.id, date: '2026-12-01', shift: 'M', milk_type: 'cow', qty: 5, fat: 4.5, snf: 8.5 });
  assert.equal(dup.status, 409);
  await call('POST', '/collections', { farmer_id: f.id, date: '2026-12-01', shift: 'E', milk_type: 'cow', qty: 4, fat: 4.0, snf: 8.0 }); // 40*4=160

  const item = (await call('POST', '/feed/items', { name: 'Cattle feed 50kg', unit: 'bag', sale_price: 1200 })).data;
  await call('POST', '/feed/purchases', { item_id: item.id, date: '2026-12-01', qty: 10, cost: 10000 });
  await call('POST', '/feed/issues', { farmer_id: f.id, item_id: item.id, date: '2026-12-02', qty: 0.25 }, staffToken); // 300
  const stock = (await call('GET', '/feed/stock')).data;
  assert.equal(stock[0].stock, 9.75);

  await call('POST', '/advances', { farmer_id: f.id, date: '2026-12-03', amount: 50 });

  await call('POST', '/bills/generate', { from: '2026-12-01', to: '2026-12-10' });
  const bill = (await call('GET', '/bills?from=2026-12-01&to=2026-12-10')).data[0];
  assert.equal(bill.milk_amount, 380);
  assert.equal(bill.feed_amount, 300);
  assert.equal(bill.closing_balance, 30);

  const paid = await call('POST', '/bills/pay-all', { from: '2026-12-01', to: '2026-12-10', date: '2026-12-11' });
  assert.equal(paid.data.paid, 1);
  const st = (await call('GET', `/farmers/${f.id}/statement?from=2026-12-01&to=2026-12-31`)).data;
  assert.equal(st.opening, 0);
  assert.equal(st.closing, 0);
  assert.equal(st.lines.length, 5);

  const rep = (await call('GET', '/reports/farmers?from=2026-12-01&to=2026-12-10')).data[0];
  assert.equal(rep.qty, 9);
  const sum = (await call('GET', '/reports/summary?from=2026-12-01&to=2026-12-31')).data;
  assert.equal(sum.collected.amount, 380);
  assert.equal((await call('GET', '/reports/summary?from=2026-12-01&to=2026-12-31', null, staffToken)).status, 403);
});

test('10-day farmer report', async () => {
  const r = (await call('GET', '/reports/period?from=2026-12-01&to=2026-12-10')).data;
  assert.equal(r.dates.length, 10);
  assert.equal(r.dates[9], '2026-12-10');
  const f = r.rows.find((x) => x.milk_amount === 380);
  assert.ok(f, 'farmer with milk in period');
  assert.deepEqual(f.days['2026-12-01'], { qty: 9, amount: 380 });
  assert.equal(f.feed_amount, 300);
  assert.equal(f.advance_amount, 50);
  assert.equal(f.net, 30);
  const csv = await fetch(`${base}/reports/period?from=2026-12-01&to=2026-12-10&format=csv&token=${token}`).then((x) => x.text());
  assert.match(csv, /code,name,01\/12,02\/12/);
  assert.match(csv, /,380,/);
  assert.equal((await call('GET', '/reports/period?from=2026-12-10&to=2026-12-01')).status, 400);
});

test('farmer import', async () => {
  const farmers = [
    { code: 101, name: 'Import One', village: 'Mirjapur', aadhaar: '123412341234', bank_name: 'SBI', ifsc: 'SBIN0002014', category: 'obc', account_holder: 'Import One', bank_branch: 'Basudevpur' },
    { code: 102, name: 'Import Two' },
    { code: 101, name: 'Duplicate in list' },
    { name: 'No code' },
  ];
  assert.equal((await call('POST', '/farmers/import', { farmers }, staffToken)).status, 403);
  const r = (await call('POST', '/farmers/import', { farmers })).data;
  assert.deepEqual(r, { added: 2, updated: 0, skipped: 2 });
  const again = (await call('POST', '/farmers/import', { farmers: [{ code: 102, name: 'Import Two', phone: '9999999999' }], update_existing: true })).data;
  assert.equal(again.updated, 1);
  const f = (await call('GET', '/farmers/by-code/101')).data;
  assert.equal(f.aadhaar, '123412341234');
  assert.equal(f.bank_name, 'SBI');
  assert.equal((await call('GET', '/farmers/by-code/102')).data.phone, '9999999999');
});

test('farmer name in Odia is saved next to the English name', async () => {
  const f = (await call('GET', '/farmers/by-code/101')).data;
  assert.equal(f.name_or, null);
  const r = (await call('POST', '/farmers/import', { farmers: [{ code: 101, name: f.name, name_or: 'ସୁନୀତା' }], update_existing: true })).data;
  assert.equal(r.updated, 1);
  const g = (await call('GET', '/farmers/by-code/101')).data;
  assert.equal(g.name, f.name);
  assert.equal(g.name_or, 'ସୁନୀତା');
  assert.equal(g.phone, f.phone);
  assert.ok((await call('GET', `/farmers?search=${encodeURIComponent('ସୁନୀ')}`)).data.some((x) => x.code === 101));
  assert.ok('name_or' in (await call('GET', '/reports/farmers?from=2026-12-01&to=2026-12-10')).data[0]);
  assert.equal((await call('PUT', `/farmers/${f.id}`, { name_or: '' })).data.name_or, null);
});

test('farmer category and bank details', async () => {
  const f = (await call('GET', '/farmers/by-code/101')).data;
  assert.equal(f.category, 'OBC');
  assert.equal(f.bank_branch, 'Basudevpur');
  assert.equal((await call('PUT', `/farmers/${f.id}`, { category: 'general', account_holder: 'Holder' })).data.category, 'Gen');
  assert.equal((await call('PUT', `/farmers/${f.id}`, { category: 'sebc' })).data.category, 'SEBC');
  assert.equal((await call('PUT', `/farmers/${f.id}`, { category: 'XYZ' })).status, 400);
  const g = (await call('PUT', `/farmers/${f.id}`, { category: '' })).data;
  assert.equal(g.category, null);
  assert.equal(g.account_holder, 'Holder');
});

test('milk cans and farmer photo', async () => {
  const f = (await call('GET', '/farmers/by-code/101')).data;
  assert.equal((await call('POST', '/cans', { name: 'C1', capacity: 40 }, staffToken)).status, 403);
  const c1 = (await call('POST', '/cans', { name: 'C1', capacity: 40 })).data;
  assert.equal((await call('POST', '/cans', { name: 'C1', capacity: 20 })).status, 409);
  assert.equal((await call('POST', '/cans', { name: 'C2', capacity: 0 })).status, 400);
  assert.equal((await call('PUT', `/cans/${c1.id}`, { capacity: 50 })).data.capacity, 50);
  const e = await call('POST', '/collections', { farmer_id: f.id, date: '2026-12-11', shift: 'M', milk_type: 'cow', qty: 6, fat: 4.5, snf: 8.5, can_id: c1.id }, staffToken);
  assert.equal(e.status, 201);
  assert.equal(e.data.can_id, c1.id);
  let cans = (await call('GET', '/cans?date=2026-12-11&shift=M')).data;
  assert.equal(cans[0].filled, 6);
  assert.equal(cans[0].capacity, 50);
  assert.equal((await call('GET', '/cans?date=2026-12-11&shift=E')).data[0].filled, 0);
  assert.equal((await call('GET', '/collections?date=2026-12-11')).data[0].can_name, 'C1');
  await call('DELETE', `/cans/${c1.id}`);
  assert.equal((await call('GET', '/cans')).data.length, 0);
  assert.equal((await call('GET', '/collections?date=2026-12-11')).data[0].can_id, null);

  // 1x1 PNG
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  assert.equal((await call('POST', `/farmers/${f.id}/photo`, { data: 'nope' })).status, 400);
  assert.equal((await call('POST', `/farmers/${f.id}/photo`, { data: png })).status, 200);
  const r = await fetch(`${base}/farmers/${f.id}/photo?token=${token}`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type').split(';')[0], 'image/png');
  assert.equal(Buffer.from(await r.arrayBuffer()).subarray(1, 4).toString(), 'PNG');
  assert.ok((await call('GET', `/farmers/${f.id}`)).data.photo_v > 0);
  await call('DELETE', `/farmers/${f.id}/photo`);
  assert.equal((await call('GET', `/farmers/${f.id}`)).data.photo_v, null);
});

test('cattle events and reminders', async () => {
  const cow = (await call('POST', '/cattle', { tag: 'C-01', name: 'Gauri', species: 'cow', breed: 'HF' })).data;
  const d = new Date(); d.setDate(d.getDate() - 20);
  await call('POST', `/cattle/${cow.id}/events`, { date: d.toISOString().slice(0, 10), kind: 'insemination' });
  const rem = (await call('GET', '/cattle/reminders')).data;
  assert.equal(rem.length, 1);
  await call('POST', `/cattle/${cow.id}/events`, { date: '2026-12-05', kind: 'calving' });
  assert.equal((await call('GET', `/cattle/${cow.id}`)).data.status, 'milking');
});

test('many farms: each farm sees only its own data', { skip: !ROOT_PW && 'set MYSQL_ROOT_PASSWORD' }, async () => {
  const list = await call('GET', '/farms');
  assert.equal(list.status, 200);
  assert.equal(list.data[0].code, 'main');
  assert.equal((await call('GET', '/farms', null, staffToken)).status, 403);
  const farm = { code: 'T2', name: 'Farm Two', owner_username: 'o2', owner_password: 'pass2' };
  assert.equal((await call('POST', '/farms', { ...farm, code: 'main' })).status, 400);
  let made = await call('POST', '/farms', farm);
  if (made.status === 400 && made.data.error.startsWith('NEEDS_ROOT')) made = await call('POST', '/farms', { ...farm, mysql_root_password: ROOT_PW });
  assert.equal(made.status, 201, JSON.stringify(made.data));
  assert.equal(made.data.code, 't2');
  assert.equal((await call('POST', '/farms', farm)).status, 400); // code used

  // Farm 2's login only works with its farm code.
  assert.equal((await call('POST', '/login', { username: 'o2', password: 'pass2' })).status, 401);
  assert.equal((await call('POST', '/login', { farm: 'nofarm', username: 'o2', password: 'pass2' })).status, 401);
  const l2 = await call('POST', '/login', { farm: 't2', username: 'o2', password: 'pass2' });
  assert.equal(l2.status, 200);
  assert.equal(l2.data.farm.name, 'Farm Two');
  assert.equal(l2.data.user.super, false);
  const t2 = l2.data.token;
  assert.equal((await call('POST', '/login', { farm: 't2', username: 'admin', password: 'admin123' })).status, 401);

  // Nothing from the main farm is visible in farm 2, and the other way round.
  const mainFarmers = (await call('GET', '/farmers')).data;
  assert.ok(mainFarmers.length > 0);
  assert.deepEqual((await call('GET', '/farmers', null, t2)).data, []);
  assert.deepEqual((await call('GET', '/collections?date=2026-12-01', null, t2)).data, []);
  assert.equal((await call('GET', '/settings', null, t2)).data.centre_name, 'Farm Two');
  assert.equal((await call('GET', '/farmers/' + mainFarmers[0].id, null, t2)).status, 404);
  const f2 = await call('POST', '/farmers', { code: 901, name: 'Only In Farm Two' }, t2);
  assert.equal(f2.status, 201);
  assert.ok(!(await call('GET', '/farmers')).data.some((f) => f.name === 'Only In Farm Two'));
  assert.equal((await call('GET', '/farms', null, t2)).status, 403);
  assert.equal((await call('GET', '/users', null, t2)).data.length, 1);

  // Counts, switch off, password reset.
  const row = (await call('GET', '/farms')).data.find((f) => f.code === 't2');
  assert.equal(row.farmers, 1);
  assert.equal((await call('PUT', '/farms/1', { active: false })).status, 400);
  assert.equal((await call('PUT', `/farms/${row.id}`, { active: false })).status, 200);
  assert.equal((await call('GET', '/farmers', null, t2)).status, 401);
  assert.equal((await call('POST', '/login', { farm: 't2', username: 'o2', password: 'pass2' })).status, 401);
  assert.equal((await call('PUT', `/farms/${row.id}`, { active: true, reset_username: 'o2', reset_password: 'newpw' })).status, 200);
  assert.equal((await call('POST', '/login', { farm: 't2', username: 'o2', password: 'newpw' })).status, 200);
});

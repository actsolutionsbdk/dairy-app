<?php
// All API endpoints. Same paths and JSON as the original Node.js server.
declare(strict_types=1);

// ======================= Login, settings, users =======================
// Open /api/health in a browser to check the installation.
route('GET', '/health', function () {
    $checks = [
        'php_version' => PHP_VERSION,
        'php_ok' => version_compare(PHP_VERSION, '7.4', '>='),
        'pdo_mysql' => extension_loaded('pdo_mysql'),
        'config_php' => is_file(dirname(__DIR__) . '/config.php'),
        'database' => false,
    ];
    if ($checks['pdo_mysql'] && $checks['config_php']) {
        try { db()->query('SELECT 1'); $checks['database'] = true; }
        catch (Throwable $e) { $checks['database_error'] = $e->getMessage(); }
    }
    $checks['ok'] = $checks['php_ok'] && $checks['pdo_mysql'] && $checks['config_php'] && $checks['database'];
    if (!$checks['config_php']) $checks['next_step'] = 'Open /setup.php to finish setup';
    return ok($checks);
});

route('POST', '/login', function () {
    $b = body();
    $code = strtolower(trim((string)($b['farm'] ?? '')));
    $farm = farm_by('code', $code === '' ? 'main' : $code);
    if (!$farm) throw new HttpError(401, 'No farm with this code');
    enter_farm($farm);
    $u = q1('SELECT * FROM users WHERE username=$1 AND active', [strtolower(trim((string)($b['username'] ?? '')))]);
    if (!$u || !password_verify((string)($b['password'] ?? ''), $u['password_hash'])) throw new HttpError(401, 'Wrong username or password');
    $super = (int)$farm['id'] === 1 && !empty($u['is_super']);
    return ok(['token' => sign_token($u), 'user' => ['id' => $u['id'], 'name' => $u['name'], 'role' => $u['role'], 'username' => $u['username'], 'super' => $super],
        'farm' => ['id' => (int)$farm['id'], 'code' => $farm['code'], 'name' => $farm['name']]]);
});

// ======================= Farms (main administrator only) =======================
function farm_code(string $c): string {
    $c = strtolower(trim($c));
    if (!preg_match('/^[a-z0-9]{2,20}$/', $c)) throw new HttpError(400, 'Farm code: 2 to 20 letters or numbers, no spaces');
    return $c;
}

route('GET', '/farms', function () {
    super_only();
    $farms = q('SELECT id, code, name, db_name, active, created_at FROM farms ORDER BY id')['rows'];
    foreach ($farms as &$f) {
        try {
            $db = '`' . str_replace('`', '', $f['db_name']) . '`';
            $f['farmers'] = (int)q1("SELECT count(*) AS n FROM $db.farmers WHERE active")['n'];
            $f['users'] = (int)q1("SELECT count(*) AS n FROM $db.users WHERE active")['n'];
            $f['last_entry'] = q1("SELECT max(date) AS d FROM $db.collections")['d'];
        } catch (Throwable $e) { $f['farmers'] = null; }
        unset($f['db_name']);
    }
    return ok($farms);
});

route('POST', '/farms', function () {
    super_only();
    $b = body();
    need($b, ['code', 'name', 'owner_username', 'owner_password']);
    $code = farm_code((string)$b['code']);
    if ($code === 'main' || farm_by('code', $code)) throw new HttpError(400, 'This farm code is already used');
    if (strlen((string)$b['owner_password']) < 4) throw new HttpError(400, 'Owner password must be at least 4 characters');
    $dbName = master_db() . '_' . $code;
    try {
        db()->exec("CREATE DATABASE IF NOT EXISTS `$dbName` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    } catch (PDOException $e) {
        $root = (string)($b['mysql_root_password'] ?? '');
        if ($root === '') throw new HttpError(400, 'NEEDS_ROOT: The app is not yet allowed to make new databases. Enter the MySQL root password once (the same one used in setup).');
        grant_farm_databases($root, $dbName);
    }
    $farmerCount = 0;
    use_db($dbName);
    try {
        create_schema();
        q('INSERT INTO settings(`key`,value) VALUES ($1,$2) ON DUPLICATE KEY UPDATE value=VALUES(value)', ['centre_name', json_encode((string)$b['name'])]);
        if (!q1('SELECT id FROM users WHERE username=$1', [strtolower(trim((string)$b['owner_username']))]))
            insert('users', ['name' => trim((string)($b['owner_name'] ?? '')) ?: 'Owner', 'username' => strtolower(trim((string)$b['owner_username'])),
                'role' => 'owner', 'password_hash' => password_hash((string)$b['owner_password'], PASSWORD_BCRYPT)]);
    } finally {
        use_db(master_db());
    }
    $f = insert('farms', ['code' => $code, 'name' => trim((string)$b['name']), 'db_name' => $dbName]);
    unset($f['db_name']);
    return ok($f, 201);
});

// With the MySQL root password: create the database and let the app's MySQL user manage all farm databases.
function grant_farm_databases(string $rootPw, string $dbName): void {
    $c = config();
    try {
        $root = new PDO("mysql:host={$c['db_host']};port={$c['db_port']};charset=utf8mb4", 'root', $rootPw,
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    } catch (PDOException $e) {
        throw new HttpError(400, 'NEEDS_ROOT: MySQL root password is not correct.');
    }
    $root->exec("CREATE DATABASE IF NOT EXISTS `$dbName` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $pattern = str_replace('_', '\\_', master_db()) . '\\_%';
    $hosts = $root->prepare('SELECT host FROM mysql.user WHERE user=?');
    $hosts->execute([$c['db_user']]);
    foreach ($hosts->fetchAll(PDO::FETCH_COLUMN) as $h) {
        $root->exec("GRANT ALL PRIVILEGES ON `$pattern`.* TO " . $root->quote($c['db_user']) . '@' . $root->quote($h));
    }
    $root->exec('FLUSH PRIVILEGES');
}

route('PUT', '/farms/:id', function ($p) {
    super_only();
    $f = q1('SELECT * FROM farms WHERE id=$1', [$p['id']]);
    if (!$f) throw new HttpError(404, 'Not found');
    $b = body();
    $data = [];
    if (isset($b['name']) && trim((string)$b['name']) !== '') $data['name'] = trim((string)$b['name']);
    if (array_key_exists('active', $b)) {
        if ((int)$f['id'] === 1 && !$b['active']) throw new HttpError(400, 'The main farm cannot be switched off');
        $data['active'] = (bool)$b['active'];
    }
    if ($data) update_row('farms', $p['id'], $data);
    // Reset a farm user's password (for an owner who forgot it).
    if (!empty($b['reset_username']) && !empty($b['reset_password'])) {
        if (strlen((string)$b['reset_password']) < 4) throw new HttpError(400, 'Password must be at least 4 characters');
        use_db($f['db_name']);
        try {
            $n = q('UPDATE users SET password_hash=$1, active=TRUE WHERE username=$2', [password_hash((string)$b['reset_password'], PASSWORD_BCRYPT), strtolower(trim((string)$b['reset_username']))])['rowCount'];
        } finally { use_db(master_db()); }
        if (!$n) throw new HttpError(400, 'No user with this username in that farm');
    }
    $f = q1('SELECT id, code, name, active, created_at FROM farms WHERE id=$1', [$p['id']]);
    return ok($f);
});

route('GET', '/me', fn() => ok(current_user()));

route('GET', '/settings', function () {
    $out = [];
    foreach (q('SELECT `key`, value FROM settings')['rows'] as $r) $out[$r['key']] = json_decode($r['value'], true);
    return ok((object)$out);
});

route('PUT', '/settings', function () {
    owner_only();
    foreach (body() as $k => $v) q('INSERT INTO settings(`key`,value) VALUES ($1,$2) ON DUPLICATE KEY UPDATE value=VALUES(value)', [$k, json_encode($v)]);
    return ok(['ok' => true]);
});

route('GET', '/users', function () {
    owner_only();
    return ok(q('SELECT id, name, username, role, active, created_at FROM users ORDER BY id')['rows']);
});

route('POST', '/users', function () {
    owner_only();
    $b = body();
    need($b, ['name', 'username', 'password', 'role']);
    try {
        $u = insert('users', ['name' => $b['name'], 'username' => strtolower(trim($b['username'])), 'role' => $b['role'],
            'password_hash' => password_hash($b['password'], PASSWORD_BCRYPT)]);
    } catch (HttpError $e) {
        if ($e->dbDuplicate) throw new HttpError(400, 'This username is already used');
        throw $e;
    }
    unset($u['password_hash']);
    return ok($u, 201);
});

route('PUT', '/users/:id', function ($p) {
    owner_only();
    $b = body();
    $data = pick($b, ['name', 'role', 'active']);
    if (!empty($b['password'])) $data['password_hash'] = password_hash($b['password'], PASSWORD_BCRYPT);
    $u = update_row('users', $p['id'], $data);
    unset($u['password_hash']);
    return ok($u);
});

route('POST', '/me/password', function () {
    $b = body();
    need($b, ['old_password', 'new_password']);
    $row = q1('SELECT password_hash FROM users WHERE id=$1', [current_user()['id']]);
    if (!$row || !password_verify($b['old_password'], $row['password_hash'])) throw new HttpError(400, 'Old password is wrong');
    q('UPDATE users SET password_hash=$1 WHERE id=$2', [password_hash($b['new_password'], PASSWORD_BCRYPT), current_user()['id']]);
    return ok(['ok' => true]);
});

// Generic list/create/update/delete for simple tables.
function simple_crud(string $path, string $table, array $fields, array $opt = []): void {
    $required = $opt['required'] ?? [];
    $order = $opt['order'] ?? 'id DESC';
    $ownerWrite = $opt['ownerWrite'] ?? false;
    $filters = $opt['filters'] ?? [];
    $before = $opt['before'] ?? null;
    route('GET', $path, function () use ($table, $order, $filters) {
        $where = []; $params = [];
        foreach ($filters as $param => $sql) {
            if (!empty($_GET[$param])) { $params[] = $_GET[$param]; $where[] = str_replace('?', '$' . count($params), $sql); }
        }
        return ok(q("SELECT * FROM $table " . ($where ? 'WHERE ' . implode(' AND ', $where) : '') . " ORDER BY $order LIMIT 2000", $params)['rows']);
    });
    route('POST', $path, function () use ($table, $fields, $required, $ownerWrite, $before) {
        if ($ownerWrite) owner_only();
        $b = $before ? $before(body()) : body();
        need($b, $required);
        return ok(insert($table, pick($b, $fields)), 201);
    });
    route('PUT', "$path/:id", function ($p) use ($table, $fields, $ownerWrite, $before) {
        if ($ownerWrite) owner_only();
        $b = $before ? $before(body()) : body();
        return ok(update_row($table, $p['id'], pick($b, $fields)));
    });
    route('DELETE', "$path/:id", function ($p) use ($table, $ownerWrite) {
        if ($ownerWrite) owner_only();
        return ok(remove_row($table, $p['id']));
    });
}

// Builds "WHERE a AND b" from ?param=value filters.
function filters(array $map): array {
    $where = []; $params = [];
    foreach ($map as $param => $sql) {
        if (isset($_GET[$param]) && $_GET[$param] !== '') { $params[] = $_GET[$param]; $where[] = str_replace('?', '$' . count($params), $sql); }
    }
    return [$where ? 'WHERE ' . implode(' AND ', $where) : '', $params];
}

// ======================= Ledger =======================
function ledger_totals(int $farmerId, string $from, string $to): array {
    return q1('SELECT
      COALESCE((SELECT sum(amount) FROM collections WHERE farmer_id=$1 AND date BETWEEN $2 AND $3),0) AS milk_amount,
      COALESCE((SELECT sum(qty) FROM collections WHERE farmer_id=$1 AND date BETWEEN $2 AND $3),0) AS milk_qty,
      COALESCE((SELECT sum(amount) FROM feed_issues WHERE farmer_id=$1 AND date BETWEEN $2 AND $3),0) AS feed_amount,
      COALESCE((SELECT sum(amount) FROM advances WHERE farmer_id=$1 AND date BETWEEN $2 AND $3),0) AS advance_amount,
      COALESCE((SELECT sum(amount) FROM payments WHERE farmer_id=$1 AND date BETWEEN $2 AND $3),0) AS paid', [$farmerId, $from, $to]);
}

function balance_as_of(int $farmerId, string $date): float {
    $f = q1('SELECT opening_balance FROM farmers WHERE id=$1', [$farmerId]);
    if (!$f) return 0.0;
    $t = ledger_totals($farmerId, '1900-01-01', $date);
    return round2($f['opening_balance'] + $t['milk_amount'] - $t['feed_amount'] - $t['advance_amount'] - $t['paid']);
}

function make_bill(int $farmerId, string $from, string $to): array {
    $opening = balance_as_of($farmerId, day_before($from));
    $t = ledger_totals($farmerId, $from, $to);
    $closing = round2($opening + $t['milk_amount'] - $t['feed_amount'] - $t['advance_amount'] - $t['paid']);
    q('INSERT INTO bills(farmer_id, period_from, period_to, milk_qty, milk_amount, feed_amount, advance_amount, paid_in_period, opening_balance, closing_balance)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON DUPLICATE KEY UPDATE milk_qty=VALUES(milk_qty), milk_amount=VALUES(milk_amount), feed_amount=VALUES(feed_amount),
         advance_amount=VALUES(advance_amount), paid_in_period=VALUES(paid_in_period),
         opening_balance=VALUES(opening_balance), closing_balance=VALUES(closing_balance), created_at=now()',
      [$farmerId, $from, $to, $t['milk_qty'], $t['milk_amount'], $t['feed_amount'], $t['advance_amount'], $t['paid'], $opening, $closing]);
    return q1('SELECT * FROM bills WHERE farmer_id=$1 AND period_from=$2 AND period_to=$3', [$farmerId, $from, $to]);
}

// ======================= Farmers =======================
const FARMER_FIELDS = ['code', 'name', 'name_or', 'father_name', 'village', 'address', 'phone', 'milk_type', 'bank_account', 'bank_name', 'ifsc', 'upi', 'aadhaar', 'category', 'account_holder', 'bank_branch', 'opening_balance', 'active'];
const CATEGORIES = ['Gen', 'OBC', 'SEBC', 'SC', 'ST'];
// Social category: accepts any spelling (gen, General, obc, ...) and stores Gen / OBC / SEBC / SC / ST.
function farmer_data(array $b): array {
    $d = pick($b, FARMER_FIELDS);
    if (array_key_exists('category', $d)) {
        $c = preg_replace('/[^A-Z]/', '', strtoupper(trim((string)($d['category'] ?? ''))));
        if ($c === '') $d['category'] = null;
        elseif (in_array($c, ['GEN', 'GENERAL', 'UR'], true)) $d['category'] = 'Gen';
        elseif (in_array($c, CATEGORIES, true)) $d['category'] = $c;
        else throw new HttpError(400, 'Category must be one of ' . implode(', ', CATEGORIES));
    }
    return $d;
}

route('GET', '/farmers', function () {
    $params = []; $where = 'TRUE';
    if (!empty($_GET['search'])) {
        $params = ['%' . $_GET['search'] . '%', is_numeric($_GET['search']) ? (int)$_GET['search'] : -1];
        $where .= ' AND (name LIKE $1 OR name_or LIKE $1 OR village LIKE $1 OR phone LIKE $1 OR code = $2)';
    }
    if (($_GET['active'] ?? '') !== 'all') $where .= ' AND active';
    $rows = q("SELECT f.*, (SELECT UNIX_TIMESTAMP(p.updated_at) FROM farmer_photos p WHERE p.farmer_id=f.id) AS photo_v FROM farmers f WHERE $where ORDER BY code", $params)['rows'];
    if (!empty($_GET['with_balance'])) foreach ($rows as &$f) $f['balance'] = balance_as_of($f['id'], today());
    return ok($rows);
});

route('GET', '/farmers/next-code', fn() => ok(['code' => (int)q1('SELECT COALESCE(max(code),0)+1 AS code FROM farmers')['code']]));

route('GET', '/farmers/by-code/:code', function ($p) {
    $f = q1('SELECT * FROM farmers WHERE code=$1', [$p['code']]);
    if (!$f) throw new HttpError(404, 'No farmer with this code');
    return ok($f);
});

route('GET', '/farmers/:id', function ($p) {
    $f = q1('SELECT f.*, (SELECT UNIX_TIMESTAMP(p.updated_at) FROM farmer_photos p WHERE p.farmer_id=f.id) AS photo_v FROM farmers f WHERE id=$1', [$p['id']]);
    if (!$f) throw new HttpError(404, 'Not found');
    $f['balance'] = balance_as_of($f['id'], today());
    return ok($f);
});

route('POST', '/farmers', function () {
    current_user();
    need(body(), ['code', 'name']);
    try {
        return ok(insert('farmers', farmer_data(body())), 201);
    } catch (HttpError $e) {
        if ($e->dbDuplicate) throw new HttpError(400, 'This farmer code is already used');
        throw $e;
    }
});

route('PUT', '/farmers/:id', function ($p) {
    $data = farmer_data(body());
    if (current_user()['role'] !== 'owner') unset($data['opening_balance']);
    return ok(update_row('farmers', $p['id'], $data));
});

route('DELETE', '/farmers/:id', function ($p) {
    owner_only();
    return ok(update_row('farmers', $p['id'], ['active' => false])); // keep history
});

// Bulk import: adds farmers whose code is new; with update_existing, fills in details of existing codes.
route('POST', '/farmers/import', function () {
    owner_only();
    $b = body();
    $list = is_array($b['farmers'] ?? null) ? $b['farmers'] : [];
    $counts = tx(function () use ($list, $b) {
        $c = ['added' => 0, 'updated' => 0, 'skipped' => 0];
        foreach ($list as $raw) {
            if (!is_array($raw)) { $c['skipped']++; continue; }
            $f = farmer_data($raw);
            if (empty($f['code']) || empty($f['name'])) { $c['skipped']++; continue; }
            $row = q1('SELECT id FROM farmers WHERE code=$1', [$f['code']]);
            if (!$row) { insert('farmers', $f); $c['added']++; }
            elseif (!empty($b['update_existing'])) {
                $data = array_filter($f, fn($v, $k) => $v !== null && $k !== 'code' && $k !== 'opening_balance', ARRAY_FILTER_USE_BOTH);
                if ($data) update_row('farmers', $row['id'], $data);
                $c['updated']++;
            } else $c['skipped']++;
        }
        return $c;
    });
    return ok($counts);
});

// ---------- Photos ----------
route('GET', '/farmers/:id/photo', function ($p) {
    $r = q1('SELECT mime, data FROM farmer_photos WHERE farmer_id=$1', [$p['id']]);
    if (!$r) throw new HttpError(404, 'No photo');
    header('Content-Type: ' . $r['mime']);
    header('Cache-Control: private, max-age=86400');
    echo $r['data'];
    return null;
});

route('POST', '/farmers/:id/photo', function ($p) {
    if (!preg_match('#^data:(image/(?:jpeg|png|webp));base64,(.+)$#s', (string)(body()['data'] ?? ''), $m)) throw new HttpError(400, 'Please choose a JPG or PNG photo');
    $bin = base64_decode($m[2], true);
    if ($bin === false) throw new HttpError(400, 'Please choose a JPG or PNG photo');
    if (strlen($bin) > 1.5 * 1024 * 1024) throw new HttpError(400, 'Photo is too large');
    $st = db()->prepare('REPLACE INTO farmer_photos(farmer_id, mime, data) VALUES (?,?,?)');
    $st->bindValue(1, (int)$p['id'], PDO::PARAM_INT);
    $st->bindValue(2, $m[1]);
    $st->bindValue(3, $bin, PDO::PARAM_LOB);
    try { $st->execute(); } catch (PDOException $e) { throw map_db_error($e); }
    return ok(['ok' => true]);
});

route('DELETE', '/farmers/:id/photo', function ($p) {
    q('DELETE FROM farmer_photos WHERE farmer_id=$1', [$p['id']]);
    return ok(['ok' => true]);
});


route('GET', '/farmers/:id/statement', function ($p) {
    need($_GET, ['from', 'to']);
    $id = (int)$p['id']; $from = $_GET['from']; $to = $_GET['to'];
    $opening = balance_as_of($id, day_before($from));
    $rows = q("SELECT * FROM (
        SELECT date, created_at, 'milk' AS kind,
          CONCAT(CASE shift WHEN 'M' THEN 'Morning' ELSE 'Evening' END, ' ', milk_type, ' ', qty*1e0, ' L, fat ', fat*1e0, ', SNF ', snf*1e0, ' @ ', rate*1e0) AS details,
          qty, amount AS credit, 0 AS debit FROM collections WHERE farmer_id=$1 AND date BETWEEN $2 AND $3
        UNION ALL
        SELECT fi.date, fi.created_at, 'feed', CONCAT(i.name, ' ', fi.qty*1e0, ' ', i.unit, ' @ ', fi.rate*1e0), fi.qty, 0, fi.amount
          FROM feed_issues fi JOIN feed_items i ON i.id=fi.item_id WHERE fi.farmer_id=$1 AND fi.date BETWEEN $2 AND $3
        UNION ALL
        SELECT date, created_at, 'advance', COALESCE(note,'Advance'), NULL, 0, amount FROM advances WHERE farmer_id=$1 AND date BETWEEN $2 AND $3
        UNION ALL
        SELECT date, created_at, 'payment', CONCAT(mode, COALESCE(CONCAT(' ', reference),'')), NULL, 0, amount FROM payments WHERE farmer_id=$1 AND date BETWEEN $2 AND $3
      ) t ORDER BY date, created_at", [$id, $from, $to])['rows'];
    $bal = $opening;
    foreach ($rows as &$r) {
        $r['credit'] = (float)$r['credit']; $r['debit'] = (float)$r['debit'];
        $r['qty'] = $r['qty'] === null ? null : (float)$r['qty'];
        $bal = round2($bal + $r['credit'] - $r['debit']);
        $r['balance'] = $bal;
    }
    return ok(['opening' => $opening, 'closing' => $bal, 'lines' => $rows]);
});

// ======================= Rates =======================
function active_chart(string $milkType, string $date): ?array {
    return q1('SELECT * FROM rate_charts WHERE milk_type=$1 AND effective_from <= $2 ORDER BY effective_from DESC, id DESC LIMIT 1', [$milkType, $date]);
}

function rate_from_chart(?array $chart, array $entries, float $fat, float $snf): ?float {
    if (!$chart) return null;
    if ($chart['min_fat'] !== null && $fat < $chart['min_fat']) return 0.0;
    if ($chart['min_snf'] !== null && $snf < $chart['min_snf']) return 0.0;
    if ($chart['method'] === 'formula') {
        return round2(($chart['base_rate'] ?? 0) + $fat * ($chart['fat_rate'] ?? 0) + $snf * ($chart['snf_rate'] ?? 0));
    }
    $best = null;
    foreach ($entries as $e) {
        if ($e['fat'] <= $fat + 1e-9 && $e['snf'] <= $snf + 1e-9) {
            if (!$best || $e['fat'] > $best['fat'] || ($e['fat'] == $best['fat'] && $e['snf'] > $best['snf'])) $best = $e;
        }
    }
    return $best ? (float)$best['rate'] : 0.0;
}

function compute_rate(string $milkType, string $date, float $fat, float $snf): array {
    $chart = active_chart($milkType, $date);
    if (!$chart) return [null, null];
    $entries = $chart['method'] === 'matrix' ? q('SELECT fat, snf, rate FROM rate_chart_entries WHERE chart_id=$1', [$chart['id']])['rows'] : [];
    return [rate_from_chart($chart, $entries, $fat, $snf), $chart];
}

const CHART_FIELDS = ['name', 'milk_type', 'effective_from', 'method', 'fat_rate', 'snf_rate', 'base_rate', 'min_fat', 'min_snf'];

route('GET', '/rate-charts', fn() => ok(q('SELECT c.*, (SELECT count(*) FROM rate_chart_entries e WHERE e.chart_id=c.id) AS entry_count FROM rate_charts c ORDER BY milk_type, effective_from DESC')['rows']));

route('GET', '/rate-charts/:id', function ($p) {
    $c = q1('SELECT * FROM rate_charts WHERE id=$1', [$p['id']]);
    if (!$c) throw new HttpError(404, 'Not found');
    $c['entries'] = q('SELECT fat, snf, rate FROM rate_chart_entries WHERE chart_id=$1 ORDER BY fat, snf', [$p['id']])['rows'];
    return ok($c);
});

function save_entries(int $chartId, $entries): void {
    if (!is_array($entries)) return;
    q('DELETE FROM rate_chart_entries WHERE chart_id=$1', [$chartId]);
    foreach ($entries as $e) {
        if (($e['fat'] ?? '') === '' || ($e['snf'] ?? '') === '' || ($e['rate'] ?? '') === '' || $e['rate'] === null) continue;
        q('INSERT INTO rate_chart_entries(chart_id, fat, snf, rate) VALUES ($1,$2,$3,$4) ON DUPLICATE KEY UPDATE rate=VALUES(rate)', [$chartId, $e['fat'], $e['snf'], $e['rate']]);
    }
}

route('POST', '/rate-charts', function () {
    owner_only();
    need(body(), ['name', 'milk_type', 'effective_from', 'method']);
    return ok(tx(function () {
        $c = insert('rate_charts', pick(body(), CHART_FIELDS));
        save_entries($c['id'], body()['entries'] ?? null);
        return $c;
    }), 201);
});

route('PUT', '/rate-charts/:id', function ($p) {
    owner_only();
    return ok(tx(function () use ($p) {
        $c = update_row('rate_charts', $p['id'], pick(body(), CHART_FIELDS));
        save_entries($c['id'], body()['entries'] ?? null);
        return $c;
    }));
});

route('DELETE', '/rate-charts/:id', function ($p) { owner_only(); return ok(remove_row('rate_charts', $p['id'])); });

route('GET', '/rate', function () {
    current_user();
    need($_GET, ['milk_type', 'fat', 'snf']);
    [$rate, $chart] = compute_rate($_GET['milk_type'], $_GET['date'] ?? today(), (float)$_GET['fat'], (float)$_GET['snf']);
    return ok(['rate' => $rate, 'chart' => $chart ? ['id' => $chart['id'], 'name' => $chart['name']] : null]);
});

// ======================= Milk cans =======================
function can_data(array $b): array {
    $name = trim((string)($b['name'] ?? ''));
    if ($name === '') throw new HttpError(400, 'Give the can a name or number');
    $cap = (float)($b['capacity'] ?? 0);
    if (!($cap > 0) || $cap > 10000) throw new HttpError(400, 'Can size (litres) must be more than 0');
    return ['name' => $name, 'capacity' => $cap, 'active' => !isset($b['active']) || $b['active'] ? 1 : 0, 'note' => ($b['note'] ?? '') ?: null];
}

route('GET', '/cans', function () {
    current_user();
    $date = $_GET['date'] ?? today();
    $shift = $_GET['shift'] ?? '';
    $params = [$date];
    $sf = '';
    if ($shift !== '') { $params[] = $shift; $sf = ' AND shift=$2'; }
    return ok(q("SELECT k.*, COALESCE(c.filled,0) AS filled, COALESCE(c.entries,0) AS entries FROM cans k
      LEFT JOIN (SELECT can_id, sum(qty) AS filled, count(*) AS entries FROM collections WHERE date=$1$sf AND can_id IS NOT NULL GROUP BY can_id) c ON c.can_id=k.id
      ORDER BY k.active DESC, k.name", $params)['rows']);
});

route('POST', '/cans', function () {
    owner_only();
    try { return ok(insert('cans', can_data(body())), 201); }
    catch (HttpError $e) { if ($e->dbDuplicate) throw new HttpError(409, 'A can with this name already exists'); throw $e; }
});

route('PUT', '/cans/:id', function ($p) {
    owner_only();
    $old = q1('SELECT * FROM cans WHERE id=$1', [$p['id']]);
    if (!$old) throw new HttpError(404, 'Not found');
    try { return ok(update_row('cans', $p['id'], can_data(array_merge($old, body())))); }
    catch (HttpError $e) { if ($e->dbDuplicate) throw new HttpError(409, 'A can with this name already exists'); throw $e; }
});

route('DELETE', '/cans/:id', function ($p) {
    owner_only();
    q('UPDATE collections SET can_id=NULL WHERE can_id=$1', [$p['id']]);
    return ok(remove_row('cans', $p['id']));
});

// ======================= Milk collection =======================
function build_collection(array $b, array $user): array {
    need($b, ['farmer_id', 'date', 'shift', 'milk_type', 'qty', 'fat', 'snf']);
    $qty = (float)$b['qty']; $fat = (float)$b['fat']; $snf = (float)$b['snf'];
    if (!($qty > 0)) throw new HttpError(400, 'Quantity must be more than 0');
    if ($fat < 0 || $fat > 15 || $snf < 0 || $snf > 15) throw new HttpError(400, 'Fat/SNF look wrong');
    $rate = (isset($b['rate']) && $b['rate'] !== '' && $user['role'] === 'owner') ? (float)$b['rate'] : null;
    if ($rate === null) {
        [$rate] = compute_rate($b['milk_type'], $b['date'], $fat, $snf);
        if ($rate === null) throw new HttpError(400, "No rate chart for {$b['milk_type']} milk. Add one under Rate chart.");
    }
    return ['farmer_id' => $b['farmer_id'], 'date' => $b['date'], 'shift' => $b['shift'], 'milk_type' => $b['milk_type'],
        'qty' => $qty, 'fat' => $fat, 'snf' => $snf, 'clr' => $b['clr'] ?? null, 'rate' => $rate, 'amount' => round2($qty * $rate),
        'source' => $b['source'] ?? 'manual', 'entered_by' => $user['id'],
        'can_id' => (isset($b['can_id']) && $b['can_id'] !== '' && $b['can_id'] !== null) ? (int)$b['can_id'] : null];
}

route('GET', '/collections', function () {
    current_user();
    [$where, $params] = filters(['date' => 'c.date = ?', 'from' => 'c.date >= ?', 'to' => 'c.date <= ?', 'shift' => 'c.shift = ?', 'farmer_id' => 'c.farmer_id = ?']);
    return ok(q("SELECT c.*, f.code AS farmer_code, f.name AS farmer_name, f.name_or, k.name AS can_name FROM collections c JOIN farmers f ON f.id=c.farmer_id LEFT JOIN cans k ON k.id=c.can_id
      $where ORDER BY c.date DESC, c.shift, c.created_at DESC LIMIT 5000", $params)['rows']);
});

route('POST', '/collections', function () {
    $data = build_collection(body(), current_user());
    try {
        return ok(insert('collections', $data), 201);
    } catch (HttpError $e) {
        if ($e->dbDuplicate) throw new HttpError(409, 'Milk for this farmer, shift and milk type is already entered. Edit that entry instead.');
        throw $e;
    }
});

route('PUT', '/collections/:id', function ($p) {
    $user = current_user();
    $old = q1('SELECT * FROM collections WHERE id=$1', [$p['id']]);
    if (!$old) throw new HttpError(404, 'Not found');
    if ($user['role'] !== 'owner' && $old['date'] !== today()) throw new HttpError(403, "Staff can only edit today's entries");
    $data = build_collection(array_merge($old, ['rate' => null], body()), $user);
    unset($data['entered_by']);
    return ok(update_row('collections', $p['id'], $data));
});

route('DELETE', '/collections/:id', function ($p) { owner_only(); return ok(remove_row('collections', $p['id'])); });

$withAmount = function (array $b): array {
    if (!empty($b['qty']) && !empty($b['rate']) && (!isset($b['amount']) || $b['amount'] === '')) $b['amount'] = round2((float)$b['qty'] * (float)$b['rate']);
    return $b;
};
simple_crud('/sales', 'sales', ['date', 'shift', 'buyer', 'milk_type', 'qty', 'fat', 'snf', 'rate', 'amount', 'received', 'note'], [
    'required' => ['date', 'buyer', 'qty', 'rate'], 'order' => 'date DESC, id DESC', 'ownerWrite' => true,
    'filters' => ['from' => 'date >= ?', 'to' => 'date <= ?'], 'before' => $withAmount,
]);
simple_crud('/expenses', 'expenses', ['date', 'category', 'amount', 'note'], [
    'required' => ['date', 'category', 'amount'], 'order' => 'date DESC, id DESC', 'ownerWrite' => true,
    'filters' => ['from' => 'date >= ?', 'to' => 'date <= ?'],
]);

// ======================= Cattle feed =======================
simple_crud('/feed/items', 'feed_items', ['name', 'unit', 'sale_price', 'active'], ['required' => ['name'], 'order' => 'name', 'ownerWrite' => true]);

route('GET', '/feed/stock', function () {
    current_user();
    $rows = q('SELECT i.*,
        COALESCE((SELECT sum(qty) FROM feed_purchases p WHERE p.item_id=i.id),0) AS purchased,
        COALESCE((SELECT sum(qty) FROM feed_issues s WHERE s.item_id=i.id),0) AS issued
      FROM feed_items i ORDER BY i.name')['rows'];
    foreach ($rows as &$r) $r['stock'] = round2($r['purchased'] - $r['issued']);
    return ok($rows);
});

route('GET', '/feed/purchases', fn() => ok(q('SELECT p.*, i.name AS item_name, i.unit FROM feed_purchases p JOIN feed_items i ON i.id=p.item_id ORDER BY p.date DESC, p.id DESC LIMIT 1000')['rows']));
route('POST', '/feed/purchases', function () {
    owner_only();
    need(body(), ['item_id', 'date', 'qty']);
    return ok(insert('feed_purchases', pick(body(), ['item_id', 'date', 'qty', 'cost', 'supplier', 'note'])), 201);
});
route('DELETE', '/feed/purchases/:id', function ($p) { owner_only(); return ok(remove_row('feed_purchases', $p['id'])); });

route('GET', '/feed/issues', function () {
    current_user();
    [$where, $params] = filters(['farmer_id' => 's.farmer_id = ?', 'from' => 's.date >= ?', 'to' => 's.date <= ?']);
    return ok(q("SELECT s.*, i.name AS item_name, i.unit, f.code AS farmer_code, f.name AS farmer_name, f.name_or
      FROM feed_issues s JOIN feed_items i ON i.id=s.item_id JOIN farmers f ON f.id=s.farmer_id
      $where ORDER BY s.date DESC, s.id DESC LIMIT 2000", $params)['rows']);
});

route('POST', '/feed/issues', function () {
    $b = body();
    need($b, ['farmer_id', 'item_id', 'date', 'qty']);
    $item = q1('SELECT * FROM feed_items WHERE id=$1', [$b['item_id']]);
    if (!$item) throw new HttpError(400, 'Unknown feed item');
    $rate = (isset($b['rate']) && $b['rate'] !== '') ? (float)$b['rate'] : (float)$item['sale_price'];
    $qty = (float)$b['qty'];
    return ok(insert('feed_issues', ['farmer_id' => $b['farmer_id'], 'item_id' => $item['id'], 'date' => $b['date'], 'qty' => $qty,
        'rate' => $rate, 'amount' => round2($qty * $rate), 'note' => ($b['note'] ?? '') ?: null, 'entered_by' => current_user()['id']]), 201);
});
route('DELETE', '/feed/issues/:id', function ($p) { owner_only(); return ok(remove_row('feed_issues', $p['id'])); });

// ======================= Advances & payments =======================
foreach ([['/advances', 'advances', ['farmer_id', 'date', 'amount', 'note']],
          ['/payments', 'payments', ['farmer_id', 'date', 'amount', 'mode', 'reference', 'bill_id']]] as [$path, $table, $fields]) {
    route('GET', $path, function () use ($table) {
        current_user();
        [$where, $params] = filters(['farmer_id' => 'x.farmer_id = ?', 'from' => 'x.date >= ?', 'to' => 'x.date <= ?']);
        return ok(q("SELECT x.*, f.code AS farmer_code, f.name AS farmer_name, f.name_or FROM $table x JOIN farmers f ON f.id=x.farmer_id
          $where ORDER BY x.date DESC, x.id DESC LIMIT 2000", $params)['rows']);
    });
    route('POST', $path, function () use ($table, $fields) {
        owner_only();
        need(body(), ['farmer_id', 'date', 'amount']);
        return ok(insert($table, pick(body(), $fields)), 201);
    });
    route('DELETE', "$path/:id", function ($p) use ($table) { owner_only(); return ok(remove_row($table, $p['id'])); });
}

// ======================= Bills =======================
route('POST', '/bills/generate', function () {
    owner_only();
    $b = body();
    need($b, ['from', 'to']);
    if ($b['from'] > $b['to']) throw new HttpError(400, 'From date is after To date');
    $n = tx(function () use ($b) {
        $rows = q('SELECT id FROM farmers f WHERE active OR EXISTS (SELECT 1 FROM collections c WHERE c.farmer_id=f.id AND c.date BETWEEN $1 AND $2) ORDER BY code', [$b['from'], $b['to']])['rows'];
        foreach ($rows as $f) make_bill((int)$f['id'], $b['from'], $b['to']);
        return count($rows);
    });
    return ok(['count' => $n]);
});

route('GET', '/bills', function () {
    current_user();
    [$where, $params] = filters(['from' => 'b.period_from = ?', 'to' => 'b.period_to = ?', 'farmer_id' => 'b.farmer_id = ?']);
    return ok(q("SELECT b.*, f.code AS farmer_code, f.name AS farmer_name, f.name_or, f.village, f.phone, f.bank_account, f.ifsc, f.upi,
        COALESCE((SELECT sum(amount) FROM payments p WHERE p.bill_id=b.id),0) AS paid_against
      FROM bills b JOIN farmers f ON f.id=b.farmer_id $where ORDER BY b.period_to DESC, f.code LIMIT 3000", $params)['rows']);
});

route('GET', '/bill-periods', fn() => ok(q('SELECT period_from, period_to, count(*) AS farmers, sum(closing_balance) AS total FROM bills GROUP BY period_from, period_to ORDER BY period_to DESC LIMIT 100')['rows']));

route('POST', '/bills/pay-all', function () {
    owner_only();
    $b = body();
    need($b, ['from', 'to', 'date']);
    $n = tx(function () use ($b) {
        $rows = q('SELECT b.* FROM bills b WHERE period_from=$1 AND period_to=$2 AND closing_balance > 0
          AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.bill_id=b.id)', [$b['from'], $b['to']])['rows'];
        foreach ($rows as $bill) {
            q('INSERT INTO payments(farmer_id, date, amount, mode, reference, bill_id) VALUES ($1,$2,$3,$4,$5,$6)',
              [$bill['farmer_id'], $b['date'], $bill['closing_balance'], $b['mode'] ?? 'bank', ($b['reference'] ?? '') ?: null, $bill['id']]);
        }
        return count($rows);
    });
    return ok(['paid' => $n]);
});

// ======================= My cattle =======================
const CATTLE_FIELDS = ['tag', 'name', 'species', 'breed', 'sex', 'dob', 'status', 'mother_id', 'purchase_date', 'purchase_price', 'notes'];
const EVENT_FIELDS = ['date', 'kind', 'qty', 'details', 'cost', 'next_due'];

route('GET', '/cattle', function () {
    current_user();
    return ok(q("SELECT c.*,
        (SELECT avg(qty) FROM cattle_events e WHERE e.cattle_id=c.id AND kind='yield' AND date > CURDATE() - INTERVAL 7 DAY) AS avg_yield_7d,
        (SELECT max(date) FROM cattle_events e WHERE e.cattle_id=c.id AND kind='insemination') AS last_insemination,
        (SELECT max(date) FROM cattle_events e WHERE e.cattle_id=c.id AND kind='calving') AS last_calving
      FROM cattle c ORDER BY (status IN ('sold','dead')), tag")['rows']);
});

route('GET', '/cattle/reminders', function () {
    current_user();
    $days = (int)($_GET['days'] ?? 0) ?: 14;
    return ok(q("SELECT e.*, c.tag, c.name AS cattle_name FROM cattle_events e JOIN cattle c ON c.id=e.cattle_id
      WHERE e.next_due IS NOT NULL AND e.next_due <= CURDATE() + INTERVAL $days DAY AND c.status NOT IN ('sold','dead')
        AND NOT EXISTS (SELECT 1 FROM cattle_events l WHERE l.cattle_id=e.cattle_id AND l.kind=e.kind AND l.date >= e.next_due - INTERVAL 3 DAY AND l.id <> e.id AND l.date > e.date)
      ORDER BY e.next_due")['rows']);
});

route('GET', '/cattle/:id', function ($p) {
    current_user();
    $c = q1('SELECT * FROM cattle WHERE id=$1', [$p['id']]);
    if (!$c) throw new HttpError(404, 'Not found');
    $c['events'] = q('SELECT * FROM cattle_events WHERE cattle_id=$1 ORDER BY date DESC, id DESC', [$p['id']])['rows'];
    return ok($c);
});

route('POST', '/cattle', function () {
    current_user();
    need(body(), ['tag', 'species']);
    try {
        return ok(insert('cattle', pick(body(), CATTLE_FIELDS)), 201);
    } catch (HttpError $e) {
        if ($e->dbDuplicate) throw new HttpError(400, 'This tag number is already used');
        throw $e;
    }
});
route('PUT', '/cattle/:id', function ($p) { current_user(); return ok(update_row('cattle', $p['id'], pick(body(), CATTLE_FIELDS))); });
route('DELETE', '/cattle/:id', function ($p) { current_user(); return ok(remove_row('cattle', $p['id'])); });

route('POST', '/cattle/:id/events', function ($p) {
    current_user();
    need(body(), ['date', 'kind']);
    $data = pick(body(), EVENT_FIELDS);
    $data['cattle_id'] = (int)$p['id'];
    $next = ['insemination' => 21, 'deworming' => 90, 'vaccination' => 180];
    if (empty($data['next_due']) && isset($next[$data['kind']])) {
        $data['next_due'] = gmdate('Y-m-d', strtotime($data['date'] . ' 00:00:00 UTC') + $next[$data['kind']] * 86400);
    }
    $ev = insert('cattle_events', $data);
    $status = ['calving' => 'milking', 'dry_off' => 'dry'][$data['kind']] ?? null;
    if ($status) q('UPDATE cattle SET status=$1 WHERE id=$2', [$status, $p['id']]);
    if ($data['kind'] === 'pregnancy_check' && preg_match('/positive|yes|confirmed/i', (string)($data['details'] ?? '')))
        q("UPDATE cattle SET status='pregnant' WHERE id=$1", [$p['id']]);
    return ok($ev, 201);
});
route('DELETE', '/cattle-events/:id', function ($p) { current_user(); return ok(remove_row('cattle_events', $p['id'])); });

route('POST', '/cattle-yields', function () {
    current_user();
    need(body(), ['date', 'yields']);
    $n = 0;
    foreach (body()['yields'] as $y) {
        if (!((float)($y['qty'] ?? 0) > 0)) continue;
        $shift = $y['shift'] ?? '';
        q("DELETE FROM cattle_events WHERE cattle_id=$1 AND date=$2 AND kind='yield' AND COALESCE(details,'')=$3", [$y['cattle_id'], body()['date'], $shift]);
        q("INSERT INTO cattle_events(cattle_id, date, kind, qty, details) VALUES ($1,$2,'yield',$3,$4)", [$y['cattle_id'], body()['date'], (float)$y['qty'], $shift]);
        $n++;
    }
    return ok(['saved' => $n]);
});

// ======================= Reports =======================
function send_csv(string $name, array $rows): array {
    header('Content-Type: text/csv; charset=utf-8');
    header("Content-Disposition: attachment; filename=\"$name.csv\"");
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF");
    if ($rows) {
        fputcsv($out, array_keys($rows[0]), ',', '"', '');
        foreach ($rows as $r) fputcsv($out, array_values($r), ',', '"', '');
    }
    fclose($out);
    return [];
}
function csv_or_json(string $name, array $rows) {
    if (($_GET['format'] ?? '') === 'csv') { send_csv($name, $rows); return null; }
    return ok($rows);
}

route('GET', '/reports/dashboard', function () {
    current_user();
    $d = $_GET['date'] ?? today();
    return ok([
        'date' => $d,
        'shifts' => q('SELECT shift, milk_type, count(*) AS entries, sum(qty) AS qty, sum(amount) AS amount,
            round(sum(qty*fat)/NULLIF(sum(qty),0),2) AS avg_fat, round(sum(qty*snf)/NULLIF(sum(qty),0),2) AS avg_snf
          FROM collections WHERE date=$1 GROUP BY shift, milk_type ORDER BY shift DESC, milk_type', [$d])['rows'],
        'last30' => q('SELECT date, sum(qty) AS qty, sum(amount) AS amount FROM collections
          WHERE date > CAST($1 AS DATE) - INTERVAL 30 DAY AND date <= $1 GROUP BY date ORDER BY date', [$d])['rows'],
        'feed' => q('SELECT i.name, i.unit, COALESCE((SELECT sum(qty) FROM feed_purchases p WHERE p.item_id=i.id),0)
            - COALESCE((SELECT sum(qty) FROM feed_issues s WHERE s.item_id=i.id),0) AS stock FROM feed_items i WHERE active ORDER BY name')['rows'],
        'reminders_due' => (int)q1("SELECT count(*) AS n FROM cattle_events e JOIN cattle c ON c.id=e.cattle_id
          WHERE next_due <= CURDATE() + INTERVAL 7 DAY AND next_due >= CURDATE() - INTERVAL 30 DAY AND c.status NOT IN ('sold','dead')")['n'],
        'farmers' => q1('SELECT count(*) AS active, (SELECT count(DISTINCT farmer_id) FROM collections WHERE date=$1) AS supplied_today FROM farmers WHERE active', [$d]),
    ]);
});

route('GET', '/reports/daily', function () {
    current_user();
    $d = $_GET['date'] ?? today();
    $params = [$d]; $extra = '';
    if (!empty($_GET['shift'])) { $params[] = $_GET['shift']; $extra = ' AND c.shift=$2'; }
    $nameOr = ($_GET['format'] ?? '') === 'csv' ? '' : 'f.name_or,'; // the Excel file keeps its columns
    $rows = q("SELECT f.code, f.name, $nameOr c.shift, c.milk_type, c.qty, c.fat, c.snf, c.rate, c.amount
      FROM collections c JOIN farmers f ON f.id=c.farmer_id WHERE c.date=$1 $extra ORDER BY c.shift DESC, f.code", $params)['rows'];
    return csv_or_json("milk-$d", $rows);
});

route('GET', '/reports/farmers', function () {
    current_user();
    need($_GET, ['from', 'to']);
    $nameOr = ($_GET['format'] ?? '') === 'csv' ? '' : 'f.name_or,';
    $rows = q('SELECT f.code, f.name, ' . $nameOr . ' f.village,
        COALESCE(c.days,0) AS days, COALESCE(c.qty,0) AS qty, c.avg_fat, c.avg_snf, COALESCE(c.amount,0) AS milk_amount,
        COALESCE(fi.amount,0) AS feed_amount, COALESCE(a.amount,0) AS advance_amount, COALESCE(p.amount,0) AS paid
      FROM farmers f
      LEFT JOIN (SELECT farmer_id, count(DISTINCT date) AS days, sum(qty) AS qty, sum(amount) AS amount,
                   round(sum(qty*fat)/NULLIF(sum(qty),0),2) AS avg_fat, round(sum(qty*snf)/NULLIF(sum(qty),0),2) AS avg_snf
                 FROM collections WHERE date BETWEEN $1 AND $2 GROUP BY farmer_id) c ON c.farmer_id=f.id
      LEFT JOIN (SELECT farmer_id, sum(amount) AS amount FROM feed_issues WHERE date BETWEEN $1 AND $2 GROUP BY farmer_id) fi ON fi.farmer_id=f.id
      LEFT JOIN (SELECT farmer_id, sum(amount) AS amount FROM advances WHERE date BETWEEN $1 AND $2 GROUP BY farmer_id) a ON a.farmer_id=f.id
      LEFT JOIN (SELECT farmer_id, sum(amount) AS amount FROM payments WHERE date BETWEEN $1 AND $2 GROUP BY farmer_id) p ON p.farmer_id=f.id
      WHERE f.active OR c.qty IS NOT NULL ORDER BY f.code', [$_GET['from'], $_GET['to']])['rows'];
    return csv_or_json("farmers-{$_GET['from']}-to-{$_GET['to']}", $rows);
});

// 10-day (or any short period) register: every farmer, milk per day, totals, deductions and net amount.
route('GET', '/reports/period', function () {
    current_user();
    need($_GET, ['from', 'to']);
    $from = $_GET['from'];
    $dates = [];
    $d = strtotime($from . ' 00:00:00 UTC'); $last = strtotime($_GET['to'] . ' 00:00:00 UTC');
    if ($d === false || $last === false) throw new HttpError(400, 'Choose a period of 1 to 31 days');
    for (; $d <= $last && count($dates) < 31; $d += 86400) $dates[] = gmdate('Y-m-d', $d);
    if (!$dates) throw new HttpError(400, 'Choose a period of 1 to 31 days');
    $end = end($dates);
    $rows = q('SELECT f.id AS farmer_id, f.code, f.name, f.name_or, f.village, f.account_holder, f.bank_name, f.bank_account, f.ifsc,
        COALESCE(c.qty,0) AS qty, c.avg_fat, c.avg_snf, COALESCE(c.amount,0) AS milk_amount,
        COALESCE(fi.amount,0) AS feed_amount, COALESCE(a.amount,0) AS advance_amount
      FROM farmers f
      LEFT JOIN (SELECT farmer_id, sum(qty) AS qty, sum(amount) AS amount,
                   round(sum(qty*fat)/NULLIF(sum(qty),0),2) AS avg_fat, round(sum(qty*snf)/NULLIF(sum(qty),0),2) AS avg_snf
                 FROM collections WHERE date BETWEEN $1 AND $2 GROUP BY farmer_id) c ON c.farmer_id=f.id
      LEFT JOIN (SELECT farmer_id, sum(amount) AS amount FROM feed_issues WHERE date BETWEEN $1 AND $2 GROUP BY farmer_id) fi ON fi.farmer_id=f.id
      LEFT JOIN (SELECT farmer_id, sum(amount) AS amount FROM advances WHERE date BETWEEN $1 AND $2 GROUP BY farmer_id) a ON a.farmer_id=f.id
      WHERE c.qty IS NOT NULL OR fi.amount IS NOT NULL OR a.amount IS NOT NULL OR f.active ORDER BY f.code', [$from, $end])['rows'];
    $byFarmer = [];
    foreach (q('SELECT farmer_id, date, sum(qty) AS qty, sum(amount) AS amount FROM collections WHERE date BETWEEN $1 AND $2 GROUP BY farmer_id, date', [$from, $end])['rows'] as $r)
        $byFarmer[$r['farmer_id']][$r['date']] = ['qty' => (float)$r['qty'], 'amount' => (float)$r['amount']];
    foreach ($rows as &$r) {
        $r['days'] = (object)($byFarmer[$r['farmer_id']] ?? []);
        $r['net'] = round($r['milk_amount'] - $r['feed_amount'] - $r['advance_amount'], 2);
    }
    unset($r);
    if (($_GET['format'] ?? '') === 'csv') {
        $flat = [];
        foreach ($rows as $r) {
            $o = ['code' => $r['code'], 'name' => $r['name']];
            foreach ($dates as $dt) $o[substr($dt, 8) . '/' . substr($dt, 5, 2)] = $byFarmer[$r['farmer_id']][$dt]['amount'] ?? '';
            $o += ['litres' => $r['qty'], 'avg_fat' => $r['avg_fat'], 'avg_snf' => $r['avg_snf'], 'milk_amount' => $r['milk_amount'],
                'feed' => $r['feed_amount'], 'advance' => $r['advance_amount'], 'net_amount' => $r['net'],
                'account_holder' => $r['account_holder'] ?: $r['name'], 'bank' => $r['bank_name'], 'account_no' => $r['bank_account'], 'ifsc' => $r['ifsc']];
            $flat[] = $o;
        }
        send_csv("10-day-$from-to-$end", $flat);
        return null;
    }
    return ok(['from' => $from, 'to' => $end, 'dates' => $dates, 'rows' => $rows]);
});

route('GET', '/reports/summary', function () {
    owner_only();
    need($_GET, ['from', 'to']);
    $p = [$_GET['from'], $_GET['to']];
    $collected = q1('SELECT COALESCE(sum(qty),0) AS qty, COALESCE(sum(amount),0) AS amount FROM collections WHERE date BETWEEN $1 AND $2', $p);
    $sold = q1('SELECT COALESCE(sum(qty),0) AS qty, COALESCE(sum(amount),0) AS amount, COALESCE(sum(received),0) AS received FROM sales WHERE date BETWEEN $1 AND $2', $p);
    $feedSold = q1('SELECT COALESCE(sum(amount),0) AS amount FROM feed_issues WHERE date BETWEEN $1 AND $2', $p)['amount'];
    $feedBought = q1('SELECT COALESCE(sum(cost),0) AS amount FROM feed_purchases WHERE date BETWEEN $1 AND $2', $p)['amount'];
    $expenses = q1('SELECT COALESCE(sum(amount),0) AS amount FROM expenses WHERE date BETWEEN $1 AND $2', $p)['amount'];
    $cattleCost = q1('SELECT COALESCE(sum(cost),0) AS amount FROM cattle_events WHERE date BETWEEN $1 AND $2', $p)['amount'];
    // Day-by-day collected vs sold (built in PHP so it also works on MySQL 5.7).
    $col = array_column(q('SELECT date, sum(qty) AS qty FROM collections WHERE date BETWEEN $1 AND $2 GROUP BY date', $p)['rows'], 'qty', 'date');
    $sal = array_column(q('SELECT date, sum(qty) AS qty FROM sales WHERE date BETWEEN $1 AND $2 GROUP BY date', $p)['rows'], 'qty', 'date');
    $byDay = [];
    for ($t = strtotime($p[0] . ' UTC'), $end = strtotime($p[1] . ' UTC'); $t <= $end && count($byDay) < 400; $t += 86400) {
        $d = gmdate('Y-m-d', $t);
        $byDay[] = ['date' => $d, 'collected_qty' => (float)($col[$d] ?? 0), 'sold_qty' => (float)($sal[$d] ?? 0)];
    }
    $expByCat = q('SELECT category, sum(amount) AS amount FROM expenses WHERE date BETWEEN $1 AND $2 GROUP BY category ORDER BY 2 DESC', $p)['rows'];
    $income = $sold['amount'] + $feedSold;
    $cost = $collected['amount'] + $feedBought + $expenses + $cattleCost;
    return ok([
        'collected' => $collected, 'sold' => $sold, 'feed_sales' => $feedSold, 'feed_purchases' => $feedBought,
        'expenses' => $expenses, 'cattle_costs' => $cattleCost, 'expenses_by_category' => $expByCat,
        'milk_gap_qty' => round2($collected['qty'] - $sold['qty']), 'profit' => round2($income - $cost), 'by_day' => $byDay,
    ]);
});

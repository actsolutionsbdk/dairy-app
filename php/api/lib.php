<?php
// Shared helpers: database, JSON responses, login tokens, small router.
declare(strict_types=1);

// PHP 7.4 support
if (!function_exists('str_starts_with')) {
    function str_starts_with($h, $n) { return strncmp((string)$h, (string)$n, strlen((string)$n)) === 0; }
}
if (!function_exists('str_ends_with')) {
    function str_ends_with($h, $n) { return $n === '' || substr((string)$h, -strlen((string)$n)) === (string)$n; }
}

class HttpError extends Exception {
    public int $status;
    public bool $dbDuplicate = false;
    public function __construct(int $status, string $message) {
        parent::__construct($message);
        $this->status = $status;
    }
}

function config(): array {
    static $cfg = null;
    if ($cfg === null) {
        $file = dirname(__DIR__) . '/config.php';
        if (!is_file($file)) throw new HttpError(503, 'App is not set up yet. Open /setup.php first.');
        $cfg = require $file;
    }
    return $cfg;
}

function db(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $c = config();
        $pdo = new PDO(
            "mysql:host={$c['db_host']};port={$c['db_port']};dbname={$c['db_name']};charset=utf8mb4",
            $c['db_user'], $c['db_pass'],
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
                PDO::ATTR_STRINGIFY_FETCHES => false,
            ]
        );
        $pdo->exec("SET time_zone = '+00:00'");
    }
    return $pdo;
}

// Queries use $1, $2 placeholders (a number may repeat), converted to "?".
// Returns ['rows' => [...], 'rowCount' => n, 'insertId' => id]. DECIMAL -> float, BOOLEAN -> bool.
function q(string $sql, array $params = []): array {
    $values = [];
    $sql = preg_replace_callback('/\$(\d+)/', function ($m) use ($params, &$values) {
        $v = $params[(int)$m[1] - 1] ?? null;
        $values[] = is_bool($v) ? ($v ? 1 : 0) : $v;
        return '?';
    }, $sql);
    try {
        $st = db()->prepare($sql);
        $st->execute($values);
    } catch (PDOException $e) {
        throw map_db_error($e);
    }
    if ($st->columnCount() === 0) {
        return ['rows' => [], 'rowCount' => $st->rowCount(), 'insertId' => (int)db()->lastInsertId()];
    }
    $casts = [];
    for ($i = 0; $i < $st->columnCount(); $i++) {
        $m = $st->getColumnMeta($i);
        $type = $m['native_type'] ?? '';
        if ($type === 'NEWDECIMAL' || $type === 'DOUBLE' || $type === 'FLOAT') $casts[$m['name']] = 'float';
        elseif ($type === 'TINY' && ($m['len'] ?? 0) === 1) $casts[$m['name']] = 'bool';
        elseif ($type === 'LONGLONG' || $type === 'LONG') $casts[$m['name']] = 'int';
    }
    $rows = $st->fetchAll();
    if ($casts) {
        foreach ($rows as &$r) {
            foreach ($casts as $k => $t) {
                if ($r[$k] === null) continue;
                $r[$k] = $t === 'float' ? (float)$r[$k] : ($t === 'bool' ? (bool)(int)$r[$k] : (int)$r[$k]);
            }
        }
        unset($r);
    }
    return ['rows' => $rows, 'rowCount' => count($rows)];
}

function q1(string $sql, array $params = []): ?array {
    return q($sql, $params)['rows'][0] ?? null;
}

function map_db_error(PDOException $e): Exception {
    $code = (int)($e->errorInfo[1] ?? 0);
    if ($code === 1062) { $x = new HttpError(409, 'This value is already used'); $x->dbDuplicate = true; return $x; }
    if ($code === 1451 || $code === 1452) return new HttpError(400, 'This record is linked to other entries and cannot be removed');
    if (in_array($code, [3819, 1292, 1366, 1264, 1048, 1265], true)) return new HttpError(400, 'Some values are not valid');
    return $e;
}

function tx(callable $fn) {
    db()->beginTransaction();
    try {
        $r = $fn();
        db()->commit();
        return $r;
    } catch (Throwable $e) {
        db()->rollBack();
        throw $e;
    }
}

// Tables and default settings for a new, empty database (the main farm or a new farm).
function create_schema(): void {
    run_schema_file();
    ensure_can_column();
    q('INSERT IGNORE INTO settings(`key`, value) VALUES ($1, $2)', ['schema_version', (string)SCHEMA_VERSION]);
    $defaults = ['centre_name' => 'My Dairy Collection Centre', 'centre_address' => '', 'centre_phone' => '',
        'payment_cycle_days' => 10, 'default_snf' => 8.5, 'sms_enabled' => false];
    foreach ($defaults as $k => $v) q('INSERT IGNORE INTO settings(`key`, value) VALUES ($1, $2)', [$k, json_encode($v)]);
}

// ---------- Many farms ----------
// Every farm has its own MySQL database, so one farm's users can never read another farm's data.
// The main database (config db_name) is farm 1 and also holds the list of farms.
function master_db(): string { return config()['db_name']; }

function use_db(string $name): void {
    static $current = null;
    if ($current === $name) return;
    db()->exec('USE `' . str_replace('`', '', $name) . '`');
    $current = $name;
}

function ensure_farms(): void {
    static $done = false;
    if ($done) return;
    $done = true;
    use_db(master_db());
    try { db()->query('SELECT 1 FROM farms LIMIT 1'); return; } catch (PDOException $e) { /* create below */ }
    db()->exec("CREATE TABLE IF NOT EXISTS farms (
      id INT AUTO_INCREMENT PRIMARY KEY, code VARCHAR(20) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL,
      db_name VARCHAR(64) NOT NULL UNIQUE, active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)");
    $s = q1("SELECT value FROM settings WHERE `key`='centre_name'");
    q("INSERT IGNORE INTO farms(id, code, name, db_name) VALUES (1, 'main', $1, $2)", [$s ? json_decode($s['value'], true) : 'Main farm', master_db()]);
    if (!q("SHOW COLUMNS FROM users LIKE 'is_super'")['rows']) db()->exec('ALTER TABLE users ADD COLUMN is_super BOOLEAN NOT NULL DEFAULT FALSE');
    if (!q1('SELECT id FROM users WHERE is_super')) q("UPDATE users SET is_super=TRUE WHERE id=(SELECT id FROM (SELECT min(id) AS id FROM users WHERE role='owner') x)");
}

function farm_by(string $col, $val): ?array {
    use_db(master_db());
    return q1("SELECT * FROM farms WHERE $col=\$1", [$val]);
}

// Switch this request to a farm's database (and upgrade it if the app was updated).
function enter_farm(array $farm): void {
    if (!$farm['active']) throw new HttpError(401, 'This farm is switched off. Ask the administrator.');
    use_db($farm['db_name']);
    $GLOBALS['FARM'] = $farm;
    if ($farm['db_name'] !== master_db()) migrate();
}

function current_farm(): array { return $GLOBALS['FARM'] ?? ['id' => 1, 'code' => 'main', 'name' => '', 'db_name' => master_db()]; }

function super_only(): void {
    $u = current_user();
    if (empty($u['super']) || (int)($u['farm'] ?? 1) !== 1) throw new HttpError(403, 'Only the main administrator can manage farms');
}

function migrate(): void {
    try {
        db()->query('SELECT 1 FROM users LIMIT 1');
        upgrade_schema();
        return; // already set up
    } catch (PDOException $e) {
        // tables missing: create them
    }
    create_schema();
    if ((int)q1('SELECT count(*) AS n FROM users')['n'] === 0) {
        $pw = config()['admin_password'] ?? 'admin123';
        q("INSERT INTO users(name, username, password_hash, role) VALUES ('Owner', 'admin', $1, 'owner')", [password_hash($pw, PASSWORD_BCRYPT)]);
    }
}

// ---------- JSON in/out ----------
function body(): array {
    static $b = null;
    if ($b === null) {
        $raw = file_get_contents('php://input');
        $b = $raw ? (json_decode($raw, true) ?: []) : [];
    }
    return $b;
}

function json_out($data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

function need(array $src, array $fields): void {
    $missing = array_filter($fields, fn($f) => !isset($src[$f]) || $src[$f] === '');
    if ($missing) throw new HttpError(400, 'Missing: ' . implode(', ', $missing));
}

function pick(array $src, array $fields): array {
    $out = [];
    foreach ($fields as $f) if (array_key_exists($f, $src)) $out[$f] = $src[$f] === '' ? null : $src[$f];
    return $out;
}

function insert(string $table, array $data): array {
    if (!$data) throw new HttpError(400, 'Nothing to save');
    $keys = array_keys($data);
    $ph = implode(',', array_map(fn($i) => '$' . ($i + 1), array_keys($keys)));
    $r = q("INSERT INTO $table(" . implode(',', $keys) . ") VALUES ($ph)", array_values($data));
    return q1("SELECT * FROM $table WHERE id=$1", [$r['insertId']]);
}

function update_row(string $table, $id, array $data): array {
    if (!$data) throw new HttpError(400, 'Nothing to save');
    $sets = [];
    $i = 1;
    foreach (array_keys($data) as $k) $sets[] = "$k=$" . $i++;
    q("UPDATE $table SET " . implode(',', $sets) . " WHERE id=$$i", [...array_values($data), $id]);
    $row = q1("SELECT * FROM $table WHERE id=$1", [$id]);
    if (!$row) throw new HttpError(404, 'Not found');
    return $row;
}

function remove_row(string $table, $id): array {
    if (q("DELETE FROM $table WHERE id=$1", [$id])['rowCount'] === 0) throw new HttpError(404, 'Not found');
    return ['ok' => true];
}

function round2(float $n): float { return round($n, 2); }
function today(): string { return gmdate('Y-m-d'); }
function day_before(string $d): string { return gmdate('Y-m-d', strtotime($d . ' 00:00:00 UTC') - 86400); }

// ---------- Login tokens (JWT, HS256) ----------
function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64u_dec(string $s): string { return base64_decode(strtr($s, '-_', '+/')); }

function sign_token(array $u): string {
    $head = b64u(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $farm = current_farm();
    $pay = b64u(json_encode(['id' => (int)$u['id'], 'name' => $u['name'], 'role' => $u['role'], 'farm' => (int)$farm['id'],
        'super' => (int)$farm['id'] === 1 && !empty($u['is_super']), 'exp' => time() + 30 * 86400]));
    $sig = b64u(hash_hmac('sha256', "$head.$pay", config()['jwt_secret'], true));
    return "$head.$pay.$sig";
}

function current_user(): array {
    static $user = null;
    if ($user) return $user;
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    $token = str_starts_with($h, 'Bearer ') ? substr($h, 7) : ($_SERVER['HTTP_X_TOKEN'] ?? ($_GET['token'] ?? ''));
    $parts = explode('.', (string)$token);
    if (count($parts) === 3) {
        [$head, $pay, $sig] = $parts;
        $ok = hash_equals(b64u(hash_hmac('sha256', "$head.$pay", config()['jwt_secret'], true)), $sig);
        $data = json_decode(b64u_dec($pay), true);
        if ($ok && $data && ($data['exp'] ?? 0) > time()) {
            $farm = farm_by('id', (int)($data['farm'] ?? 1));
            if (!$farm) throw new HttpError(401, 'Please log in again');
            enter_farm($farm);
            return $user = $data;
        }
    }
    throw new HttpError(401, 'Please log in again');
}

function owner_only(): void {
    if ((current_user()['role'] ?? '') !== 'owner') throw new HttpError(403, 'Only the owner can do this');
}

// ---------- Router ----------
$ROUTES = [];
function route(string $method, string $pattern, callable $fn): void {
    global $ROUTES;
    $re = '#^' . preg_replace('#:(\w+)#', '(?P<$1>[^/]+)', $pattern) . '$#';
    $ROUTES[] = [$method, $re, $fn];
}

function dispatch(string $method, string $path): void {
    global $ROUTES;
    foreach ($ROUTES as [$m, $re, $fn]) {
        if ($m === $method && preg_match($re, $path, $mm)) {
            $params = array_filter($mm, 'is_string', ARRAY_FILTER_USE_KEY);
            $res = $fn($params);
            if ($res !== null) json_out($res[0] ?? null, $res[1] ?? 200);
            return;
        }
    }
    throw new HttpError(404, 'Not found');
}

// Return [data, status] from route handlers.
function ok($data, int $status = 200): array { return [$data, $status]; }

const SCHEMA_VERSION = 5;

function run_schema_file(): void {
    $sql = file_get_contents(__DIR__ . '/schema.sql');
    $sql = preg_replace('/^\s*--.*$/m', '', $sql);
    foreach (array_filter(array_map('trim', explode(';', $sql))) as $stmt) db()->exec($stmt);
}

// Upgrades databases made by older versions of the app (only does work when the version changes).
function ensure_can_column(): void {
    if (!q("SHOW COLUMNS FROM collections LIKE 'can_id'")['rows']) db()->exec('ALTER TABLE collections ADD COLUMN can_id INT NULL');
}

function upgrade_schema(): void {
    $row = q1("SELECT value FROM settings WHERE `key`='schema_version'");
    if ($row && (int)json_decode($row['value']) >= SCHEMA_VERSION) return;
    run_schema_file(); // creates any new tables
    $have = array_column(q("SHOW COLUMNS FROM farmers")['rows'], 'Field');
    foreach (['bank_name' => 'VARCHAR(60)', 'aadhaar' => 'VARCHAR(20)', 'address' => 'VARCHAR(255)', 'category' => 'VARCHAR(10)', 'account_holder' => 'VARCHAR(100)', 'bank_branch' => 'VARCHAR(60)', 'name_or' => 'VARCHAR(100) CHARACTER SET utf8mb4'] as $col => $type) {
        if (!in_array($col, $have, true)) db()->exec("ALTER TABLE farmers ADD COLUMN $col $type");
    }
    ensure_can_column();
    q('INSERT INTO settings(`key`, value) VALUES ($1,$2) ON DUPLICATE KEY UPDATE value=VALUES(value)', ['schema_version', (string)SCHEMA_VERSION]);
}

<?php
// One-time installer: open https://your-site/setup.php in a browser.
// Creates the MySQL database "dairy", its own MySQL user, and config.php. Locks itself after use.
declare(strict_types=1);
$configFile = __DIR__ . '/config.php';
$done = is_file($configFile);
$error = '';
$manualConfig = '';

function h($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

if (!$done && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $host = trim($_POST['host'] ?? 'localhost') ?: 'localhost';
    $port = (int)($_POST['port'] ?? 3306) ?: 3306;
    $rootUser = trim($_POST['root_user'] ?? 'root') ?: 'root';
    $rootPass = (string)($_POST['root_pass'] ?? '');
    $adminPass = (string)($_POST['admin_pass'] ?? '');
    try {
        if (strlen($adminPass) < 6) throw new Exception('The app admin password must be at least 6 letters.');
        if (!extension_loaded('pdo_mysql')) throw new Exception('PHP extension pdo_mysql is not enabled. Enable it in php.ini (extension=pdo_mysql) and restart IIS.');
        $pdo = new PDO("mysql:host=$host;port=$port;charset=utf8mb4", $rootUser, $rootPass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $dbPass = bin2hex(random_bytes(12));
        $pdo->exec('CREATE DATABASE IF NOT EXISTS dairy CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
        $userHost = in_array($host, ['localhost', '127.0.0.1'], true) ? 'localhost' : '%';
        $pdo->exec("CREATE USER IF NOT EXISTS 'dairy'@'$userHost' IDENTIFIED BY '$dbPass'");
        $pdo->exec("ALTER USER 'dairy'@'$userHost' IDENTIFIED BY '$dbPass'");
        $pdo->exec("GRANT ALL PRIVILEGES ON dairy.* TO 'dairy'@'$userHost'");
        $cfg = [
            'db_host' => $host === 'localhost' ? '127.0.0.1' : $host,
            'db_port' => $port,
            'db_name' => 'dairy',
            'db_user' => 'dairy',
            'db_pass' => $dbPass,
            'jwt_secret' => bin2hex(random_bytes(32)),
            'admin_password' => $adminPass,
        ];
        if ($userHost === 'localhost' && $cfg['db_host'] === '127.0.0.1') {
            // 'dairy'@'localhost' may not match 127.0.0.1 TCP logins on some setups; allow both.
            $pdo->exec("CREATE USER IF NOT EXISTS 'dairy'@'127.0.0.1' IDENTIFIED BY '$dbPass'");
            $pdo->exec("ALTER USER 'dairy'@'127.0.0.1' IDENTIFIED BY '$dbPass'");
            $pdo->exec("GRANT ALL PRIVILEGES ON dairy.* TO 'dairy'@'127.0.0.1'");
        }
        $php = "<?php\n// Created by setup.php. Keep this file private.\nreturn " . var_export($cfg, true) . ";\n";
        if (@file_put_contents($configFile, $php) === false) {
            $manualConfig = $php;
        } else {
            require __DIR__ . '/api/lib.php';
            migrate();
            $done = true;
        }
    } catch (Throwable $e) {
        $error = $e->getMessage();
    }
}
?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dairy Centre setup</title>
<style>
body{font-family:system-ui,sans-serif;background:#f4f6f3;margin:0;padding:24px;color:#1d2622}
.card{background:#fff;max-width:480px;margin:auto;padding:24px;border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,.1)}
h1{font-size:22px;color:#1f6f4a;margin-top:0} label{display:block;margin:12px 0 4px;font-size:14px;color:#555}
input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:8px;font:inherit}
button,.btn{margin-top:18px;background:#1f6f4a;color:#fff;border:0;padding:12px 20px;border-radius:8px;font:inherit;text-decoration:none;display:inline-block}
.err{background:#fbe9e7;color:#c0392b;padding:10px;border-radius:8px;margin-top:12px}
.ok{background:#e3f1e9;color:#1f6f4a;padding:10px;border-radius:8px}
pre{background:#f6f6f6;padding:10px;overflow:auto;font-size:12px} small{color:#666}
</style></head><body><div class="card">
<h1>🥛 Dairy Centre setup</h1>
<?php if ($done): ?>
  <p class="ok">Setup is complete.</p>
  <p>Log in with username <b>admin</b> and the password you chose.</p>
  <a class="btn" href="./">Open the app</a>
<?php elseif ($manualConfig): ?>
  <p class="err">The database is ready, but this folder is read-only for the web server, so <b>config.php</b> could not be saved.</p>
  <p>Create a file named <b>config.php</b> in the app folder with exactly this text, then open the app:</p>
  <pre><?= h($manualConfig) ?></pre>
  <a class="btn" href="./">Open the app</a>
<?php else: ?>
  <p>This creates a new database called <b>dairy</b> in your MySQL. Your other databases are not touched.</p>
  <?php if ($error): ?><div class="err"><?= h($error) ?></div><?php endif; ?>
  <form method="post">
    <label>MySQL server</label><input name="host" value="<?= h($_POST['host'] ?? 'localhost') ?>">
    <label>MySQL port</label><input name="port" value="<?= h($_POST['port'] ?? '3306') ?>">
    <label>MySQL admin user</label><input name="root_user" value="<?= h($_POST['root_user'] ?? 'root') ?>">
    <label>MySQL admin password</label><input name="root_pass" type="password">
    <label>New password for the app login "admin"</label><input name="admin_pass" type="password" minlength="6" required>
    <small>At least 6 letters. You will use it to log in to the app.</small><br>
    <button>Set up</button>
  </form>
<?php endif; ?>
</div></body></html>

<?php
// API entry point. IIS (web.config) sends every /api/... request here.
declare(strict_types=1);
error_reporting(E_ALL);
ini_set('display_errors', '0');

// If PHP itself fails (missing extension, old version...), still answer in JSON with the reason.
register_shutdown_function(function () {
    $e = error_get_last();
    if ($e && in_array($e['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) {
        if (!headers_sent()) { http_response_code(500); header('Content-Type: application/json; charset=utf-8'); }
        echo json_encode(['error' => 'PHP error: ' . $e['message'] . ' (' . basename($e['file']) . ':' . $e['line'] . ')']);
    }
});

require __DIR__ . '/lib.php';
require __DIR__ . '/routes.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Token, X-HTTP-Method');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$pos = strpos($path, '/api/');
$path = $pos === false ? '/' : substr($path, $pos + 4);
$path = '/' . trim(rawurldecode($path), '/');
// Works without URL Rewrite too: api/index.php?r=/login
if (isset($_GET['r'])) $path = '/' . trim((string)$_GET['r'], '/');

try {
    if ($path !== '/health') {
        migrate();
        ensure_farms();
        if ($path !== '/login') current_user(); // every other endpoint needs a login
    }
    $method = $_SERVER['REQUEST_METHOD'];
    $override = strtoupper($_SERVER['HTTP_X_HTTP_METHOD'] ?? '');
    if ($method === 'POST' && in_array($override, ['PUT', 'DELETE'], true)) $method = $override;
    dispatch($method, $path);
} catch (HttpError $e) {
    json_out(['error' => $e->getMessage()], $e->status);
} catch (PDOException $e) {
    error_log('[dairy] ' . $e);
    json_out(['error' => 'Database error: ' . $e->getMessage()], 500);
} catch (Throwable $e) {
    error_log('[dairy] ' . $e);
    json_out(['error' => 'Server error: ' . $e->getMessage()], 500);
}

<?php
// API entry point. IIS (web.config) sends every /api/... request here.
declare(strict_types=1);
error_reporting(E_ALL);
ini_set('display_errors', '0');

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

try {
    if ($path !== '/health') {
        migrate();
        if ($path !== '/login') current_user(); // every other endpoint needs a login
    }
    $method = $_SERVER['REQUEST_METHOD'];
    $override = strtoupper($_SERVER['HTTP_X_HTTP_METHOD'] ?? '');
    if ($method === 'POST' && in_array($override, ['PUT', 'DELETE'], true)) $method = $override;
    dispatch($method, $path);
} catch (HttpError $e) {
    json_out(['error' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
    error_log('[dairy] ' . $e);
    json_out(['error' => 'Server error'], 500);
}

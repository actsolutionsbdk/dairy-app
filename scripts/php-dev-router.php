<?php
// Dev router for "php -S": mimics web.config (api -> api/index.php, files, SPA fallback).
$root = $_SERVER['DOCUMENT_ROOT'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/api/')) { require $root . '/api/index.php'; return true; }
if ($path !== '/' && is_file($root . $path)) return false;
if (str_ends_with($path, '.php')) return false;
readfile($root . '/index.html');

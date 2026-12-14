<?php
declare(strict_types=1);

$localBootstrap = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'src' . DIRECTORY_SEPARATOR . 'bootstrap.php';
$xamppBootstrap = dirname((string) ($_SERVER['DOCUMENT_ROOT'] ?? __DIR__))
    . DIRECTORY_SEPARATOR . 'src'
    . DIRECTORY_SEPARATOR . 'instructional-supervision-api'
    . DIRECTORY_SEPARATOR . 'bootstrap.php';

$bootstrap = is_file($localBootstrap) ? $localBootstrap : $xamppBootstrap;
if (!is_file($bootstrap)) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => ['code' => 'API_NOT_DEPLOYED', 'message' => 'API source files are unavailable.']], JSON_UNESCAPED_UNICODE);
    exit;
}

/** @var callable $application */
$application = require $bootstrap;
$application();

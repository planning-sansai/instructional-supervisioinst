<?php
declare(strict_types=1);

use Oiss\Auth;
use Oiss\Database;
use Oiss\Env;
use Oiss\Request;
use Oiss\Response;
use Oiss\Router;

require_once __DIR__ . '/Env.php';
require_once __DIR__ . '/Database.php';
require_once __DIR__ . '/Request.php';
require_once __DIR__ . '/Response.php';
require_once __DIR__ . '/Router.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/EvaluationApi.php';

return static function (): void {
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    header('X-Frame-Options: DENY');

    $documentRoot = (string) ($_SERVER['DOCUMENT_ROOT'] ?? '');
    $xamppEnv = dirname($documentRoot) . DIRECTORY_SEPARATOR . 'src' . DIRECTORY_SEPARATOR . 'instructional-supervision-api' . DIRECTORY_SEPARATOR . '.env';
    $localEnv = dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env';
    $envFile = getenv('OISS_ENV_FILE') ?: (is_file($localEnv) ? $localEnv : $xamppEnv);
    $env = Env::load($envFile);
    $debug = Env::bool($env, 'APP_DEBUG');

    $storage = trim($env['APP_STORAGE_PATH'] ?? '');
    if ($storage === '') {
        $storage = dirname($envFile) . DIRECTORY_SEPARATOR . 'storage';
    }
    $logDirectory = $storage . DIRECTORY_SEPARATOR . 'logs';
    if (!is_dir($logDirectory)) {
        mkdir($logDirectory, 0770, true);
    }

    ini_set('display_errors', '0');
    error_reporting(E_ALL);
    session_name($env['SESSION_NAME'] ?? 'oiss_session');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/instructional-supervision/',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();

    try {
        $db = Database::connect($env);
        $auth = new Auth($db);
        $evaluations = new Oiss\EvaluationApi($db, $auth, $storage);
        $router = new Router();

        $router->add('GET', '/', static function (): void {
            Response::json(['name' => 'Online Instructional Supervision API', 'version' => '0.1.0']);
        });
        $router->add('GET', '/health', static function () use ($db): void {
            $db->query('SELECT 1')->fetchColumn();
            Response::json(['status' => 'ok', 'database' => 'connected', 'time' => gmdate(DATE_ATOM)]);
        });
        $router->add('POST', '/auth/login', static function (Request $request) use ($auth): void {
            $body = $request->json();
            $account = $auth->login((string) ($body['username'] ?? ''), (string) ($body['password'] ?? ''), $request);
            if ($account === null) {
                Response::error('INVALID_CREDENTIALS', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
            }
            Response::json(['account' => $account]);
        });
        $router->add('GET', '/auth/me', static function () use ($auth): void {
            $account = $auth->current();
            if ($account === null) {
                Response::error('UNAUTHENTICATED', 'กรุณาเข้าสู่ระบบ', 401);
            }
            Response::json(['account' => $account]);
        });
        $router->add('POST', '/auth/logout', static function (Request $request) use ($auth): void {
            $auth->requireCsrf($request);
            $auth->logout($request);
            Response::json(['success' => true]);
        });
        $router->add('PUT', '/account', [$evaluations, 'updateOwnAccount']);
        $router->add('GET', '/evaluations', [$evaluations, 'list']);
        $router->add('GET', '/evaluations/{id}', [$evaluations, 'get']);
        $router->add('GET', '/evaluations/{id}/versions', [$evaluations, 'versions']);
        $router->add('POST', '/evaluations', [$evaluations, 'create']);
        $router->add('PUT', '/evaluations/{id}', [$evaluations, 'update']);
        $router->add('POST', '/evaluations/{id}/signing-link', [$evaluations, 'createSigningLink']);
        $router->add('POST', '/evaluations/{id}/begin-text-edit', [$evaluations, 'beginTextEdit']);
        $router->add('POST', '/evaluations/{id}/score-edit-request', [$evaluations, 'requestScoreEdit']);
        $router->add('GET', '/sign/{token}', [$evaluations, 'signingView']);
        $router->add('POST', '/sign/{token}', [$evaluations, 'sign']);
        $router->add('POST', '/admin/evaluations/{id}/unlock', [$evaluations, 'unlock']);
        $router->add('POST', '/admin/evaluations/{id}/cancel', [$evaluations, 'cancel']);
        $router->add('DELETE', '/admin/evaluations/{id}', [$evaluations, 'delete']);
        $router->add('GET', '/admin/score-edit-requests', [$evaluations, 'scoreEditRequests']);
        $router->add('GET', '/admin/audit-logs', [$evaluations, 'auditLogs']);
        $router->add('GET', '/admin/accounts', [$evaluations, 'accounts']);
        $router->add('PUT', '/admin/accounts/{id}/password', [$evaluations, 'resetAccountPassword']);
        $router->add('POST', '/admin/score-edit-requests/{id}/approve', [$evaluations, 'approveScoreEdit']);

        $router->dispatch(new Request());
    } catch (JsonException) {
        Response::error('INVALID_JSON', 'รูปแบบ JSON ไม่ถูกต้อง', 400);
    } catch (RuntimeException $error) {
        $status = $error->getMessage() === 'REQUEST_TOO_LARGE' ? 413 : 500;
        error_log('[' . gmdate(DATE_ATOM) . '] ' . $error . PHP_EOL, 3, $logDirectory . DIRECTORY_SEPARATOR . 'app.log');
        Response::error($status === 413 ? 'REQUEST_TOO_LARGE' : 'CONFIGURATION_ERROR', $status === 413 ? 'ข้อมูลที่ส่งมามีขนาดใหญ่เกินกำหนด' : 'ระบบยังตั้งค่าไม่สมบูรณ์', $status);
    } catch (Throwable $error) {
        error_log('[' . gmdate(DATE_ATOM) . '] ' . $error . PHP_EOL, 3, $logDirectory . DIRECTORY_SEPARATOR . 'app.log');
        $message = $debug ? $error->getMessage() : 'เกิดข้อผิดพลาดภายในระบบ';
        Response::error('INTERNAL_ERROR', $message, 500);
    }
};

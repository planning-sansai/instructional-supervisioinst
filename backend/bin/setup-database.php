<?php
declare(strict_types=1);

use Oiss\Database;
use Oiss\Env;

$sourceRoot = is_file(dirname(__DIR__) . '/src/Env.php') ? dirname(__DIR__) . '/src' : dirname(__DIR__);
require_once $sourceRoot . '/Env.php';
require_once $sourceRoot . '/Database.php';

$envPath = '';
foreach ($argv as $argument) {
    if (str_starts_with($argument, '--env=')) {
        $envPath = substr($argument, 6);
    }
}
$envPath = $envPath !== '' ? $envPath : dirname(__DIR__) . '/.env';
$env = Env::load($envPath);

$database = Env::required($env, 'DB_DATABASE');
$appUser = Env::required($env, 'DB_USERNAME');
$appPassword = Env::required($env, 'DB_PASSWORD');
if (!preg_match('/^[a-zA-Z0-9_]+$/', $database) || !preg_match('/^[a-zA-Z0-9_]+$/', $appUser)) {
    throw new RuntimeException('Database and user names may contain only letters, numbers, and underscores.');
}

$admin = Database::connect($env, false, true);
$quotedPassword = $admin->quote($appPassword);
$admin->exec("CREATE DATABASE IF NOT EXISTS `{$database}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
foreach (['localhost', '127.0.0.1'] as $host) {
    $admin->exec("CREATE USER IF NOT EXISTS '{$appUser}'@'{$host}' IDENTIFIED BY {$quotedPassword}");
    $admin->exec("ALTER USER '{$appUser}'@'{$host}' IDENTIFIED BY {$quotedPassword}");
    $admin->exec("REVOKE ALL PRIVILEGES, GRANT OPTION FROM '{$appUser}'@'{$host}'");
    $admin->exec("GRANT SELECT, INSERT, UPDATE, DELETE ON `{$database}`.* TO '{$appUser}'@'{$host}'");
}
$admin->exec('FLUSH PRIVILEGES');

$migrationPath = dirname(__DIR__, 2) . '/database/migrations/001_initial_schema.sql';
if (!is_file($migrationPath)) {
    $migrationPath = dirname(__DIR__) . '/database/migrations/001_initial_schema.sql';
}
$migration = file_get_contents($migrationPath);
if ($migration === false) {
    throw new RuntimeException('Cannot read initial database migration.');
}

$admin->exec("USE `{$database}`");
$admin->exec($migration);
$db = Database::connect($env);

$accounts = [
    ['education', 'กลุ่มส่งเสริมการศึกษา', 'teacher'],
    ['thai', 'กลุ่มสาระการเรียนรู้ภาษาไทย', 'teacher'],
    ['math', 'กลุ่มสาระการเรียนรู้คณิตศาสตร์', 'teacher'],
    ['health', 'กลุ่มสาระการเรียนรู้สุขศึกษาและพลศึกษา', 'teacher'],
    ['social', 'กลุ่มสาระการเรียนรู้สังคมศึกษาฯ', 'teacher'],
    ['career', 'กลุ่มสาระการเรียนรู้การงานอาชีพ', 'teacher'],
    ['science', 'กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี', 'teacher'],
    ['art', 'กลุ่มสาระการเรียนรู้ศิลปะ', 'teacher'],
    ['foreign', 'กลุ่มสาระการเรียนรู้ภาษาต่างประเทศ', 'teacher'],
    ['academic', 'บริหารวิชาการ', 'management'],
    ['personnel', 'บริหารงานบุคคล', 'management'],
    ['budget', 'บริหารงบประมาณ', 'management'],
    ['general', 'บริหารทั่วไป', 'management'],
    ['admin', 'ผู้ดูแลระบบ', 'admin'],
];
$initialPassword = Env::required($env, 'INITIAL_ACCOUNT_PASSWORD');
$passwordHash = password_hash($initialPassword, PASSWORD_DEFAULT);
$insert = $db->prepare('INSERT IGNORE INTO accounts (username, display_name, role, password_hash) VALUES (:username, :display_name, :role, :password_hash)');
$update = $db->prepare('UPDATE accounts SET display_name = :display_name, role = :role WHERE username = :username');
foreach ($accounts as [$username, $displayName, $role]) {
    $insert->execute(['username' => $username, 'display_name' => $displayName, 'role' => $role, 'password_hash' => $passwordHash]);
    $update->execute(['username' => $username, 'display_name' => $displayName, 'role' => $role]);
}

echo "Database setup completed.\n";
echo 'Database: ' . $database . "\n";
echo 'Seeded accounts: ' . count($accounts) . "\n";
echo "Initial passwords were not printed. Change them after the first production login.\n";

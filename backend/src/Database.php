<?php
declare(strict_types=1);

namespace Oiss;

use PDO;

final class Database
{
    /** @param array<string, string> $env */
    public static function connect(array $env, bool $withDatabase = true, bool $asAdmin = false): PDO
    {
        $host = $env['DB_HOST'] ?? '127.0.0.1';
        $port = (int) ($env['DB_PORT'] ?? 3306);
        $database = $withDatabase ? ';dbname=' . Env::required($env, 'DB_DATABASE') : '';
        $username = $asAdmin ? ($env['DB_ADMIN_USERNAME'] ?? 'root') : Env::required($env, 'DB_USERNAME');
        $password = $asAdmin ? ($env['DB_ADMIN_PASSWORD'] ?? '') : Env::required($env, 'DB_PASSWORD');

        return new PDO(
            "mysql:host={$host};port={$port}{$database};charset=utf8mb4",
            $username,
            $password,
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
                PDO::ATTR_STRINGIFY_FETCHES => false,
            ],
        );
    }
}

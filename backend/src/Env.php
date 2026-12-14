<?php
declare(strict_types=1);

namespace Oiss;

use RuntimeException;

final class Env
{
    /** @return array<string, string> */
    public static function load(string $path): array
    {
        if (!is_file($path) || !is_readable($path)) {
            throw new RuntimeException("Environment file is not readable: {$path}");
        }

        $values = [];
        foreach (file($path, FILE_IGNORE_NEW_LINES) ?: [] as $line) {
            $line = trim($line);
            if ($line === '' || str_starts_with($line, '#')) {
                continue;
            }
            [$key, $value] = array_pad(explode('=', $line, 2), 2, '');
            $key = trim($key);
            if (!preg_match('/^[A-Z][A-Z0-9_]*$/', $key)) {
                continue;
            }
            $value = trim($value);
            if (strlen($value) >= 2 && (($value[0] === '"' && str_ends_with($value, '"')) || ($value[0] === "'" && str_ends_with($value, "'")))) {
                $value = substr($value, 1, -1);
            }
            $values[$key] = $value;
        }
        return $values;
    }

    /** @param array<string, string> $env */
    public static function required(array $env, string $key): string
    {
        $value = trim($env[$key] ?? '');
        if ($value === '') {
            throw new RuntimeException("Missing required environment value: {$key}");
        }
        return $value;
    }

    /** @param array<string, string> $env */
    public static function bool(array $env, string $key, bool $default = false): bool
    {
        return filter_var($env[$key] ?? $default, FILTER_VALIDATE_BOOL);
    }
}

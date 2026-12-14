<?php
declare(strict_types=1);

namespace Oiss;

use RuntimeException;

final class Request
{
    public readonly string $method;
    public readonly string $path;

    public function __construct()
    {
        $this->method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        $uriPath = (string) (parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/');
        $scriptDirectory = str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '')));
        $scriptDirectory = $scriptDirectory === '/' ? '' : rtrim($scriptDirectory, '/');
        if ($scriptDirectory !== '' && str_starts_with($uriPath, $scriptDirectory)) {
            $uriPath = substr($uriPath, strlen($scriptDirectory));
        }
        $this->path = '/' . trim($uriPath, '/');
    }

    /** @return array<string, mixed> */
    public function json(int $maxBytes = 1_048_576): array
    {
        $length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
        if ($length > $maxBytes) {
            throw new RuntimeException('REQUEST_TOO_LARGE');
        }
        $raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
        if ($raw === false || strlen($raw) > $maxBytes) {
            throw new RuntimeException('REQUEST_TOO_LARGE');
        }
        if (trim($raw) === '') {
            return [];
        }
        $decoded = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
        if (!is_array($decoded)) {
            throw new RuntimeException('INVALID_JSON');
        }
        return $decoded;
    }

    public function ip(): string
    {
        return substr((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 0, 45);
    }

    public function userAgent(): string
    {
        return substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 500);
    }

    public function header(string $name): string
    {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        return (string) ($_SERVER[$key] ?? '');
    }
}

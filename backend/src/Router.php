<?php
declare(strict_types=1);

namespace Oiss;

final class Router
{
    /** @var list<array{method:string, path:string, handler:callable}> */
    private array $routes = [];

    public function add(string $method, string $path, callable $handler): void
    {
        $this->routes[] = ['method' => strtoupper($method), 'path' => $path, 'handler' => $handler];
    }

    public function dispatch(Request $request): void
    {
        if ($request->method === 'OPTIONS') {
            http_response_code(204);
            exit;
        }
        foreach ($this->routes as $route) {
            if ($route['method'] !== $request->method) {
                continue;
            }
            $parameterNames = [];
            $pattern = preg_replace_callback('/\{([a-zA-Z][a-zA-Z0-9_]*)\}/', static function (array $match) use (&$parameterNames): string {
                $parameterNames[] = $match[1];
                return '([^/]+)';
            }, $route['path']);
            if (!preg_match('#^' . $pattern . '$#', $request->path, $matches)) {
                continue;
            }
            array_shift($matches);
            $params = [];
            foreach ($parameterNames as $index => $name) {
                $params[$name] = rawurldecode((string) ($matches[$index] ?? ''));
            }
            $route['handler']($request, $params);
            return;
        }
        Response::error('NOT_FOUND', 'ไม่พบ endpoint ที่ร้องขอ', 404);
    }
}

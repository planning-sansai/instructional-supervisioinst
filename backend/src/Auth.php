<?php
declare(strict_types=1);

namespace Oiss;

use PDO;

final class Auth
{
    public function __construct(private readonly PDO $db)
    {
    }

    /** @return array<string, mixed>|null */
    public function login(string $username, string $password, Request $request): ?array
    {
        $username = strtolower(trim($username));
        if (!preg_match('/^[a-z][a-z0-9_-]{1,49}$/', $username) || $password === '') {
            return null;
        }

        $ipHash = hash('sha256', $request->ip(), true);
        $limit = $this->db->prepare(
            'SELECT COUNT(*) FROM login_attempts WHERE username = :username AND ip_hash = :ip_hash AND failed_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE)'
        );
        $limit->execute(['username' => $username, 'ip_hash' => $ipHash]);
        if ((int) $limit->fetchColumn() >= 5) {
            Response::error('TOO_MANY_ATTEMPTS', 'เข้าสู่ระบบไม่สำเร็จหลายครั้ง กรุณารอ 15 นาที', 429);
        }

        $statement = $this->db->prepare('SELECT id, username, display_name, role, password_hash FROM accounts WHERE username = :username AND is_active = 1 LIMIT 1');
        $statement->execute(['username' => $username]);
        $account = $statement->fetch();
        $valid = is_array($account)
            ? password_verify($password, (string) $account['password_hash'])
            : password_verify($password, password_hash('invalid-login-placeholder', PASSWORD_DEFAULT));

        if (!$valid || !is_array($account)) {
            $failed = $this->db->prepare('INSERT INTO login_attempts (username, ip_hash, failed_at) VALUES (:username, :ip_hash, UTC_TIMESTAMP())');
            $failed->execute(['username' => $username, 'ip_hash' => $ipHash]);
            return null;
        }

        $cleanup = $this->db->prepare('DELETE FROM login_attempts WHERE username = :username AND ip_hash = :ip_hash');
        $cleanup->execute(['username' => $username, 'ip_hash' => $ipHash]);
        session_regenerate_id(true);
        $_SESSION['account_id'] = (int) $account['id'];
        $_SESSION['username'] = (string) $account['username'];
        $_SESSION['display_name'] = (string) $account['display_name'];
        $_SESSION['role'] = (string) $account['role'];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        return $this->current();
    }

    /** @return array<string, mixed>|null */
    public function current(): ?array
    {
        if (!isset($_SESSION['account_id'])) {
            return null;
        }
        return [
            'id' => (int) $_SESSION['account_id'],
            'username' => (string) $_SESSION['username'],
            'name' => (string) $_SESSION['display_name'],
            'role' => (string) $_SESSION['role'],
            'csrfToken' => (string) ($_SESSION['csrf_token'] ?? ''),
        ];
    }

    public function requireCsrf(Request $request): void
    {
        $expected = (string) ($_SESSION['csrf_token'] ?? '');
        $provided = $request->header('X-CSRF-Token');
        if ($expected === '' || $provided === '' || !hash_equals($expected, $provided)) {
            Response::error('CSRF_FAILED', 'คำขอไม่ผ่านการตรวจสอบความปลอดภัย', 403);
        }
    }

    public function logout(Request $request): void
    {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], (bool) $params['secure'], (bool) $params['httponly']);
        }
        session_destroy();
    }

    private function audit(?int $accountId, string $action, string $entityType, string $entityId, Request $request): void
    {
        $statement = $this->db->prepare(
            'INSERT INTO audit_logs (account_id, action, entity_type, entity_id, ip_address, user_agent, created_at) VALUES (:account_id, :action, :entity_type, :entity_id, :ip_address, :user_agent, UTC_TIMESTAMP())'
        );
        $statement->execute([
            'account_id' => $accountId,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);
    }
}

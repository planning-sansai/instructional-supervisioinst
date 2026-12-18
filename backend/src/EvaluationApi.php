<?php
declare(strict_types=1);

namespace Oiss;

use PDO;
use RuntimeException;

final class EvaluationApi
{
    public function __construct(
        private readonly PDO $db,
        private readonly Auth $auth,
        private readonly string $storageRoot,
    ) {
    }

    public function list(Request $request): void
    {
        $account = $this->requireAccount();
        $sql = 'SELECT e.*, a.username AS account_username, a.display_name AS account_name FROM evaluations e JOIN accounts a ON a.id = e.created_by';
        $params = [];
        if (!$this->canViewAllEvaluations($account)) {
            $sql .= ' WHERE e.created_by = :account_id';
            $params['account_id'] = $account['id'];
        }
        $sql .= ' ORDER BY e.updated_at DESC, e.id DESC';
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        $records = [];
        foreach ($statement->fetchAll() as $row) {
            $records[] = $this->recordFromRow($row, false, $account['role'] !== 'teacher');
        }
        Response::json(['records' => $records]);
    }

    /** @param array<string, string> $params */
    public function get(Request $request, array $params): void
    {
        $account = $this->requireAccount();
        $row = $this->findAuthorized((string) ($params['id'] ?? ''), $account);
        $canViewScores = $account['role'] !== 'teacher'
            || ($row['status'] === 'draft' && (int) ($row['score_edit_locked'] ?? 0) === 0);
        Response::json(['record' => $this->recordFromRow($row, true, $canViewScores)]);
    }

    /** @param array<string, string> $params */
    public function versions(Request $request, array $params): void
    {
        $account = $this->requireAccount();
        if ($account['role'] === 'teacher') {
            Response::error('FORBIDDEN', 'ประวัติคะแนนดูได้เฉพาะฝ่ายบริหารและผู้ดูแลระบบ', 403);
        }
        $row = $this->findAuthorized((string) ($params['id'] ?? ''), $account);
        $statement = $this->db->prepare('SELECT v.version_no,v.snapshot_json,v.change_reason,v.created_at,a.display_name created_by_name FROM evaluation_versions v JOIN accounts a ON a.id=v.created_by WHERE v.evaluation_id=:id ORDER BY v.version_no DESC');
        $statement->execute(['id'=>$row['id']]);
        $versions = [];
        foreach ($statement->fetchAll() as $version) {
            $snapshot = json_decode((string)$version['snapshot_json'], true, 512, JSON_THROW_ON_ERROR);
            $evaluation = (array)($snapshot['evaluation'] ?? []);
            $scores = [];
            foreach ((array)($snapshot['scores'] ?? []) as $score) { $scores[(string)$score['item_code']] = (int)$score['score']; }
            $versions[] = [
                'versionNo'=>(int)$version['version_no'], 'changeReason'=>$version['change_reason'] ?? '', 'createdAt'=>$version['created_at'], 'createdBy'=>$version['created_by_name'],
                'status'=>$evaluation['status'] ?? 'completed', 'term'=>(int)($evaluation['term'] ?? 1), 'academicYear'=>(int)($evaluation['academic_year'] ?? 0),
                'date'=>$evaluation['supervision_date'] ?? '', 'startTime'=>substr((string)($evaluation['start_time'] ?? ''),0,5), 'endTime'=>substr((string)($evaluation['end_time'] ?? ''),0,5),
                'evaluatorName'=>trim(($evaluation['evaluator_title'] ?? '').($evaluation['evaluator_first_name'] ?? '').' '.($evaluation['evaluator_last_name'] ?? '')),
                'teacherName'=>trim(($evaluation['teacher_title'] ?? '').($evaluation['teacher_first_name'] ?? '').' '.($evaluation['teacher_last_name'] ?? '')),
                'subject'=>$evaluation['subject_name'] ?? '', 'subjectCode'=>$evaluation['subject_code'] ?? '', 'classroom'=>$evaluation['classroom'] ?? '',
                'strengths'=>$evaluation['strengths'] ?? '', 'improvements'=>$evaluation['improvements'] ?? '', 'additionalNotes'=>$evaluation['additional_notes'] ?? '', 'scores'=>$scores,
            ];
        }
        Response::json(['documentNo'=>$row['document_no'],'currentVersion'=>(int)$row['current_version'],'versions'=>$versions]);
    }

    public function create(Request $request): void
    {
        $account = $this->requireAccount();
        $body = $request->json(15 * 1024 * 1024);
        $record = $this->persist($body, $account, null, $request);
        Response::json(['record' => $record], 201);
    }

    /** @param array<string, string> $params */
    public function update(Request $request, array $params): void
    {
        $account = $this->requireAccount();
        $row = $this->findAuthorized((string) ($params['id'] ?? ''), $account);
        if ($row['status'] !== 'draft' || ($account['role'] !== 'admin' && (int) $row['created_by'] !== (int) $account['id'])) {
            Response::error('DOCUMENT_LOCKED', 'เอกสารนี้ไม่สามารถแก้ไขได้', 409);
        }
        $body = $request->json(15 * 1024 * 1024);
        if ($account['role'] !== 'admin' && (int) ($row['score_edit_locked'] ?? 0) === 1) {
            // Text-only revisions retain stored scores without exposing them to a shared teacher account.
            $body['scores'] = $this->scoresForEvaluation((int) $row['id']);
        }
        $record = $this->persist($body, $account, $row, $request);
        Response::json(['record' => $record]);
    }

    /** @param array<string, string> $params */
    public function beginTextEdit(Request $request, array $params): void
    {
        $account = $this->requireAccount();
        $row = $this->findByDocument((string) ($params['id'] ?? ''));
        if ((int) $row['created_by'] !== (int) $account['id'] || $account['role'] === 'admin') {
            Response::error('FORBIDDEN', 'แก้ไขได้เฉพาะแบบประเมินที่บัญชีนี้สร้าง', 403);
        }
        if ($row['status'] !== 'completed') { Response::error('INVALID_STATUS', 'เอกสารต้องเสร็จสมบูรณ์ก่อนแก้ไข', 409); }
        $this->auth->requireCsrf($request);
        $this->reopenForEdit($row, (int) $account['id'], 'แก้ไขข้อมูลทั่วไปโดยผู้ประเมิน', true, $request);
        Response::json(['record' => $this->recordFromRow($this->findByDocument((string) $row['document_no']), true, $account['role'] !== 'teacher')]);
    }

    /** @param array<string, string> $params */
    public function requestScoreEdit(Request $request, array $params): void
    {
        $account = $this->requireAccount();
        $row = $this->findByDocument((string) ($params['id'] ?? ''));
        if ((int) $row['created_by'] !== (int) $account['id'] || $account['role'] === 'admin') { Response::error('FORBIDDEN', 'ส่งคำขอได้เฉพาะผู้สร้างเอกสาร', 403); }
        $body = $request->json();
        $reason = trim((string) ($body['reason'] ?? ''));
        if ($reason === '') { Response::error('REASON_REQUIRED', 'กรุณาระบุเหตุผลที่ต้องแก้คะแนน', 422); }
        $this->auth->requireCsrf($request);
        $check = $this->db->prepare("SELECT id FROM score_edit_requests WHERE evaluation_id=:evaluation AND status='pending' LIMIT 1");
        $check->execute(['evaluation' => $row['id']]);
        if ($check->fetchColumn()) { Response::error('REQUEST_ALREADY_PENDING', 'เอกสารนี้มีคำขอรออนุมัติอยู่แล้ว', 409); }
        $insert = $this->db->prepare('INSERT INTO score_edit_requests (evaluation_id,requested_by,reason) VALUES (:evaluation,:account,:reason)');
        $insert->execute(['evaluation' => $row['id'], 'account' => $account['id'], 'reason' => $reason]);
        $this->audit((int) $account['id'], 'score_edit.requested', 'evaluation', (string) $row['document_no'], null, ['reason' => $reason], $request);
        Response::json(['success' => true], 201);
    }

    public function scoreEditRequests(Request $request): void
    {
        $this->requireAdmin();
        $rows = $this->db->query("SELECT r.id,e.document_no,e.teacher_first_name,e.teacher_last_name,a.display_name requester_name,r.reason,r.created_at FROM score_edit_requests r JOIN evaluations e ON e.id=r.evaluation_id JOIN accounts a ON a.id=r.requested_by WHERE r.status='pending' ORDER BY r.created_at ASC")->fetchAll();
        Response::json(['requests' => array_map(static fn(array $row): array => ['id'=>(int)$row['id'],'documentNo'=>$row['document_no'],'teacherName'=>trim($row['teacher_first_name'].' '.$row['teacher_last_name']),'requesterName'=>$row['requester_name'],'reason'=>$row['reason'],'createdAt'=>$row['created_at']], $rows)]);
    }

    public function auditLogs(Request $request): void
    {
        $this->requireAdmin();
        $page = max(1, (int)($_GET['page'] ?? 1));
        $perPage = 20;
        $total = (int)$this->db->query("SELECT COUNT(*) FROM audit_logs WHERE action NOT IN ('auth.login','auth.logout')")->fetchColumn();
        $pages = max(1, (int)ceil($total / $perPage));
        $page = min($page, $pages);
        $offset = ($page - 1) * $perPage;
        $rows = $this->db->query("SELECT l.id,l.action,l.entity_id,l.new_values,l.created_at,COALESCE(a.display_name,a.username,'ระบบ') account_name FROM audit_logs l LEFT JOIN accounts a ON a.id=l.account_id WHERE l.action NOT IN ('auth.login','auth.logout') ORDER BY l.id DESC LIMIT {$perPage} OFFSET {$offset}")->fetchAll();
        Response::json(['logs'=>array_map(static function(array $row): array { $values=json_decode((string)($row['new_values'] ?? 'null'),true); return ['id'=>(int)$row['id'],'action'=>$row['action'],'entityId'=>$row['entity_id'] ?? '','accountName'=>$row['account_name'],'details'=>is_array($values)?$values:[],'createdAt'=>$row['created_at']]; },$rows),'page'=>$page,'pages'=>$pages,'total'=>$total]);
    }

    public function accounts(Request $request): void
    {
        $this->requireAdmin();
        $rows = $this->db->query('SELECT id,username,display_name,role,is_active FROM accounts ORDER BY FIELD(role,\'admin\',\'management\',\'teacher\'),id')->fetchAll();
        Response::json(['accounts'=>array_map(static fn(array $row): array => ['id'=>(int)$row['id'],'username'=>$row['username'],'name'=>$row['display_name'],'role'=>$row['role'],'isActive'=>(bool)$row['is_active']],$rows)]);
    }

    public function updateOwnAccount(Request $request): void
    {
        $account = $this->requireAccount();
        $this->auth->requireCsrf($request);
        $body = $request->json();
        $currentPassword = (string)($body['currentPassword'] ?? '');
        $username = strtolower(trim((string)($body['username'] ?? '')));
        $newPassword = (string)($body['newPassword'] ?? '');
        if (!preg_match('/^[a-z][a-z0-9_-]{1,49}$/',$username)) { Response::error('INVALID_USERNAME','Username ต้องขึ้นต้นด้วยตัวอักษร และใช้เฉพาะ a-z, 0-9, _ หรือ -',422); }
        if ($newPassword !== '' && mb_strlen($newPassword) < 8) { Response::error('WEAK_PASSWORD','รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร',422); }
        $statement = $this->db->prepare('SELECT username,password_hash FROM accounts WHERE id=:id LIMIT 1');
        $statement->execute(['id'=>$account['id']]);
        $current = $statement->fetch();
        if (!is_array($current) || !password_verify($currentPassword,(string)$current['password_hash'])) { Response::error('INVALID_CURRENT_PASSWORD','รหัสผ่านปัจจุบันไม่ถูกต้อง',403); }
        $duplicate = $this->db->prepare('SELECT id FROM accounts WHERE username=:username AND id<>:id LIMIT 1');
        $duplicate->execute(['username'=>$username,'id'=>$account['id']]);
        if ($duplicate->fetchColumn()) { Response::error('USERNAME_EXISTS','Username นี้ถูกใช้งานแล้ว',409); }
        if ($newPassword === '') {
            $update = $this->db->prepare('UPDATE accounts SET username=:username WHERE id=:id');
            $update->execute(['username'=>$username,'id'=>$account['id']]);
        } else {
            $update = $this->db->prepare('UPDATE accounts SET username=:username,password_hash=:hash,password_changed_at=UTC_TIMESTAMP() WHERE id=:id');
            $update->execute(['username'=>$username,'hash'=>password_hash($newPassword,PASSWORD_DEFAULT),'id'=>$account['id']]);
        }
        $_SESSION['username']=$username;
        $this->audit((int)$account['id'],'account.self_updated','account',(string)$account['id'],['username'=>$current['username']],['username'=>$username,'passwordChanged'=>$newPassword!=='' ],$request);
        Response::json(['account'=>$this->auth->current()]);
    }

    /** @param array<string, string> $params */
    public function resetAccountPassword(Request $request, array $params): void
    {
        $admin = $this->requireAdmin();
        $this->auth->requireCsrf($request);
        $id = (int)($params['id'] ?? 0);
        $body = $request->json();
        $password = (string)($body['password'] ?? '');
        if (mb_strlen($password) < 8) { Response::error('WEAK_PASSWORD','รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร',422); }
        $statement = $this->db->prepare('SELECT id,username,display_name FROM accounts WHERE id=:id LIMIT 1');
        $statement->execute(['id'=>$id]);
        $account = $statement->fetch();
        if (!is_array($account)) { Response::error('ACCOUNT_NOT_FOUND','ไม่พบบัญชีผู้ใช้',404); }
        $update = $this->db->prepare('UPDATE accounts SET password_hash=:hash,password_changed_at=UTC_TIMESTAMP() WHERE id=:id');
        $update->execute(['hash'=>password_hash($password,PASSWORD_DEFAULT),'id'=>$id]);
        $this->audit((int)$admin['id'],'account.password_reset','account',(string)$id,null,['username'=>$account['username']],$request);
        Response::json(['success'=>true,'username'=>$account['username']]);
    }

    /** @param array<string, string> $params */
    public function updateAccount(Request $request, array $params): void
    {
        $admin = $this->requireAdmin();
        $this->auth->requireCsrf($request);
        $id = (int)($params['id'] ?? 0);
        $body = $request->json();
        $username = strtolower(trim((string)($body['username'] ?? '')));
        $password = (string)($body['password'] ?? '');
        if (!preg_match('/^[a-z][a-z0-9_-]{1,49}$/',$username)) { Response::error('INVALID_USERNAME','Username ต้องขึ้นต้นด้วยตัวอักษร และใช้เฉพาะ a-z, 0-9, _ หรือ -',422); }
        if ($password !== '' && mb_strlen($password) < 8) { Response::error('WEAK_PASSWORD','รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร',422); }
        $current = $this->db->prepare('SELECT id,username,display_name,role,is_active FROM accounts WHERE id=:id LIMIT 1');
        $current->execute(['id'=>$id]);
        $account = $current->fetch();
        if (!is_array($account)) { Response::error('ACCOUNT_NOT_FOUND','ไม่พบบัญชีผู้ใช้',404); }
        $duplicate = $this->db->prepare('SELECT id FROM accounts WHERE username=:username AND id<>:id LIMIT 1');
        $duplicate->execute(['username'=>$username,'id'=>$id]);
        if ($duplicate->fetchColumn()) { Response::error('USERNAME_EXISTS','Username นี้ถูกใช้งานแล้ว',409); }
        if ($password === '') {
            $statement = $this->db->prepare('UPDATE accounts SET username=:username WHERE id=:id');
            $statement->execute(['username'=>$username,'id'=>$id]);
        } else {
            $statement = $this->db->prepare('UPDATE accounts SET username=:username,password_hash=:hash,password_changed_at=UTC_TIMESTAMP() WHERE id=:id');
            $statement->execute(['username'=>$username,'hash'=>password_hash($password,PASSWORD_DEFAULT),'id'=>$id]);
        }
        if ((int)$admin['id'] === $id) { $_SESSION['username']=$username; }
        $this->audit((int)$admin['id'],'account.updated','account',(string)$id,['username'=>$account['username']],['username'=>$username,'passwordChanged'=>$password!=='' ],$request);
        Response::json(['account'=>['id'=>$id,'username'=>$username,'name'=>$account['display_name'],'role'=>$account['role'],'isActive'=>(bool)$account['is_active']]]);
    }

    /** @param array<string, string> $params */
    public function approveScoreEdit(Request $request, array $params): void
    {
        $account = $this->requireAdmin();
        $this->auth->requireCsrf($request);
        $statement = $this->db->prepare("SELECT r.*,e.document_no,e.status AS evaluation_status,e.current_version FROM score_edit_requests r JOIN evaluations e ON e.id=r.evaluation_id WHERE r.id=:id AND r.status='pending' LIMIT 1");
        $statement->execute(['id' => (int) ($params['id'] ?? 0)]);
        $row = $statement->fetch();
        if (!is_array($row)) { Response::error('REQUEST_NOT_FOUND', 'ไม่พบคำขอที่รออนุมัติ', 404); }
        $evaluation = $this->findByDocument((string) $row['document_no']);
        $this->db->beginTransaction();
        try {
            if ($evaluation['status'] === 'completed') {
                $this->snapshot((int)$evaluation['id'], (int)$evaluation['current_version'], (int)$account['id'], 'อนุมัติแก้ไขคะแนน');
                $this->db->prepare("UPDATE signatures SET revoked_at=UTC_TIMESTAMP(),revoked_reason='อนุมัติแก้ไขคะแนน' WHERE evaluation_id=:id AND revoked_at IS NULL")->execute(['id'=>$evaluation['id']]);
                $this->db->prepare("UPDATE signing_tokens SET revoked_at=UTC_TIMESTAMP(),revoked_reason='อนุมัติแก้ไขคะแนน' WHERE evaluation_id=:id AND revoked_at IS NULL")->execute(['id'=>$evaluation['id']]);
                $this->db->prepare("UPDATE evaluations SET status='draft',current_version=current_version+1,locked_at=NULL,score_edit_locked=0,updated_at=UTC_TIMESTAMP() WHERE id=:id")->execute(['id'=>$evaluation['id']]);
            } else {
                $this->db->prepare('UPDATE evaluations SET score_edit_locked=0,updated_at=UTC_TIMESTAMP() WHERE id=:id')->execute(['id'=>$evaluation['id']]);
            }
            $this->db->prepare("UPDATE score_edit_requests SET status='approved',reviewed_by=:admin,reviewed_at=UTC_TIMESTAMP() WHERE id=:id")->execute(['admin'=>$account['id'],'id'=>$row['id']]);
            $this->audit((int)$account['id'], 'score_edit.approved', 'evaluation', (string)$evaluation['document_no'], null, null, $request);
            $this->db->commit();
        } catch (\Throwable $error) { $this->db->rollBack(); throw $error; }
        Response::json(['success' => true]);
    }

    /** @param array<string, string> $params */
    public function createSigningLink(Request $request, array $params): void
    {
        $account = $this->requireAccount();
        $row = $this->findAuthorized((string) ($params['id'] ?? ''), $account);
        if ($row['status'] !== 'awaiting-signature') {
            Response::error('INVALID_STATUS', 'เอกสารยังไม่อยู่ในสถานะรอลงนาม', 409);
        }
        $this->auth->requireCsrf($request);
        $token = bin2hex(random_bytes(32));
        $this->db->beginTransaction();
        try {
            $revoke = $this->db->prepare('UPDATE signing_tokens SET revoked_at = UTC_TIMESTAMP(), revoked_reason = :reason WHERE evaluation_id = :id AND used_at IS NULL AND revoked_at IS NULL');
            $revoke->execute(['reason' => 'ออกลิงก์ใหม่', 'id' => $row['id']]);
            $insert = $this->db->prepare('INSERT INTO signing_tokens (evaluation_id, version_no, token_hash) VALUES (:id, :version, :hash)');
            $insert->execute(['id' => $row['id'], 'version' => $row['current_version'], 'hash' => hash('sha256', $token, true)]);
            $this->audit((int) $account['id'], 'signing_link.created', 'evaluation', (string) $row['document_no'], null, null, $request);
            $this->db->commit();
        } catch (\Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
        Response::json(['token' => $token]);
    }

    /** @param array<string, string> $params */
    public function signingView(Request $request, array $params): void
    {
        $row = $this->findByToken((string) ($params['token'] ?? ''));
        Response::json(['record' => [
            'id' => $row['document_no'],
            'teacherName' => $this->fullName($row, 'teacher'),
            'evaluatorName' => $this->fullName($row, 'evaluator'),
            'subject' => $row['subject_name'],
            'subjectCode' => $row['subject_code'] ?? '',
            'classroom' => $row['classroom'],
            'date' => $row['supervision_date'],
            'startTime' => substr((string) $row['start_time'], 0, 5),
            'endTime' => substr((string) $row['end_time'], 0, 5),
        ]]);
    }

    /** @param array<string, string> $params */
    public function sign(Request $request, array $params): void
    {
        $row = $this->findByToken((string) ($params['token'] ?? ''));
        $body = $request->json(3 * 1024 * 1024);
        $signature = (string) ($body['signatureDataUrl'] ?? '');
        if ($signature === '') {
            Response::error('SIGNATURE_REQUIRED', 'กรุณาลงลายเซ็น', 422);
        }
        $this->db->beginTransaction();
        try {
            $this->saveSignature((int) $row['id'], (int) $row['current_version'], 'recipient', $signature, $request);
            $tokenUpdate = $this->db->prepare('UPDATE signing_tokens SET used_at = UTC_TIMESTAMP() WHERE id = :token_id AND used_at IS NULL AND revoked_at IS NULL');
            $tokenUpdate->execute(['token_id' => $row['token_id']]);
            if ($tokenUpdate->rowCount() !== 1) {
                throw new RuntimeException('SIGNING_TOKEN_ALREADY_USED');
            }
            $update = $this->db->prepare("UPDATE evaluations SET status = 'completed', locked_at = UTC_TIMESTAMP(), updated_at = UTC_TIMESTAMP() WHERE id = :id");
            $update->execute(['id' => $row['id']]);
            $this->snapshot((int) $row['id'], (int) $row['current_version'], (int) $row['created_by'], 'ลงนามครบ');
            $this->audit(null, 'evaluation.recipient_signed', 'evaluation', (string) $row['document_no'], null, null, $request);
            $this->db->commit();
        } catch (\Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
        Response::json(['success' => true]);
    }

    /** @param array<string, string> $params */
    public function unlock(Request $request, array $params): void
    {
        $account = $this->requireAdmin();
        $body = $request->json();
        $reason = trim((string) ($body['reason'] ?? ''));
        if ($reason === '') {
            Response::error('REASON_REQUIRED', 'กรุณาระบุเหตุผล', 422);
        }
        $row = $this->findByDocument((string) ($params['id'] ?? ''));
        $this->auth->requireCsrf($request);
        $this->db->beginTransaction();
        try {
            $this->snapshot((int) $row['id'], (int) $row['current_version'], (int) $account['id'], $reason);
            $this->db->prepare('UPDATE signatures SET revoked_at = UTC_TIMESTAMP(), revoked_reason = :reason WHERE evaluation_id = :id AND revoked_at IS NULL')->execute(['reason' => $reason, 'id' => $row['id']]);
            $this->db->prepare('UPDATE signing_tokens SET revoked_at = UTC_TIMESTAMP(), revoked_reason = :reason WHERE evaluation_id = :id AND revoked_at IS NULL')->execute(['reason' => $reason, 'id' => $row['id']]);
            $this->db->prepare("UPDATE evaluations SET status = 'draft', current_version = current_version + 1, locked_at = NULL, score_edit_locked = 0, updated_at = UTC_TIMESTAMP() WHERE id = :id")->execute(['id' => $row['id']]);
            $this->audit((int) $account['id'], 'evaluation.unlocked', 'evaluation', (string) $row['document_no'], null, ['reason' => $reason], $request);
            $this->db->commit();
        } catch (\Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
        Response::json(['record' => $this->recordFromRow($this->findByDocument((string) $row['document_no']), true)]);
    }

    /** @param array<string, string> $params */
    public function cancel(Request $request, array $params): void
    {
        $account = $this->requireAdmin();
        $body = $request->json();
        $reason = trim((string) ($body['reason'] ?? ''));
        if ($reason === '') {
            Response::error('REASON_REQUIRED', 'กรุณาระบุเหตุผล', 422);
        }
        $row = $this->findByDocument((string) ($params['id'] ?? ''));
        $this->auth->requireCsrf($request);
        $this->db->beginTransaction();
        try {
            $this->db->prepare('UPDATE signing_tokens SET revoked_at = UTC_TIMESTAMP(), revoked_reason = :reason WHERE evaluation_id = :id AND revoked_at IS NULL')->execute(['reason' => $reason, 'id' => $row['id']]);
            $this->db->prepare("UPDATE evaluations SET status = 'cancelled', cancelled_at = UTC_TIMESTAMP(), cancellation_reason = :reason, updated_at = UTC_TIMESTAMP() WHERE id = :id")->execute(['reason' => $reason, 'id' => $row['id']]);
            $this->audit((int) $account['id'], 'evaluation.cancelled', 'evaluation', (string) $row['document_no'], null, ['reason' => $reason], $request);
            $this->db->commit();
        } catch (\Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
        Response::json(['record' => $this->recordFromRow($this->findByDocument((string) $row['document_no']), true)]);
    }

    /** @param array<string, string> $params */
    public function delete(Request $request, array $params): void
    {
        $account = $this->requireAdmin();
        $body = $request->json();
        $reason = trim((string) ($body['reason'] ?? ''));
        if ($reason === '') { Response::error('REASON_REQUIRED', 'กรุณาระบุเหตุผลในการลบ', 422); }
        $row = $this->findByDocument((string) ($params['id'] ?? ''));
        $this->auth->requireCsrf($request);
        $this->db->beginTransaction();
        try {
            $this->db->prepare('DELETE FROM signatures WHERE evaluation_id=:id')->execute(['id'=>$row['id']]);
            $this->db->prepare('DELETE FROM evaluation_versions WHERE evaluation_id=:id')->execute(['id'=>$row['id']]);
            $this->db->prepare('DELETE FROM evaluations WHERE id=:id')->execute(['id'=>$row['id']]);
            $this->audit((int)$account['id'], 'evaluation.deleted', 'evaluation', (string)$row['document_no'], ['status'=>$row['status']], ['reason'=>$reason], $request);
            $this->db->commit();
        } catch (\Throwable $error) { $this->db->rollBack(); throw $error; }
        $this->removeEvaluationFiles((int)$row['id']);
        Response::json(['success'=>true,'documentNo'=>$row['document_no']]);
    }

    /** @param array<string, mixed> $body @param array<string, mixed> $account @param array<string, mixed>|null $existing */
    private function persist(array $body, array $account, ?array $existing, Request $request): array
    {
        $status = (string) ($body['status'] ?? 'draft');
        if (!in_array($status, ['draft', 'awaiting-signature', 'completed'], true)) {
            Response::error('INVALID_STATUS', 'สถานะเอกสารไม่ถูกต้อง', 422);
        }
        $scores = is_array($body['scores'] ?? null) ? $body['scores'] : [];
        if ($status !== 'draft' && (count($scores) !== 25 || trim((string) ($body['evaluatorSignatureDataUrl'] ?? '')) === '')) {
            Response::error('INCOMPLETE_EVALUATION', 'แบบนิเทศยังไม่ครบถ้วน', 422);
        }
        $evaluator = $this->splitName((string) ($body['evaluatorName'] ?? ''));
        $teacher = $this->splitName((string) ($body['teacherName'] ?? ''));
        if ($status !== 'draft' && ($evaluator['first'] === '' || $teacher['first'] === '' || trim((string) ($body['subject'] ?? '')) === '' || trim((string) ($body['classroom'] ?? '')) === '')) {
            Response::error('REQUIRED_FIELDS_MISSING', 'กรุณากรอกข้อมูลบังคับให้ครบ', 422);
        }
        if ($status !== 'draft' && mb_strtolower($evaluator['first'] . $evaluator['last']) === mb_strtolower($teacher['first'] . $teacher['last'])) {
            Response::error('SELF_EVALUATION_NOT_ALLOWED', 'ห้ามประเมินตนเอง', 422);
        }

        $this->auth->requireCsrf($request);
        $this->db->beginTransaction();
        try {
            if ($existing === null) {
                $year = max(2500, min(3000, (int) ($body['academicYear'] ?? 0)));
                $documentNo = $this->nextDocumentNo($year);
                $insert = $this->db->prepare("INSERT INTO evaluations (document_no, term, academic_year, supervision_date, start_time, end_time, evaluator_title, evaluator_first_name, evaluator_last_name, evaluator_position, teacher_title, teacher_first_name, teacher_last_name, teacher_position, subject_name, subject_code, classroom, strengths, improvements, additional_notes, status, created_by, locked_at) VALUES (:document_no, :term, :year, :date, :start_time, :end_time, :evaluator_title, :evaluator_first, :evaluator_last, :evaluator_position, :teacher_title, :teacher_first, :teacher_last, :teacher_position, :subject, :subject_code, :classroom, :strengths, :improvements, :notes, :status, :created_by, :locked_at)");
                $id = null;
            } else {
                $documentNo = (string) $existing['document_no'];
                $id = (int) $existing['id'];
                $insert = $this->db->prepare("UPDATE evaluations SET term=:term, academic_year=:year, supervision_date=:date, start_time=:start_time, end_time=:end_time, evaluator_title=:evaluator_title, evaluator_first_name=:evaluator_first, evaluator_last_name=:evaluator_last, evaluator_position=:evaluator_position, teacher_title=:teacher_title, teacher_first_name=:teacher_first, teacher_last_name=:teacher_last, teacher_position=:teacher_position, subject_name=:subject, subject_code=:subject_code, classroom=:classroom, strengths=:strengths, improvements=:improvements, additional_notes=:notes, status=:status, locked_at=:locked_at, updated_at=UTC_TIMESTAMP() WHERE id=:id");
            }
            $values = [
                'term' => max(1, min(2, (int) ($body['term'] ?? 1))), 'year' => (int) ($body['academicYear'] ?? 2569),
                'date' => (string) ($body['date'] ?? date('Y-m-d')), 'start_time' => (string) ($body['startTime'] ?? '08:30'), 'end_time' => (string) ($body['endTime'] ?? '09:30'),
                'evaluator_title' => $evaluator['title'], 'evaluator_first' => $evaluator['first'], 'evaluator_last' => $evaluator['last'], 'evaluator_position' => (string) ($body['evaluatorPosition'] ?? ''),
                'teacher_title' => $teacher['title'], 'teacher_first' => $teacher['first'], 'teacher_last' => $teacher['last'], 'teacher_position' => (string) ($body['teacherPosition'] ?? 'ครู'),
                'subject' => (string) ($body['subject'] ?? ''), 'subject_code' => (string) ($body['subjectCode'] ?? ''), 'classroom' => (string) ($body['classroom'] ?? ''),
                'strengths' => (string) ($body['strengths'] ?? ''), 'improvements' => (string) ($body['improvements'] ?? ''), 'notes' => (string) ($body['additionalNotes'] ?? ''),
                'status' => $status, 'locked_at' => $status === 'completed' ? gmdate('Y-m-d H:i:s') : null,
            ];
            if ($existing === null) {
                $values += ['document_no' => $documentNo, 'created_by' => $account['id']];
            } else {
                $values['id'] = $id;
            }
            $insert->execute($values);
            $id ??= (int) $this->db->lastInsertId();

            $this->db->prepare('DELETE FROM evaluation_scores WHERE evaluation_id = :id')->execute(['id' => $id]);
            $scoreInsert = $this->db->prepare('INSERT INTO evaluation_scores (evaluation_id, item_code, section_code, score) VALUES (:id, :code, :section, :score)');
            foreach ($scores as $code => $score) {
                if (!preg_match('/^[1-4]\.\d{1,2}$/', (string) $code) || (int) $score < 1 || (int) $score > 5) {
                    continue;
                }
                $scoreInsert->execute(['id' => $id, 'code' => $code, 'section' => (int) explode('.', (string) $code)[0], 'score' => (int) $score]);
            }
            $this->replaceImages($id, (array) ($body['imageNames'] ?? []), (array) ($body['imageDataUrls'] ?? []));
            if (trim((string) ($body['evaluatorSignatureDataUrl'] ?? '')) !== '') {
                $this->saveSignature($id, (int) ($existing['current_version'] ?? 1), 'evaluator', (string) $body['evaluatorSignatureDataUrl'], $request);
            }
            if (trim((string) ($body['recipientSignatureDataUrl'] ?? '')) !== '') {
                $this->saveSignature($id, (int) ($existing['current_version'] ?? 1), 'recipient', (string) $body['recipientSignatureDataUrl'], $request);
            }
            if ($status === 'completed') {
                $this->snapshot($id, (int) ($existing['current_version'] ?? 1), (int) $account['id'], 'ลงนามบนเครื่องเดียวกัน');
            }
            $this->audit((int) $account['id'], $existing === null ? 'evaluation.created' : 'evaluation.updated', 'evaluation', $documentNo, null, ['status' => $status], $request);
            $this->db->commit();
        } catch (\Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
        $savedRow = $this->findByDocument($documentNo);
        $canViewScores = $account['role'] !== 'teacher'
            || ($savedRow['status'] === 'draft' && (int) ($savedRow['score_edit_locked'] ?? 0) === 0);
        return $this->recordFromRow($savedRow, true, $canViewScores);
    }

    /** @param array<string, mixed> $account @return array<string, mixed> */
    private function findAuthorized(string $documentNo, array $account): array
    {
        $row = $this->findByDocument($documentNo);
        if (!$this->canViewAllEvaluations($account) && (int) $row['created_by'] !== (int) $account['id']) {
            Response::error('FORBIDDEN', 'ไม่มีสิทธิ์เข้าถึงเอกสารนี้', 403);
        }
        return $row;
    }

    /** @return array<string, mixed> */
    private function canViewAllEvaluations(array $account): bool
    {
        return $account['role'] === 'admin';
    }

    private function findByDocument(string $documentNo): array
    {
        $statement = $this->db->prepare('SELECT e.*, a.username AS account_username, a.display_name AS account_name FROM evaluations e JOIN accounts a ON a.id=e.created_by WHERE e.document_no=:document_no LIMIT 1');
        $statement->execute(['document_no' => $documentNo]);
        $row = $statement->fetch();
        if (!is_array($row)) {
            Response::error('DOCUMENT_NOT_FOUND', 'ไม่พบเอกสาร', 404);
        }
        return $row;
    }

    /** @return array<string, mixed> */
    private function findByToken(string $token): array
    {
        if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
            Response::error('SIGNING_LINK_INVALID', 'ลิงก์ลงนามไม่ถูกต้องหรือถูกยกเลิกแล้ว', 404);
        }
        $statement = $this->db->prepare("SELECT e.*, t.id AS token_id FROM signing_tokens t JOIN evaluations e ON e.id=t.evaluation_id WHERE t.token_hash=:hash AND t.used_at IS NULL AND t.revoked_at IS NULL AND e.status='awaiting-signature' LIMIT 1");
        $statement->execute(['hash' => hash('sha256', $token, true)]);
        $row = $statement->fetch();
        if (!is_array($row)) {
            Response::error('SIGNING_LINK_INVALID', 'ลิงก์ลงนามไม่ถูกต้องหรือถูกยกเลิกแล้ว', 404);
        }
        return $row;
    }

    /** @return array<string, mixed> */
    private function recordFromRow(array $row, bool $detail, bool $includeScores = true): array
    {
        $scores = $includeScores ? $this->scoresForEvaluation((int) $row['id']) : [];
        $images = $this->db->prepare('SELECT original_name, storage_path, mime_type FROM evaluation_images WHERE evaluation_id=:id ORDER BY sort_order,id');
        $images->execute(['id' => $row['id']]);
        $imageNames = [];
        $imageData = [];
        foreach ($images->fetchAll() as $image) {
            $imageNames[] = $image['original_name'];
            if ($detail && is_file($image['storage_path'])) {
                $imageData[] = 'data:' . $image['mime_type'] . ';base64,' . base64_encode((string) file_get_contents($image['storage_path']));
            }
        }
        $signatures = [];
        if ($detail) {
            $signatureStatement = $this->db->prepare('SELECT signer_type, storage_path, mime_type FROM signatures WHERE evaluation_id=:id AND version_no=:version AND revoked_at IS NULL');
            $signatureStatement->execute(['id' => $row['id'], 'version' => $row['current_version']]);
            foreach ($signatureStatement->fetchAll() as $signature) {
                if (is_file($signature['storage_path'])) {
                    $signatures[$signature['signer_type']] = 'data:' . $signature['mime_type'] . ';base64,' . base64_encode((string) file_get_contents($signature['storage_path']));
                }
            }
        }
        return [
            'id' => $row['document_no'], 'term' => (int) $row['term'], 'academicYear' => (int) $row['academic_year'], 'date' => $row['supervision_date'],
            'startTime' => substr((string) $row['start_time'], 0, 5), 'endTime' => substr((string) $row['end_time'], 0, 5),
            'evaluatorName' => $this->fullName($row, 'evaluator'), 'evaluatorPosition' => $row['evaluator_position'],
            'teacherName' => $this->fullName($row, 'teacher'), 'teacherPosition' => $row['teacher_position'],
            'subject' => $row['subject_name'], 'subjectCode' => $row['subject_code'] ?? '', 'classroom' => $row['classroom'],
            'account' => $row['account_username'] ?? '', 'accountName' => $row['account_name'] ?? '', 'scores' => $scores,
            'strengths' => $row['strengths'], 'improvements' => $row['improvements'], 'additionalNotes' => $row['additional_notes'] ?? '',
            'imageNames' => $imageNames, 'imageDataUrls' => $imageData,
            'evaluatorSignatureDataUrl' => $signatures['evaluator'] ?? null, 'recipientSignatureDataUrl' => $signatures['recipient'] ?? null,
            'status' => $row['status'], 'updatedAt' => $row['updated_at'], 'version' => (int) $row['current_version'],
            'cancellationReason' => $row['cancellation_reason'] ?? null,
            'scoreEditLocked' => (bool) ($row['score_edit_locked'] ?? false),
            'scoreEditRequestStatus' => $this->scoreRequestStatus((int) $row['id']),
        ];
    }

    /** @return array<string, int> */
    private function scoresForEvaluation(int $evaluationId): array
    {
        $statement = $this->db->prepare('SELECT item_code, score FROM evaluation_scores WHERE evaluation_id=:id ORDER BY item_code');
        $statement->execute(['id' => $evaluationId]);
        $scores = [];
        foreach ($statement->fetchAll() as $score) {
            $scores[(string) $score['item_code']] = (int) $score['score'];
        }
        return $scores;
    }

    /** @param array<string, mixed> $row */
    private function reopenForEdit(array $row, int $accountId, string $reason, bool $lockScores, Request $request): void
    {
        $this->db->beginTransaction();
        try {
            $this->snapshot((int)$row['id'], (int)$row['current_version'], $accountId, $reason);
            $this->db->prepare('UPDATE signatures SET revoked_at=UTC_TIMESTAMP(),revoked_reason=:reason WHERE evaluation_id=:id AND revoked_at IS NULL')->execute(['reason'=>$reason,'id'=>$row['id']]);
            $this->db->prepare('UPDATE signing_tokens SET revoked_at=UTC_TIMESTAMP(),revoked_reason=:reason WHERE evaluation_id=:id AND revoked_at IS NULL')->execute(['reason'=>$reason,'id'=>$row['id']]);
            $this->db->prepare("UPDATE evaluations SET status='draft',current_version=current_version+1,locked_at=NULL,score_edit_locked=:locked,updated_at=UTC_TIMESTAMP() WHERE id=:id")->execute(['locked'=>$lockScores ? 1 : 0,'id'=>$row['id']]);
            $this->audit($accountId, 'evaluation.reopened', 'evaluation', (string)$row['document_no'], null, ['reason'=>$reason,'scoreEditLocked'=>$lockScores], $request);
            $this->db->commit();
        } catch (\Throwable $error) { $this->db->rollBack(); throw $error; }
    }

    /** @param array<string, mixed> $incoming */
    private function scoresChanged(int $evaluationId, array $incoming): bool
    {
        $statement = $this->db->prepare('SELECT item_code,score FROM evaluation_scores WHERE evaluation_id=:id ORDER BY item_code');
        $statement->execute(['id'=>$evaluationId]);
        $current = [];
        foreach ($statement->fetchAll() as $row) { $current[(string)$row['item_code']] = (int)$row['score']; }
        $next = [];
        foreach ($incoming as $code=>$score) { $next[(string)$code] = (int)$score; }
        ksort($current); ksort($next);
        return $current !== $next;
    }

    private function scoreRequestStatus(int $evaluationId): ?string
    {
        $statement = $this->db->prepare('SELECT status FROM score_edit_requests WHERE evaluation_id=:id ORDER BY id DESC LIMIT 1');
        $statement->execute(['id'=>$evaluationId]);
        $status = $statement->fetchColumn();
        return is_string($status) ? $status : null;
    }

    private function removeEvaluationFiles(int $evaluationId): void
    {
        $base = realpath($this->storageRoot);
        $target = realpath($this->storageRoot . DIRECTORY_SEPARATOR . 'evaluations' . DIRECTORY_SEPARATOR . $evaluationId);
        if ($base === false || $target === false || !str_starts_with($target, rtrim($base, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR)) { return; }
        $iterator = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($target, \FilesystemIterator::SKIP_DOTS), \RecursiveIteratorIterator::CHILD_FIRST);
        foreach ($iterator as $item) { $item->isDir() && !$item->isLink() ? rmdir($item->getPathname()) : unlink($item->getPathname()); }
        rmdir($target);
    }

    private function nextDocumentNo(int $year): string
    {
        $statement = $this->db->prepare("SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(document_no, '-', -1) AS UNSIGNED)),0) FROM evaluations WHERE academic_year=:year FOR UPDATE");
        $statement->execute(['year' => $year]);
        return sprintf('EV-%d-%03d', $year, (int) $statement->fetchColumn() + 1);
    }

    /** @param list<mixed> $names @param list<mixed> $dataUrls */
    private function replaceImages(int $evaluationId, array $names, array $dataUrls): void
    {
        $this->db->prepare('DELETE FROM evaluation_images WHERE evaluation_id=:id')->execute(['id' => $evaluationId]);
        $insert = $this->db->prepare('INSERT INTO evaluation_images (evaluation_id, original_name, storage_path, mime_type, byte_size, sha256, sort_order) VALUES (:id,:name,:path,:mime,:size,:hash,:sort)');
        foreach (array_slice($dataUrls, 0, 5) as $index => $dataUrl) {
            [$mime, $binary] = $this->decodeDataUrl((string) $dataUrl, 3 * 1024 * 1024, ['image/jpeg', 'image/png', 'image/webp']);
            $extension = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$mime];
            $directory = $this->storageRoot . DIRECTORY_SEPARATOR . 'evaluations' . DIRECTORY_SEPARATOR . $evaluationId . DIRECTORY_SEPARATOR . 'images';
            if (!is_dir($directory)) { mkdir($directory, 0770, true); }
            $path = $directory . DIRECTORY_SEPARATOR . bin2hex(random_bytes(16)) . '.' . $extension;
            file_put_contents($path, $binary, LOCK_EX);
            $insert->execute(['id' => $evaluationId, 'name' => substr((string) ($names[$index] ?? "image-{$index}.{$extension}"), 0, 255), 'path' => $path, 'mime' => $mime, 'size' => strlen($binary), 'hash' => hash('sha256', $binary), 'sort' => $index]);
        }
    }

    private function saveSignature(int $evaluationId, int $version, string $type, string $dataUrl, Request $request): void
    {
        [$mime, $binary] = $this->decodeDataUrl($dataUrl, 2 * 1024 * 1024, ['image/png']);
        $directory = $this->storageRoot . DIRECTORY_SEPARATOR . 'evaluations' . DIRECTORY_SEPARATOR . $evaluationId . DIRECTORY_SEPARATOR . 'signatures';
        if (!is_dir($directory)) { mkdir($directory, 0770, true); }
        $path = $directory . DIRECTORY_SEPARATOR . $type . '-v' . $version . '-' . bin2hex(random_bytes(8)) . '.png';
        file_put_contents($path, $binary, LOCK_EX);
        $statement = $this->db->prepare('INSERT INTO signatures (evaluation_id,version_no,signer_type,storage_path,mime_type,sha256,ip_address,user_agent) VALUES (:id,:version,:type,:path,:mime,:hash,:ip,:agent) ON DUPLICATE KEY UPDATE storage_path=VALUES(storage_path), mime_type=VALUES(mime_type), sha256=VALUES(sha256), signed_at=UTC_TIMESTAMP(), ip_address=VALUES(ip_address), user_agent=VALUES(user_agent), revoked_at=NULL, revoked_reason=NULL');
        $statement->execute(['id' => $evaluationId, 'version' => $version, 'type' => $type, 'path' => $path, 'mime' => $mime, 'hash' => hash('sha256', $binary), 'ip' => $request->ip(), 'agent' => $request->userAgent()]);
    }

    /** @param list<string> $allowed @return array{0:string,1:string} */
    private function decodeDataUrl(string $dataUrl, int $maxBytes, array $allowed): array
    {
        if (!preg_match('#^data:([a-z0-9/+.-]+);base64,(.+)$#s', $dataUrl, $match) || !in_array($match[1], $allowed, true)) {
            Response::error('INVALID_FILE', 'ชนิดไฟล์ไม่ถูกต้อง', 422);
        }
        $binary = base64_decode($match[2], true);
        if ($binary === false || strlen($binary) > $maxBytes) {
            Response::error('INVALID_FILE', 'ไฟล์ไม่ถูกต้องหรือมีขนาดใหญ่เกินกำหนด', 422);
        }
        return [$match[1], $binary];
    }

    private function snapshot(int $evaluationId, int $version, int $accountId, string $reason): void
    {
        $row = $this->db->query('SELECT * FROM evaluations WHERE id=' . $evaluationId)->fetch();
        $scores = $this->db->query('SELECT item_code,score FROM evaluation_scores WHERE evaluation_id=' . $evaluationId)->fetchAll();
        $json = json_encode(['evaluation' => $row, 'scores' => $scores], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $statement = $this->db->prepare('INSERT IGNORE INTO evaluation_versions (evaluation_id,version_no,snapshot_json,snapshot_sha256,change_reason,created_by) VALUES (:id,:version,:json,:hash,:reason,:account)');
        $statement->execute(['id' => $evaluationId, 'version' => $version, 'json' => $json, 'hash' => hash('sha256', $json), 'reason' => $reason, 'account' => $accountId]);
    }

    /** @return array<string, mixed> */
    private function requireAccount(): array
    {
        $account = $this->auth->current();
        if ($account === null) { Response::error('UNAUTHENTICATED', 'กรุณาเข้าสู่ระบบ', 401); }
        return $account;
    }

    /** @return array<string, mixed> */
    private function requireAdmin(): array
    {
        $account = $this->requireAccount();
        if ($account['role'] !== 'admin') { Response::error('FORBIDDEN', 'สำหรับผู้ดูแลระบบเท่านั้น', 403); }
        return $account;
    }

    /** @return array{title:string,first:string,last:string} */
    private function splitName(string $name): array
    {
        $name = trim($name);
        $title = '';
        foreach (['ว่าที่ร้อยตรี', 'นางสาว', 'นาง', 'นาย'] as $candidate) {
            if (str_starts_with($name, $candidate)) { $title = $candidate; $name = trim(substr($name, strlen($candidate))); break; }
        }
        $parts = preg_split('/\s+/u', $name, 2) ?: [];
        return ['title' => $title, 'first' => $parts[0] ?? '', 'last' => $parts[1] ?? ''];
    }

    private function fullName(array $row, string $prefix): string
    {
        return trim($row[$prefix . '_title'] . $row[$prefix . '_first_name'] . ' ' . $row[$prefix . '_last_name']);
    }

    /** @param array<string, mixed>|null $old @param array<string, mixed>|null $new */
    private function audit(?int $accountId, string $action, string $entityType, string $entityId, ?array $old, ?array $new, Request $request): void
    {
        $statement = $this->db->prepare('INSERT INTO audit_logs (account_id,action,entity_type,entity_id,old_values,new_values,ip_address,user_agent) VALUES (:account,:action,:type,:entity,:old_values,:new_values,:ip,:agent)');
        $statement->execute(['account' => $accountId, 'action' => $action, 'type' => $entityType, 'entity' => $entityId, 'old_values' => $old ? json_encode($old, JSON_UNESCAPED_UNICODE) : null, 'new_values' => $new ? json_encode($new, JSON_UNESCAPED_UNICODE) : null, 'ip' => $request->ip(), 'agent' => $request->userAgent()]);
    }
}

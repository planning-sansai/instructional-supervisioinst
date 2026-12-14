CREATE TABLE IF NOT EXISTS schema_migrations (
    migration VARCHAR(150) PRIMARY KEY,
    applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accounts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    display_name VARCHAR(150) NOT NULL,
    role ENUM('teacher', 'management', 'admin') NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    password_changed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_accounts_role_active (role, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluations (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    document_no VARCHAR(40) NOT NULL UNIQUE,
    term TINYINT UNSIGNED NOT NULL,
    academic_year SMALLINT UNSIGNED NOT NULL,
    supervision_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    evaluator_title VARCHAR(30) NOT NULL,
    evaluator_first_name VARCHAR(100) NOT NULL,
    evaluator_last_name VARCHAR(100) NOT NULL,
    evaluator_position VARCHAR(100) NOT NULL,
    teacher_title VARCHAR(30) NOT NULL,
    teacher_first_name VARCHAR(100) NOT NULL,
    teacher_last_name VARCHAR(100) NOT NULL,
    teacher_position VARCHAR(100) NOT NULL,
    subject_name VARCHAR(200) NOT NULL,
    subject_code VARCHAR(50) NULL,
    classroom VARCHAR(100) NOT NULL,
    strengths TEXT NOT NULL,
    improvements TEXT NOT NULL,
    additional_notes TEXT NULL,
    status ENUM('draft', 'awaiting-signature', 'completed', 'cancelled') NOT NULL DEFAULT 'draft',
    score_edit_locked TINYINT(1) NOT NULL DEFAULT 0,
    current_version INT UNSIGNED NOT NULL DEFAULT 1,
    created_by BIGINT UNSIGNED NOT NULL,
    locked_at DATETIME NULL,
    cancelled_at DATETIME NULL,
    cancellation_reason VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_evaluations_created_by FOREIGN KEY (created_by) REFERENCES accounts(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    INDEX idx_evaluations_period (academic_year, term),
    INDEX idx_evaluations_status (status),
    INDEX idx_evaluations_teacher (teacher_last_name, teacher_first_name),
    INDEX idx_evaluations_created_by (created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS score_edit_requests (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    evaluation_id BIGINT UNSIGNED NOT NULL,
    requested_by BIGINT UNSIGNED NOT NULL,
    reason VARCHAR(500) NOT NULL,
    status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    reviewed_by BIGINT UNSIGNED NULL,
    reviewed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_score_request_evaluation FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_score_request_requester FOREIGN KEY (requested_by) REFERENCES accounts(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT fk_score_request_reviewer FOREIGN KEY (reviewed_by) REFERENCES accounts(id) ON UPDATE RESTRICT ON DELETE SET NULL,
    INDEX idx_score_requests_status_time (status, created_at),
    INDEX idx_score_requests_evaluation (evaluation_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluation_scores (
    evaluation_id BIGINT UNSIGNED NOT NULL,
    item_code VARCHAR(10) NOT NULL,
    section_code TINYINT UNSIGNED NOT NULL,
    score TINYINT UNSIGNED NOT NULL,
    PRIMARY KEY (evaluation_id, item_code),
    CONSTRAINT fk_scores_evaluation FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT chk_scores_value CHECK (score BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluation_images (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    evaluation_id BIGINT UNSIGNED NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    storage_path VARCHAR(500) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    byte_size INT UNSIGNED NOT NULL,
    sha256 CHAR(64) NOT NULL,
    sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_images_evaluation FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON UPDATE CASCADE ON DELETE CASCADE,
    INDEX idx_images_evaluation_sort (evaluation_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS signatures (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    evaluation_id BIGINT UNSIGNED NOT NULL,
    version_no INT UNSIGNED NOT NULL,
    signer_type ENUM('evaluator', 'recipient') NOT NULL,
    storage_path VARCHAR(500) NOT NULL,
    mime_type VARCHAR(100) NOT NULL DEFAULT 'image/png',
    sha256 CHAR(64) NOT NULL,
    signed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ip_address VARCHAR(45) NULL,
    user_agent VARCHAR(500) NULL,
    revoked_at DATETIME NULL,
    revoked_reason VARCHAR(500) NULL,
    CONSTRAINT fk_signatures_evaluation FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    UNIQUE KEY uq_signature_version_signer (evaluation_id, version_no, signer_type),
    INDEX idx_signatures_active (evaluation_id, revoked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS signing_tokens (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    evaluation_id BIGINT UNSIGNED NOT NULL,
    version_no INT UNSIGNED NOT NULL,
    token_hash BINARY(32) NOT NULL UNIQUE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    used_at DATETIME NULL,
    revoked_at DATETIME NULL,
    revoked_reason VARCHAR(500) NULL,
    CONSTRAINT fk_tokens_evaluation FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON UPDATE CASCADE ON DELETE CASCADE,
    INDEX idx_tokens_evaluation_active (evaluation_id, revoked_at, used_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluation_versions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    evaluation_id BIGINT UNSIGNED NOT NULL,
    version_no INT UNSIGNED NOT NULL,
    snapshot_json JSON NOT NULL,
    snapshot_sha256 CHAR(64) NOT NULL,
    change_reason VARCHAR(500) NULL,
    created_by BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_versions_evaluation FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_versions_created_by FOREIGN KEY (created_by) REFERENCES accounts(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    UNIQUE KEY uq_evaluation_version (evaluation_id, version_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    account_id BIGINT UNSIGNED NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id VARCHAR(100) NULL,
    old_values JSON NULL,
    new_values JSON NULL,
    ip_address VARCHAR(45) NULL,
    user_agent VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_account FOREIGN KEY (account_id) REFERENCES accounts(id) ON UPDATE RESTRICT ON DELETE SET NULL,
    INDEX idx_audit_entity (entity_type, entity_id),
    INDEX idx_audit_account_time (account_id, created_at),
    INDEX idx_audit_action_time (action, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL,
    ip_hash BINARY(32) NOT NULL,
    failed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_login_attempt_lookup (username, ip_hash, failed_at),
    INDEX idx_login_attempt_cleanup (failed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO schema_migrations (migration) VALUES ('001_initial_schema');

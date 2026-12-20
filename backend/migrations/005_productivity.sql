-- ============================================================================
-- DEVNAJI Platform — Phase 2 Productivity & CRM (005_productivity.sql)
-- ADDITIVE ONLY: adds columns and new tables. No DROP, no data rewrite.
-- Existing rows keep their values; new columns get safe defaults / NULL.
-- ============================================================================

SET NAMES utf8mb4;

-- 1. Inquiries: priority, internal notes, follow-up reminder date
ALTER TABLE inquiries
  ADD COLUMN priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium' AFTER status,
  ADD COLUMN internal_notes TEXT NULL AFTER message,
  ADD COLUMN follow_up_at DATE NULL AFTER internal_notes,
  ADD KEY idx_inquiries_follow_up (follow_up_at);

-- 2. Tasks: optional project, assignee, progress, board order, archive
ALTER TABLE tasks
  MODIFY project_id INT UNSIGNED NULL,
  ADD COLUMN assignee_id INT UNSIGNED NULL AFTER project_id,
  ADD COLUMN progress TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER priority,
  ADD COLUMN sort_order INT NOT NULL DEFAULT 0 AFTER progress,
  ADD COLUMN archived_at DATETIME NULL AFTER due_date,
  ADD KEY idx_tasks_due (due_date),
  ADD KEY idx_tasks_assignee (assignee_id),
  ADD CONSTRAINT fk_tasks_assignee FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL;

-- 3. Client contact history (calls, meetings, emails, notes)
CREATE TABLE IF NOT EXISTS client_activities (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  client_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  type ENUM('note', 'call', 'email', 'meeting', 'whatsapp') NOT NULL DEFAULT 'note',
  body TEXT NOT NULL,
  occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_client_activities_client (client_id, occurred_at),
  CONSTRAINT fk_client_activities_client FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE,
  CONSTRAINT fk_client_activities_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Ledger transactions (dated payments / expenses → monthly reports)
CREATE TABLE IF NOT EXISTS finance_transactions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  finance_id INT UNSIGNED NOT NULL,
  type ENUM('payment', 'expense') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  note VARCHAR(255) NULL,
  occurred_on DATE NOT NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_fin_tx_finance (finance_id),
  KEY idx_fin_tx_date (occurred_on),
  CONSTRAINT fk_fin_tx_finance FOREIGN KEY (finance_id) REFERENCES project_finances(id) ON DELETE CASCADE,
  CONSTRAINT fk_fin_tx_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Notes & knowledge (private notes visible to their owner only)
CREATE TABLE IF NOT EXISTS notes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  body MEDIUMTEXT NULL,
  folder VARCHAR(80) NULL,
  is_favorite TINYINT(1) NOT NULL DEFAULT 0,
  is_private TINYINT(1) NOT NULL DEFAULT 0,
  archived_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_notes_user (user_id),
  KEY idx_notes_folder (folder),
  CONSTRAINT fk_notes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Calendar events (meetings, appointments, reminders)
CREATE TABLE IF NOT EXISTS events (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  type ENUM('meeting', 'appointment', 'reminder', 'deadline') NOT NULL DEFAULT 'meeting',
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NULL,
  all_day TINYINT(1) NOT NULL DEFAULT 0,
  recurrence ENUM('none', 'daily', 'weekly', 'monthly') NOT NULL DEFAULT 'none',
  client_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_events_starts (starts_at),
  CONSTRAINT fk_events_client FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL,
  CONSTRAINT fk_events_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Per-user notification read state (notifications themselves are derived live from data)
CREATE TABLE IF NOT EXISTS notification_reads (
  user_id INT UNSIGNED NOT NULL,
  notif_key VARCHAR(80) NOT NULL,
  read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, notif_key),
  CONSTRAINT fk_notif_reads_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Per-user preferences (theme, language, dashboard widgets, notification prefs, recent items)
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id INT UNSIGNED PRIMARY KEY,
  prefs JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_user_prefs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Reusable task templates (checklists applied to a project in one click)
CREATE TABLE IF NOT EXISTS task_templates (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  items JSON NOT NULL COMMENT 'Array of {title, priority, offset_days}',
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_task_templates_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

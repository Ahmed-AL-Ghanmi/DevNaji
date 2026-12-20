# DATABASE CHANGELOG

## Phase 2 (branch feat/admin-phase2): migration 005 + UTC sessions
Applied automatically at server start, like 001–004. **Additive only:** no DROP, no DELETE, no data rewrite. Existing rows keep their values.

| Change | Why |
|---|---|
| `inquiries`: `priority` ENUM default 'medium', `internal_notes` TEXT NULL, `follow_up_at` DATE NULL, index on `follow_up_at` | Request priority, private notes, follow-up reminders |
| `tasks`: `project_id` becomes NULL-able; new `assignee_id` (FK users, ON DELETE SET NULL), `progress` default 0, `sort_order` default 0, `archived_at` NULL; indexes on `due_date`, `assignee_id` | Tasks without a project, assignment, kanban order, archive |
| New `client_activities` (FK clients CASCADE, users SET NULL) | Client contact log / timeline |
| New `finance_transactions` (FK project_finances CASCADE) | Dated payments/expenses behind the ledger totals and monthly report |
| New `notes` (FK users CASCADE) | Notes with folders, favorites, private flag, archive |
| New `events` (FK clients/users SET NULL) | Calendar events with recurrence |
| New `notification_reads` (PK user_id + notif_key) | Per-user read state for computed notifications |
| New `user_preferences` (one JSON row per user) | Theme, language, dashboard widgets, favorites, recent items |
| New `task_templates` | Reusable task checklists |

Existing ledger totals are preserved and not backfilled. A **new** record created with starting amounts gets matching "opening" transactions. Older records keep their totals without dated history: the record view says so, and the monthly report shows how many records it cannot place in a month.

**Connection time zone:** every pooled connection now runs `SET time_zone = '+00:00'`. The driver already read and wrote DATETIME values as UTC, so this only changes values that MySQL itself generates (`NOW()`, `DEFAULT CURRENT_TIMESTAMP`) when the DB server is not on UTC. If production's MySQL is not on UTC, older rows created by those defaults are stored in server-local time and will display shifted by the offset. No data was rewritten; see the deployment guide check.

**Tested:** on a fresh local MariaDB 11.4.5 (migrations 001→005 in order) with the 12-test integration suite. **Not tested:** MySQL 8, or a copy of the production schema.

**Rollback:** the old code ignores the new columns and tables, so it can run on the migrated schema. Reverting the schema itself means restoring the pre-deploy backup; no down-migration is provided, because dropping the new tables would delete their data.


## 2026-12-20: no schema or data changes
- No migration was added, and no query ran against any real database.
- Behaviour changes that touch DB access:
  - `DELETE FROM sessions WHERE expires_at < NOW()` now runs on each successful login. It removes only already-expired sessions.
  - `UPDATE project_finances` now also writes `project_id`.
  - The audit list uses an inlined clamped integer `LIMIT` instead of a bound parameter.

## Existing migrations (unchanged)
| File | Creates |
|---|---|
| 001_initial_schema.sql | users, projects, reviews, clients, inquiries, tasks, audit_logs, sessions |
| 002_site_settings.sql | site_settings (+ default rows via `INSERT IGNORE`) |
| 003_accounting.sql | project_finances |
| 004_quotations.sql | quotations |

All are `CREATE TABLE IF NOT EXISTS` and run automatically on server start (`schema_migrations` tracks them).

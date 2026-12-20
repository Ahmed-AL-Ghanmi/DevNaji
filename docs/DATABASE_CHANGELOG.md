# DATABASE CHANGELOG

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

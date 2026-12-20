# CHANGELOG

## Unreleased: audit & hardening (2026-12-20)
### Fixed
- Admin Projects tab now lists draft/archived projects (`GET /api/v1/admin/projects`). The project form gained a publish-status selector.
- Invalid dates on tasks and quotations return 400 instead of 500.
- Upload-size (Multer) errors return 413/400 and disallowed CORS origins return 403, instead of 500.
- Quick payment/expense entries are applied server-side (`add_collected`, `add_expenses`), so a stale tab can no longer overwrite them.
- Editing a ledger record now saves its project link.
- Client edits validate email.
- Audit log listing is compatible with MySQL 8.0.22+.
- Client and ledger deletes show success or error feedback.

### Security
- Root `package.json` aligned to multer 2 / nodemailer 10.
- `/docs`, `package.json`, `package-lock.json`, and README files are no longer served publicly.
- 5xx error details are hidden outside development/test (staging included).
- Audit-log IP no longer trusts the client-supplied `X-Forwarded-For` value.
- Login no longer reveals valid accounts through response timing.
- Public reviews are limited to 5 per hour per IP.
- Expired sessions are purged at login.

### Docs
- Added `docs/` with discovery, architecture, backup, baseline, security, bugs, roadmap, DB changelog, testing, deployment, and final reports.

# CHANGELOG

## Unreleased: Phase 3 public website redesign (2026-12-21)
### Added
- Personal portfolio design for all public pages (`css/site.css`, `js/site.js`) in Arabic, English and Turkish, with dark and light themes.
- Project search, filters with live counts, project carousel and details.
- Phone app bar with accounts and menu sheets. Guided request chat (not AI).
- Skills with icons, languages with levels, education timeline, logo card, DevNaji hero picture, custom pointer, page transitions.
- Homepage text, direction and metadata sent in the right language by the server. WebP images and a social sharing image.

- Project details page with every stored field and previous/next. New home page tiles, page banners and one shared shape for the site and the dashboard.
- HTML, CSS and JS are sent compressed.

### Changed
- The portfolio shows only published projects. All contact requests are saved in Client Requests.
- The same request sent twice within 10 minutes is stored once.

### Fixed
- False success message when sending failed; sitemap namespace; admin contact settings ignored on the legal pages.

### Security
- Public files use an allow list on the decoded path. Uploads are checked by content. Password change is rate limited. Session ids stay out of the audit log and are stored hashed.
- No inline scripts are allowed. Login is also limited per account, and weak passwords are refused. The link to the source code was removed.

### Removed
- `js/script.js`, `js/chat.js`, `js/reviews.js`, `images/dn.png` (unused), and statistics without a source.

## Unreleased: Phase 2 admin redesign & business management (2026-12-20)
### Added
- New admin app (`js/admin/`, `css/admin.css`): sidebar/topbar shell, light and dark themes, Arabic RTL + English/Turkish LTR, mobile bottom tabs, command palette (Ctrl/Cmd+K), quick actions, keyboard shortcuts, notification center, profile menu.
- Dashboard with live KPIs, per-currency finance, monthly chart, deadlines, activity, and customizable widgets.
- Calendar (with recurrence), notes, reports, global search, task templates, favorites and recently viewed items, per-user preferences.
- Tasks: kanban drag-and-drop, assignee, progress, optional project, bulk actions, archive.
- Requests: priority, internal notes, follow-up dates, bulk actions, convert to client.
- Clients: contact log and unified timeline.
- Ledger: dated payment/expense transactions and a monthly report.
- Settings: appearance, notification preferences, active sessions and "sign out other sessions".
- Security log filters. CSV export and print-to-PDF across modules.
- Migration `005_productivity.sql` (additive). Real-DB integration test suite.

### Fixed
- DB sessions now use UTC, so MySQL-generated timestamps match the driver.
- Editing a recurring event without changing its start no longer returns 400.

### Removed
- `js/admin.js` (old admin script). It is replaced by `js/admin/`, with all of its features carried over.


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

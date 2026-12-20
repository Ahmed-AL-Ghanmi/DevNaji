# PHASE 2 REPORT: Admin redesign & business management

Branch `feat/admin-phase2`, built on `fix/audit-hardening`. Date: 2026-12-20.
Nothing has been pushed or deployed. No staging or production database was touched: all real-database work ran against a throwaway local MariaDB 11.4.5 (`devnaji_test`, port 3307).

## 1. What changed, in one paragraph
The admin panel (`admin.html`) was rebuilt as a modular single-page app (`js/admin/`) with a new design system (`css/admin.css`): sidebar plus topbar shell, light/dark mode, Arabic RTL and English/Turkish LTR, and a phone layout with bottom tabs. The existing modules were kept and extended (projects, client requests, clients, tasks, reviews, profit ledger with quotations, settings, security log). New modules were added on top of real tables: dashboard, calendar, notes, reports, notifications, global search, task templates and user preferences. One additive migration (`005_productivity.sql`) adds the storage they need.

## 2. Modules

| Module | State before | What it does now |
|---|---|---|
| Shell | One long page with tabs | Collapsible sidebar with a menu filter, topbar, command palette (Ctrl/Cmd+K, `/`), quick actions (`n`), notification popover, profile menu (language, theme, security, shortcuts, sign out), mobile bottom tabs and a "More" drawer, hash routes (`#/tasks/12`) |
| Dashboard | Did not exist | Live KPIs (projects by status, request pipeline, active clients, open/overdue/completed tasks), finance **per currency** (currencies are never summed together), monthly chart, upcoming deadlines (tasks, follow-ups, events), recent activity, customizable widgets (show/hide and drag to reorder, saved per user) |
| Tasks | Basic list | Kanban with drag-and-drop (saves order and status), list view, filters (priority, assignee, project, search, archived), bulk status/archive/delete, detail drawer (description, progress, assignee, project now optional), task templates, CSV export |
| Calendar | Did not exist | Month view and agenda; events with weekly/monthly recurrence, client link, all-day option; also shows task deadlines and request follow-ups. Weeks start on Saturday in Arabic |
| Notes | One shared scratchpad | Notes with folders, favorites, private flag (private notes are invisible to other users and to search), archive, autosave. The old scratchpad can be imported; it is never deleted |
| Client requests | Status-only list | Status tabs with counts, priority, internal notes, follow-up date (+1/+3/+7 shortcuts), "due follow-ups" filter, bulk actions, convert-to-client (links the request), email/WhatsApp, CSV |
| Clients | Basic CRUD | Profile drawer with a unified timeline (logged calls, emails, meetings and notes, linked requests, audit events), contact logging, favorites, links to the ledger |
| Profit ledger | Totals per record | Dated payment/expense transactions (totals update atomically), admin-only reversal, per-currency summary cards, filters, quotations tab (create, status, print, delete), CSV/PDF |
| Reports | Did not exist | Per-year monthly income/expenses/net per currency, request pipeline, task productivity; CSV and print-to-PDF |
| Projects | Edit form | Grid/table views, status and category filters, trilingual form, image upload dropzone, duplicate-title warning, local import |
| Reviews | List | Approve, hide, translate, delete, with consistent feedback |
| Settings | Website settings | Tabs: website (admin-only editing), appearance (theme, language), notifications (which alert types to show), security (change password, active sessions, sign out other sessions) |
| Security log | Plain list | Filters (category, user, text, date range), load more, CSV. Admin-only |

Every write button is hidden for the `viewer` role and enforced on the server (403). Deletes are admin-only, both in the UI and the API.

## 3. Files
- **New:** `css/admin.css`, `js/admin/{app,api,state,ui,i18n}.js`, `js/admin/views/{dashboard,tasks,calendar,notes,inquiries,clients,ledger,reports,projects,reviews,settings,audit}.js`, `backend/migrations/005_productivity.sql`, `backend/src/controllers/workspaceController.js`, `backend/tests/integration.db.test.js`, `docs/PHASE2_REPORT.md`.
- **Rewritten:** `admin.html` (now a minimal shell, same CSP), `backend/src/routes/adminRoutes.js`.
- **Extended:** tasks, inquiries, clients, accounting, audit and auth controllers; `authRoutes.js`; `backend/src/database/pool.js`; `js/api-client.js` (`apiRequest` exported).
- **Removed:** `js/admin.js` (the old admin script). It is no longer loaded, and every feature it had now lives in `js/admin/`. It remains in git history and in the backup.

## 4. Database changes
See `DATABASE_CHANGELOG.md`. In short: one additive migration (new columns with defaults or NULL, 7 new tables, indexes and foreign keys; no DROP, no data rewrite), plus DB sessions forced to UTC.

## 5. API changes
New endpoints (all under `/api/v1`, session-cookie auth; writes need `X-CSRF-Token`):

| Area | Endpoints |
|---|---|
| Workspace | `GET /admin/dashboard`, `GET /admin/notifications`, `POST /admin/notifications/read`, `GET /admin/search?q=`, `GET/PUT /admin/me/preferences`, `GET /admin/users` |
| Tasks | `POST /admin/tasks/reorder`, `POST /admin/tasks/bulk`, `GET/POST /admin/task-templates`, `POST /admin/task-templates/:id/apply`, `DELETE /admin/task-templates/:id` |
| Notes | `GET/POST /admin/notes`, `PUT/DELETE /admin/notes/:id` |
| Calendar | `GET /admin/calendar?from=&to=`, `POST /admin/events`, `PUT/DELETE /admin/events/:id` |
| Requests | `POST /admin/inquiries/bulk`; `PUT /admin/inquiries/:id` accepts `priority`, `internal_notes`, `follow_up_at`, `client_id` |
| Clients | `GET /admin/clients/:id/timeline`, `POST /admin/clients/:id/activities` |
| Ledger | `GET /admin/accounting/report?year=`, `GET/POST /admin/accounting/:id/transactions`, `DELETE /admin/accounting/:id/transactions/:txId` |
| Audit | `GET /admin/audit-logs` accepts `category`, `user_id`, `q`, `from`, `to` |
| Auth | `GET /auth/sessions`, `POST /auth/sessions/revoke-others` |

Existing endpoints keep their behaviour. The public site and the public API were not changed.

## 6. Bugs found and fixed during Phase 2 testing
| Bug | Cause | Fix |
|---|---|---|
| Every admin save (language, theme, tasks...) failed with 403 on a fresh page load | The new app never fetched the session's CSRF token | `api.me()` now goes through `observeAuth`, which stores the token |
| Timestamps written by MySQL (`NOW()`, `DEFAULT CURRENT_TIMESTAMP`) were off by the DB server's UTC offset (3 h locally) | The driver treats DATETIME as UTC (`timezone: 'Z'`), but the DB session used the server's local zone | Every pooled connection runs `SET time_zone = '+00:00'`; regression test added |
| Editing a recurring event without changing its start returned 400 | The stored start (a `Date`) was passed back into the date parser | Stored values are normalised before validation; regression assertion added |
| A theme/language change made right before reloading was lost | 600 ms debounce cancelled by navigation | Pending preferences are saved with `keepalive` on `pagehide` |
| A drawer stayed open after navigating to another page | Dialogs weren't tied to the route | Route changes close open dialogs |
| `Shift+D` theme shortcut ignored on some keyboards/Caps Lock | Compared `e.key === 'D'` only | Case-insensitive check |
| Every sidebar link turned teal in dark mode | `:root[data-theme=dark] a` out-ranked `.nav-link` | Scoped to plain links |
| Topbar overflowed on phones (profile button off-screen); bottom tabs covered the drawer's last links | Fixed min-widths; z-index order | Flexible search trigger and title; drawer layered above tabs |
| Arabic numbers in charts were hard to read (Arabic-Indic zero looks like a dot) | `ar` locale | Arabic uses Latin digits (`ar-EG-u-nu-latn`) |
| Daily recurring events that started more than ~13 months earlier vanished from the calendar (found in the PR #2 review) | Expansion walked from the start date with a 400-step cap | Jumps straight to the first occurrence in the viewed range; regression tests added |
| Monthly events on the 29th–31st drifted permanently (Jan 31 → Mar 3 → Apr 3) | Each month was derived from the previous, already-overflowed date | Each occurrence is computed from the original day and clamped to short months (Jan 31 → Feb 28 → Mar 31); regression tests added |

## 7. Tests performed

| Suite | Result |
|---|---|
| `npm test` (mocked pool + recurrence unit tests, includes the Phase 1 regression tests) | 21/21 pass |
| `tests/integration.db.test.js` against local MariaDB 11.4.5 | 12/12 pass. Covers migration 005, every new module, RBAC (viewer/editor/admin), private notes, recurrence, atomic ledger totals, audit filters and session revoke |
| New regression tests confirmed to fail without their fix | UTC session test (fails without the pool fix); 3 recurrence tests (fail on the old expansion) |
| i18n coverage script | No missing keys across ar/en/tr |
| `node --check` on every admin module | Pass |
| Phase 1 security re-check on the running server | `/package.json`, `/backend/.env`, `/docs/*`, `/.git/config` → 404; admin API and admin writes without a session → 401 (CSRF enforcement for logged-in writes is covered by the integration suite); foreign CORS origin → 403; malformed JSON → 400; CSP, nosniff, Referrer-Policy and X-Frame-Options present |

**Browser (built-in Chromium, local server on port 3999, local test DB), by clicking through the real UI:**
- Login through `login.html` as admin and as viewer.
- Dashboard numbers cross-checked against SQL counts: all matched.
- Tasks: required-field validation, create with assignee/project/date, drag-and-drop between columns (persisted), bulk archive.
- Calendar: weekly recurring event created and shown on each week; task deadlines and follow-ups on the right days.
- Requests: detail drawer, convert to client.
- Clients: contact logged, timeline merges call, request and audit entries.
- Ledger: payment recorded, totals updated (1,500 → 2,000 collected, 1,000 remaining), transaction listed.
- Reports, Projects and Security log render with real data.
- Languages: Arabic (RTL), English and Turkish (LTR); language and theme persist across reloads.
- Dark mode, and phone width (375×812): no horizontal overflow, bottom tabs, drawer menu.
- Viewer role: no create/edit/delete/bulk controls, templates read-only, Security log hidden from the menu.

## 8. Not tested / remaining problems
- **Not run against MySQL 8 or the real Hostinger database.** Migration 005 was applied only to a fresh MariaDB 11.4 built from migrations 001–004. If production's schema has drifted from those files, 005 could stop midway (MySQL DDL auto-commits, so a failed run can leave some columns added). The backup in the deployment guide is the recovery path.
- Not clicked in the browser: notes autosave and scratchpad import, project image upload, quotations print, review translate, settings password change, CSV/PDF downloads (the API paths behind them are covered by the integration suite, except image upload and file downloads). Safari/iOS and Firefox were not tested; only Chromium.
- **PDF export** uses the browser's print dialog ("Save as PDF"), not a server-generated file. **Excel export** is UTF-8 CSV (opens in Excel), not `.xlsx`.
- **Automatic reminders** appear inside the admin (notification bell, dashboard, calendar). No email or push reminders are sent; SMTP is not configured.
- **File management** is limited to project images. There is no general document store.
- Test records created before the UTC fix in the local DB show times 3 h ahead. That is local test data only.
- The live site still runs the old code. `/package.json` is still public there until this is deployed.

## 9. Deployment
See `DEPLOYMENT_GUIDE.md`, section "Phase 2". The key steps: back up the DB, check the DB server time zone, deploy, and let migration 005 apply at boot.

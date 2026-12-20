# PROJECT DISCOVERY REPORT — DevNaji Platform

_Phase 0 (read-only). Date: 2026-12-20. Git HEAD at discovery: `7bfb277` (working tree clean)._

## 1. What the application is

**DevNaji** is the public portfolio and business website of a freelance software engineer (Ahmed Al-Ghanmi). It also includes a private **admin CMS / business back-office** that runs the freelance business day to day.

| Audience | What they use |
|---|---|
| Prospective clients (public) | Portfolio, services, process, FAQ, reviews, contact/quotation form, chat widget (AR / EN / TR) |
| Owner / staff (private) | `admin.html`: projects CMS, inquiries (leads), clients CRM, tasks, reviews moderation, accounting ledger, site settings, audit log |
| AI agents / crawlers | `llms.txt`, `index.md`, `.well-known/mcp/server-card.json`, `sitemap.xml`, `robots.txt` |

Main business workflow: **visitor → inquiry (form/chat) → email alert → admin triages inquiry → converts to client → project + tasks → accounting record (agreed / collected / expenses → profit) → published portfolio project → client review**.

## 2. Actual technology stack (from manifests and code)

| Layer | Technology |
|---|---|
| Runtime | Node.js `>=18` (local machine: v24.16.0) |
| Backend | Express 4.22, helmet 8, cors, cookie-parser, express-rate-limit 7, multer 2.5, nodemailer 10, bcryptjs 2.4, dotenv 16 |
| Database | MySQL / MariaDB via `mysql2/promise` 3.27 (pool, prepared statements `execute`) |
| Frontend | Static HTML + vanilla JS (ES modules in admin/login/reviews; classic scripts on the homepage). No build step, no framework |
| CSS | One hand-written stylesheet `css/style.css` (3,498 lines) plus large inline `<style>` blocks in each HTML page |
| UI libs (CDN) | Font Awesome (cdnjs), VanillaTilt 1.8 (cdnjs), Google Fonts |
| Auth | Server-side sessions in MySQL `sessions` table, `HttpOnly` cookie `devnaji_sid`, per-session CSRF token (`X-CSRF-Token`) |
| Email | SMTP via nodemailer (Hostinger SMTP in `.env.example`); optional |
| External | Web3Forms (fallback for contact/chat when the API is down), WhatsApp deep links, Firestore REST (one-off migration script only) |
| Tests | `node:test` + mocked mysql2 pool (`backend/tests/api.test.js`) — 10 tests |
| Hosting | Hostinger (hPanel Node.js app + Hostinger remote MySQL `*.hstgr.io`) |

There is no TypeScript, no bundler, no chart library, and no PDF library. The SPA-like admin is one large module (`js/admin.js`, 1,165 lines).

## 3. Project structure

```
/                      public web root (served by Express static)
├─ index.html          homepage (1,496 lines, inline CSS + preloader + i18n)
├─ admin.html          admin CMS shell (915 lines, inline CSS, 9 tabs + modals)
├─ login.html          admin login
├─ privacy.html, terms.html   legal pages (multilingual via js/legal.js)
├─ projects.js         static fallback list of portfolio projects (window.portfolioProjects)
├─ index.md, llms.txt, robots.txt, sitemap.xml, .well-known/mcp/server-card.json
├─ css/style.css       global site styles
├─ js/
│   ├─ api-client.js   REST client (CSRF, credentials, escapeHTML, sanitizeURL)
│   ├─ admin.js        admin dashboard logic
│   ├─ login.js        login + first-login password reset
│   ├─ script.js       homepage: preloader, i18n, portfolio, filters, contact form, modal
│   ├─ chat.js         chat widget → POST /inquiries (fallback Web3Forms → WhatsApp)
│   ├─ reviews.js      public reviews carousel + submit form
│   ├─ translations.js AR/EN/TR dictionary
│   └─ legal.js        legal pages i18n
├─ images/             portfolio images (+ images/uploads/ created at runtime)
└─ backend/
    ├─ .env (untracked, real secrets) / .env.example
    ├─ migrations/001..004 *.sql   idempotent CREATE TABLE IF NOT EXISTS
    ├─ scripts/  seed-admin.js, migrate-firebase.js, verify-mysql.js (staging-guarded)
    ├─ src/
    │   ├─ server.js   boot: runs migrations, then listen
    │   ├─ app.js      middleware, routes, static serving
    │   ├─ config/env.js
    │   ├─ database/pool.js, migrate.js
    │   ├─ middleware/ auth.js (session, RBAC, CSRF), errorHandler.js, rateLimiter.js
    │   ├─ controllers/ auth, projects, reviews, inquiries, clients, tasks, audit, settings, accounting, quotations
    │   ├─ routes/  auth, projects, reviews, inquiries, settings, admin
    │   └─ utils/   audit.js, mailer.js, validators.js, stagingGuard.js
    └─ tests/api.test.js
```

## 4. Page inventory

| Page | Purpose | Data sources | Auth | Status |
|---|---|---|---|---|
| `index.html` | Portfolio + services + process + FAQ + reviews + contact | `GET /projects` (falls back to `projects.js`), `GET /settings`, `GET /reviews`, `POST /reviews`, `POST /inquiries` | Public | Working |
| `login.html` | Admin sign-in; forces password reset on first login (`prompt()`) | `GET /auth/csrf`, `POST /auth/login`, `GET /auth/me`, `POST /auth/reset-password` | Public | Working (reset UX uses `prompt()`) |
| `admin.html` → Dashboard | Totals, inquiry/project breakdown bars, scratchpad | All admin lists | admin/editor/viewer | Working |
| → Projects | CRUD, image upload, import from `projects.js` | `GET /projects` (**public endpoint**), `POST/PUT/DELETE /projects`, `POST /projects/upload-image` | admin/editor (delete: admin) | **Bug**: draft/archived projects never listed in admin |
| → Tasks | List / add / status change / delete | `/admin/tasks` | as above | Working; tasks must belong to a project |
| → Inquiries | Status, convert to client, WhatsApp/email reply, delete | `/admin/inquiries` | as above | Working |
| → Reviews | Approve / hide / translate / delete | `/admin/reviews`, `/reviews/:id` | as above | Working |
| → Clients (CRM) | List / add / delete | `/admin/clients` | as above | Partial: no edit UI; delete has no error handling |
| → Accounting | Ledger per project, quick payment/expense, CSV export, per-currency bar | `/admin/accounting` | as above | Working; headline totals add different currencies together |
| → Settings | Site settings, password change | `/admin/settings`, `/auth/reset-password` | read: all roles; write: admin | Working |
| → Audit log | Last 30 audit entries | `/admin/audit-logs` | admin | Working |
| Quotations | Backend + table exist (`/admin/quotations`) | — | — | **Orphaned**: admin UI removed in commit `33c1302`, API still live |
| `privacy.html`, `terms.html` | Legal | static | Public | Working |

## 5. API inventory (`/api/v1`)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/health` | public | |
| GET | `/auth/csrf` | public | double-submit cookie for login |
| POST | `/auth/login` | public, rate limited (10 failed / 15 min), CSRF | login by email **or name** |
| POST | `/auth/logout` | session + CSRF | |
| GET | `/auth/me` | session | |
| POST | `/auth/reset-password` | session + CSRF | min 10 chars; kills other sessions |
| GET | `/projects`, `/projects/:id` | public | published only |
| POST/PUT | `/projects[/:id]` | admin, editor + CSRF | |
| DELETE | `/projects/:id` | admin + CSRF | hard delete (cascades tasks) |
| POST | `/projects/upload-image` | admin, editor + CSRF | multer, 5 MB, png/jpg/webp/gif |
| GET/POST | `/reviews` | public | POST forced `pending` |
| PUT/DELETE | `/reviews/:id` | admin/editor; delete admin | |
| POST | `/inquiries` | public, 15 / 15 min, honeypot | sends SMTP alert |
| GET | `/settings` | public | filters out `notify_email`, `admin_scratchpad` |
| * | `/admin/{reviews,inquiries,clients,tasks,audit-logs,settings,accounting,quotations}` | session; RBAC per route; CSRF on writes | |

## 6. Database (from `backend/migrations`)

Tables: `users`, `projects`, `reviews`, `clients`, `inquiries`, `tasks`, `audit_logs`, `sessions`, `site_settings`, `project_finances`, `quotations`, `schema_migrations`.

Relationships:
- `inquiries.client_id → clients.id` (SET NULL)
- `tasks.project_id → projects.id` (CASCADE)
- `audit_logs.user_id → users.id` (SET NULL)
- `sessions.user_id → users.id` (CASCADE)
- `project_finances.project_id → projects.id` (SET NULL)
- `quotations.client_id → clients.id`, `quotations.inquiry_id → inquiries.id` (SET NULL)

Indexes exist on status / created_at / FK columns. Unique keys: `users.email`, `projects.firebase_id`, `reviews.firebase_id`, `quotations.quote_number`. There are no views, stored procedures, or triggers. Migrations run automatically on server start, tracked in `schema_migrations`, one transaction per file. MySQL DDL auto-commits, so that transaction does not roll back a failed `CREATE`.

**Not verified:** the live database. `backend/.env` points at a Hostinger remote **staging** database (`NODE_ENV=staging`). I did not connect to it, so the actual row counts, server version (MySQL vs. MariaDB), and whether the schema matches the migration files are unverified.

## 7. Authentication & authorization

- Passwords: bcrypt cost 12. Initial admin is created by `seed-admin.js` with `must_reset_password=1`.
- Sessions: 96-hex random id in DB, TTL 24 h, cookie `HttpOnly; SameSite=Lax; Secure` when `COOKIE_SECURE=true` or production.
- CSRF: the session-bound token is required on every state-changing authenticated route. Login uses a double-submit cookie.
- Roles: `admin`, `editor`, `viewer`, enforced per route by `requireRole`. The system is single-tenant with no per-record ownership, so IDOR does not apply in the usual sense: every staff member sees every record by design.
- There is no user-management UI or API. Users are created only by the seed script.

## 8. Integrations

| Integration | Where | Credentials |
|---|---|---|
| SMTP (Hostinger) | `utils/mailer.js` | `SMTP_*` env (not present in current `.env` → email alerts currently disabled) |
| Web3Forms | `js/script.js`, `js/chat.js` fallback | public access key in frontend (by design for Web3Forms) |
| WhatsApp | deep links `wa.me` | none |
| Firestore REST | `scripts/migrate-firebase.js` (one-off legacy migration) | public read of project `devnaji-6cbc3` |
| CDNs | cdnjs, jsdelivr, Google Fonts | none |

## 9. Feature completeness summary

- **Complete:** public site, i18n (AR/EN/TR, RTL/LTR), login/logout/session, projects CRUD + upload, reviews moderation + translations, inquiries + email alert, tasks, accounting ledger + CSV, settings, audit log, staging safety guard, migration runner.
- **Partial:** clients (no edit, no history), tasks (no assignee, no comments, project required), dashboard (counts only, no charts or deadlines), first-login password reset (uses `prompt()`).
- **Orphaned:** quotations API/table without UI.
- **Missing:** user management, password recovery by email, calendar, notes, file manager, notification center, reports/PDF, global search, dark/light theme toggle in admin, pagination on admin lists, expired-session cleanup.

## 10. Baseline facts

- `npm test` (backend): **10 / 10 pass** (mocked DB).
- `npm audit --omit=dev` (backend): **0 vulnerabilities**.
- Root `package.json` pins **older** ranges than `backend/package.json` (`multer ^1.4.5-lts.1`, `nodemailer ^6`). If the host installs from the root manifest, the older and vulnerable multer 1.x line is used.
- Express serves the **whole project root** as static files. Any new file in the root is public, including `package.json`, which is public today. For that reason these reports are kept in `docs/`, and Express blocks that folder.

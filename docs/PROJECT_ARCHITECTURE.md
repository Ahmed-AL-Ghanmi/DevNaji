# PROJECT ARCHITECTURE — DevNaji Platform

## 1. Runtime topology

```
Browser ──HTTPS──▶ Hostinger Node.js app (Express, single process)
                     ├─ /api/v1/*  → routes → controllers → mysql2 pool ──▶ Hostinger MySQL
                     ├─ static     → index.html, admin.html, js/, css/, images/
                     └─ blocked    → /.git, /backend, /.env, /node_modules, /docs, /package*.json
                                         │
                                         └─ nodemailer ──▶ SMTP (optional)
Browser ──(fallback)──▶ api.web3forms.com   (only if POST /inquiries fails)
```

One process serves both the API and the frontend on the same origin. That keeps cookies first-party and makes the CORS rules apply only to cross-origin callers.

## 2. Request pipeline (`backend/src/app.js`)

1. `helmet` (CSP, HSTS, nosniff, frameguard …)
2. `cors` on `/api` (allow-list from `CORS_ORIGIN`; localhost allowed outside production)
3. `express.json({limit:'1mb'})`, `cookieParser`
4. `apiLimiter` on `/api` (200 req / 15 min / IP by default)
5. `X-Robots-Tag: noindex` outside production
6. Request logger
7. Routers: `auth`, `projects`, `reviews`, `inquiries`, `settings`, `admin`
8. Sensitive-path blocker → static serving
9. `notFoundHandler` → `errorHandler` (hides 5xx messages in production)

Per-route middleware order for protected writes: `requireAuth → requireRole(...) → csrfProtection → [multer] → controller`.

## 3. Module map

| Module | Route file | Controller | Tables | Frontend |
|---|---|---|---|---|
| Auth | authRoutes | authController | users, sessions, audit_logs | login.js, api-client.js |
| Projects | projectsRoutes (+ `/admin/projects`) | projectsController | projects | script.js, admin.js |
| Reviews | reviewsRoutes, adminRoutes | reviewsController | reviews | reviews.js, admin.js |
| Inquiries | inquiriesRoutes, adminRoutes | inquiriesController + mailer | inquiries | script.js, chat.js, admin.js |
| Clients | adminRoutes | clientsController | clients | admin.js |
| Tasks | adminRoutes | tasksController | tasks (FK projects) | admin.js |
| Accounting | adminRoutes | accountingController | project_finances | admin.js |
| Quotations | adminRoutes | quotationsController | quotations | _(no UI)_ |
| Settings | settingsRoutes, adminRoutes | settingsController | site_settings | index.html inline module, admin.js |
| Audit | adminRoutes | auditController + utils/audit | audit_logs | admin.js |

## 4. Data model (ER summary)

```
users 1─* sessions
users 1─* audit_logs
clients 1─* inquiries
clients 1─* quotations      inquiries 1─* quotations
projects 1─* tasks (cascade)
projects 1─* project_finances (set null)
site_settings (key/value)   schema_migrations (applied files)
```

## 5. Key flows

**Login**
`login.html` → `GET /auth/csrf` (sets `devnaji_csrf` cookie) → `POST /auth/login` with `X-CSRF-Token` → bcrypt compare → insert `sessions` row → cookies `devnaji_sid` (HttpOnly) + `devnaji_csrf` → if `mustResetPassword`, call `POST /auth/reset-password` → `admin.html` → `GET /auth/me`.

**Public inquiry**
contact form / chat → `POST /inquiries` (rate-limited, honeypot `website`) → insert → async `sendInquiryAlert` (SMTP if configured). If the API fails, the browser posts to Web3Forms, then falls back to WhatsApp.

**Review**
`POST /reviews` → always `pending` → admin approves or translates → `GET /reviews` shows approved only.

**Accounting**
create record (agreed / collected / expenses) → server computes `remaining = agreed − collected` and `net_profit = collected − expenses` → per-currency summary.

## 6. Configuration

All configuration comes from `backend/.env` (see `.env.example`). `config/env.js` refuses to start in production without a real `SESSION_SECRET`. `utils/stagingGuard.js` protects staging-only scripts with three checks: `NODE_ENV=staging`, `DB_NAME` must equal `EXPECTED_STAGING_DB`, and the database name must contain `staging` or `test`.

## 7. Known architectural limits

- `admin.js` is one 1,165-line closure. Styles are mostly inline. There are no reusable UI components.
- Admin lists load full tables with no pagination. This is fine at current volume (tens to hundreds of rows) but does not scale.
- Tests use a mocked pool that pattern-matches exact SQL strings. Any change to the SQL text must also update `tests/api.test.js`.
- Migrations auto-run at startup. A bad migration file can partially apply, because MySQL DDL auto-commits.

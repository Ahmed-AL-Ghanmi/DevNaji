# SECURITY AUDIT REPORT — 2026-12-20

Scope: source code in this repository only. No live host, database, or third-party service was probed.

**Overall:** the base is solid. Every query is parameterized, passwords use bcrypt (cost 12), sessions are server-side with HttpOnly cookies and a session-bound CSRF token, every admin route has RBAC, helmet sets CSP, and the frontend consistently escapes data before inserting it as HTML. The findings below are hardening items. No critical injection or authentication bypass was found.

| # | Vulnerability | Severity | File / module | Explanation & impact | Fix | Status | Verification |
|---|---|---|---|---|---|---|---|
| S1 | Vulnerable dependency range in root manifest | **High** | `package.json` (root) | Root declared `multer ^1.4.5-lts.1` (multer <2 has DoS CVEs) and `nodemailer ^6`. If Hostinger installs from the root manifest, upload handling runs the vulnerable line | Aligned with backend: `multer ^2.5.0`, `nodemailer ^10.6.7` | Fixed | Manifest diff. Root `npm install` **not** run |
| S2 | Information disclosure of internal files | Medium | `backend/src/app.js` | Express serves the whole project root, so `/package.json` and any root `.md` were public. Security reports in the root would have leaked | Blocklist extended to `/docs`, `package(-lock).json`, `readme*`. Reports moved to `docs/` | Fixed | Test: `/docs/...`, `/package.json`, `/backend/.env` → 404 |
| S3 | Internal error details exposed on staging | Medium | `middleware/errorHandler.js` | 5xx messages (SQL errors, table names) were hidden only when `NODE_ENV=production`; the current `.env` is `staging` | Details now shown only in `development` / `test` | Fixed | Covered by the existing suite (test env) and code review |
| S4 | Audit-log IP spoofing | Medium | `middleware/auth.js` | `getClientIp` used the left-most `X-Forwarded-For` value, which the client controls. This undermined forensic logs | Uses `req.ip` with `trust proxy = 1` (the proxy-appended hop) | Fixed | Test asserts `1.2.3.4` from `6.6.6.6, 1.2.3.4` |
| S5 | User enumeration by timing | Low | `controllers/authController.js` | bcrypt ran only for existing users, so unknown accounts answered faster | Compare against a dummy hash when the user is missing | Fixed | Login tests pass |
| S6 | Review spam | Low | `routes/reviewsRoutes.js` | Public `POST /reviews` was limited only by the global limiter (200 / 15 min) | 5 per hour per IP | Fixed | Suite passes (limit not exceeded in tests) |
| S7 | Expired sessions never purged | Low | `authController.login` | The `sessions` table grows forever and stale tokens stay in the DB | Expired rows deleted on each login | Fixed | Mocked test |
| S8 | `COOKIE_SECURE=false` in current `.env` | Medium (if used live) | `backend/.env` | If the live site runs with this `.env`, the session cookie can travel over HTTP | Set `COOKIE_SECURE=true` (or `NODE_ENV=production`) on the live host | **Needs your action** | — |
| S9 | DB TLS without certificate check | Low | `database/pool.js` | `DB_SSL=true` uses `rejectUnauthorized:false` (open to MITM on remote DB) | Supply the Hostinger CA, or use a local socket / `127.0.0.1` in production | Open | — |
| S10 | Weak password policy | Low | `resetPassword` | Length ≥10 only; no breach check | Recommend an extra complexity / denylist check | Open (P2) | — |
| S11 | Upload type trusts client MIME | Low | `routes/projectsRoutes.js` | Extension is forced from an allow-listed MIME and helmet sends `nosniff`, so risk is low. Magic-byte check would be stronger | Recommend magic-byte validation | Open (P3) | — |
| S12 | CSP allows `'unsafe-inline'` scripts | Low | `app.js`, HTML | Needed today by inline scripts and handlers; reduces XSS defence-in-depth | Move inline scripts to files, then drop it | Open (P3) | — |
| S13 | Login by display name | Info | `authController.login` | `LOWER(name)` is not unique; two users with the same name are ambiguous | Restrict to email, or make name unique | Open | — |

Not applicable / checked and OK: SQL injection (all `execute` with params; the one literal `LIMIT` is a clamped integer), XSS in admin and public rendering (`escapeHTML` / `textContent`; chat bot HTML only contains escaped user input), CSRF (session-bound token on all authenticated writes), CORS (allow-list, credentials), path traversal (random server-side filenames), JWT (not used), brute force (10 failed logins / 15 min / IP), secrets in git (`.env` untracked; Web3Forms key is public by design).

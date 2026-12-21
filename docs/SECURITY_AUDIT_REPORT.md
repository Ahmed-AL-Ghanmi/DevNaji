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
| S11 | Upload type trusts client MIME | Low | `routes/projectsRoutes.js` | Extension is forced from an allow-listed MIME and helmet sends `nosniff`, so risk is low. Magic-byte check would be stronger | File content is checked; a mismatch is deleted and refused | Fixed (Phase 3) | HTML disguised as PNG refused, real image accepted |
| S12 | CSP allows `'unsafe-inline'` scripts | Low | `app.js`, HTML | Needed today by inline scripts and handlers; reduces XSS defence-in-depth | Move inline scripts to files, then drop it | Open (P3) | — |
| S13 | Login by display name | Info | `authController.login` | `LOWER(name)` is not unique; two users with the same name are ambiguous | Restrict to email, or make name unique | Open | — |

Not applicable / checked and OK: SQL injection (all `execute` with params; the one literal `LIMIT` is a clamped integer), XSS in admin and public rendering (`escapeHTML` / `textContent`; chat bot HTML only contains escaped user input), CSRF (session-bound token on all authenticated writes), CORS (allow-list, credentials), path traversal (random server-side filenames), JWT (not used), brute force (10 failed logins / 15 min / IP), secrets in git (`.env` untracked; Web3Forms key is public by design).

## Phase 3 review — 2026-12-21
Tested on a local server with a throwaway database. The live site was **not** probed.

| # | Issue | Severity | Fix | Status | Verification |
|---|---|---|---|---|---|
| P1 | Internal files could be read with an encoded address (such as `/%62ackend/…`), because the block list checked the raw address | **High** | Allow list on the decoded, normalised path | Fixed on this branch. **The old code is still on `main`, so the live site may be affected until an approved deployment** | Unit tests and local requests |
| P2 | Password change had no limit on guesses with a stolen session | Medium | Same limiter as the login | Fixed | Code review |
| P3 | Session id written to the audit log | Medium | Removed | Fixed | Code review |
| P4 | Public project API returned internal fields | Low | Removed; hidden projects return 404 | Fixed | Live check |
| P5 | Objects in text fields were stored as "[object Object]"; very long passwords were hashed | Low | Refused | Fixed | Unit tests and code review |
| P6 | Search terms appeared in the server log | Low | Only the path is logged | Fixed | Code review |

**23 of 23 live checks passed:** 62 admin routes refuse anonymous callers, CSRF, SQL injection strings, hostile text shown safely in the dashboard, upload type and size, security headers, foreign origins, body size, and limits on login, contact form and assistant. `npm audit`: 0 known vulnerabilities in production packages.

**Remaining risks at that point** (several are closed in the hardening review below): login limit per IP only; session ids unhashed in the database; inline scripts allowed by the CSP (S12); database TLS not verified (S9); `COOKIE_SECURE` must be on in production (S8); migrations run at startup. The Web3Forms key is public by design.
These tests reduce risk; they do not prove the system is completely secure.

## Hardening review, site version 7.3 — 2026-12-21
Tested on a local server with a throwaway database. The live site was **not** probed.

| # | Issue | Severity | Fix | Status |
|---|---|---|---|---|
| H1 | S12: the CSP allowed inline scripts and two outside script hosts | Medium | The only inline script moved to `js/theme.js`. `script-src 'self'`, `script-src-attr 'none'` | Fixed |
| H2 | Session tokens readable in the database | Medium | Only a SHA-256 hash is stored | Fixed. Everyone signs in again once after deployment |
| H3 | Login limit per address only | Medium | Extra limit per account: 50 tries in 15 minutes | Fixed |
| H4 | S10: weak passwords accepted | Low | Common and guessable passwords are refused | Fixed |
| H5 | S13: login by a display name shared by two users | Low | Accepted only when the name is unique | Fixed |
| H6 | S9: database certificate not checked | Low | `DB_SSL_CA` turns on the check | Needs the certificate from the host |
| H7 | Icon stylesheet of the dashboard loaded from a CDN without a check | Low | SHA-512 integrity attribute, no referrer | Fixed. The icons still depend on that CDN |
| H8 | The project window linked to this site's source code | Low | Button and address removed | Fixed on the site. **The GitHub repository itself answered publicly on 2026-12-21; only its owner can make it private** |
| H9 | Compressed responses can leak secrets when they mix them with visitor input (BREACH) | Info | Only HTML, CSS and JS files are compressed, never API answers | By design |

**Tested:** `work/sec.js` 23 checks (anonymous access to admin routes, CSRF, SQL injection strings, stored hostile text, uploads, headers, foreign origins, body size, limits); 26 addresses of private files, including encoded and backslash forms, all 404; `npm audit` 0 known vulnerabilities in production packages.

**Remaining risks:** P1 is still on `main`, so the live site may be affected until an approved deployment; `COOKIE_SECURE=true` is needed in production (S8); inline *styles* are still allowed; migrations run at startup; no two-factor login. These tests reduce risk; they do not prove the system is completely secure.

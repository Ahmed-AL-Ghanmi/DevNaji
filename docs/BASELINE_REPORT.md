# BASELINE REPORT — before changes (commit `7bfb277`)

| Check | Result |
|---|---|
| Git working tree | clean, branch `main` (the repo needs `-c safe.directory=*` on this machine because of folder-ownership SIDs) |
| Backend tests (`npm test`) | 10 / 10 pass (mocked MySQL pool) |
| `npm audit --omit=dev` (backend lockfile) | 0 vulnerabilities |
| Installed versions | express 4.22.3, helmet 8.3.1, multer 2.5.0, mysql2 3.27.0, nodemailer 10.6.7 |
| Root `package.json` | declared `multer ^1.4.5-lts.1`, `nodemailer ^6` (older than backend; multer 1.x has published CVEs) |
| Node.js locally | v24.16.0 (`engines: >=18`) |
| `.env` | `NODE_ENV=staging`, remote Hostinger DB, `COOKIE_SECURE=false`, no SMTP keys (email alerts disabled) |
| Live server / browser run | **Not run.** `server.js` runs migrations against the configured remote database on boot, and I did not start it against staging without your approval |

## Behaviour observed in code at baseline (confirmed by tests written later)

- Admin "Projects" tab lists **published projects only**, because it uses the public endpoint.
- Invalid dates (`2026-02-31`, `tomorrow`) on tasks or quotations → **HTTP 500** with the raw SQL error shown on staging.
- Upload over 5 MB or other Multer error → **HTTP 500** (malformed JSON was already 400: body-parser sets `statusCode` itself; confirmed on the live site).
- `/package.json` was publicly downloadable.
- The audit-log IP came from the client-controlled left-most `X-Forwarded-For` value.
- Quick payment/expense buttons sent absolute totals computed in the browser.

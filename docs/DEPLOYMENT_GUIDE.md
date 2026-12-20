# DEPLOYMENT GUIDE — Hostinger (Node.js + MySQL)

Full step-by-step setup is in `backend/README.md`. This guide covers the checks and changes needed for **this** release.

## Before deploying
1. **Back up the database** (hPanel → phpMyAdmin → Export). This release has no migration, but a backup is still required before deploying.
2. Confirm which manifest Hostinger installs from (root `package.json` vs `backend/package.json`). Both now declare `multer ^2.5.0` / `nodemailer ^10.6.7`. Run `npm install --omit=dev` in that folder.
3. Live environment variables (hPanel → Node.js → Environment):
   - `NODE_ENV=production` (enforces a real `SESSION_SECRET`, secure cookies, generic 5xx errors)
   - `COOKIE_SECURE=true`
   - `SESSION_SECRET=<64-byte random hex>`
   - `CORS_ORIGIN=https://devnaji.com,https://www.devnaji.com`
   - `DB_*` for the **production** database (not the staging one)
   - optional `SMTP_*` to enable inquiry email alerts (currently not configured)
4. Startup file: `backend/src/server.js` (or root `npm start`). Migrations auto-apply at boot.

## If Apache serves the static files from `public_html`
Express's path blocker does not apply in that setup. Add this to `public_html/.htaccess`:
```apache
RedirectMatch 404 ^/(backend|docs|node_modules|\.git)(/|$)
<FilesMatch "^(package(-lock)?\.json|\.env.*|README.*)$">
    Require all denied
</FilesMatch>
```

## Verify after deploy
- `GET /api/v1/health` → `{"status":"ok"}`
- `GET /package.json` and `/docs/` → 404
- Log in to the admin. The Projects tab should show every project, including drafts.

## Rollback
`git checkout 7bfb277` (or restore from `backups/devnaji-2026-12-20/devnaji.bundle`), then redeploy. No database rollback is needed, because the schema did not change.

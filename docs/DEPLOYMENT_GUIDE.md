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

## Phase 2 (feat/admin-phase2)
This release **does** change the schema: migration `005_productivity.sql` runs automatically the first time the new code starts.
1. **Back up the database first** (phpMyAdmin → Export, structure + data). This is the only way back for the schema.
2. In phpMyAdmin → SQL, run `SELECT @@global.time_zone, @@system_time_zone, NOW(), UTC_TIMESTAMP();`. If `NOW()` equals `UTC_TIMESTAMP()`, nothing else is needed. If not, timestamps that MySQL generated in the past are in server-local time and will now display shifted by that offset. Decide whether to accept or correct them; no automatic data rewrite is done.
3. Deploy the code and restart the Node app. Check the startup log for `[OK] Applied: 005_productivity.sql`.
4. If the migration fails, the app **still starts** and only logs `[STARTUP_MIGRATION_WARN] <message>`. The new admin pages will then fail, and MySQL DDL auto-commits, so some columns may already exist. Restore the backup, then send the error message before retrying.
5. Cache: `admin.html` loads `css/admin.css?v=40.0` and `js/admin/app.js?v=40.0`. If Hostinger/Cloudflare caches `/js`, purge it after deploying.
6. Verify: log in to `/admin.html`; the dashboard should load with your real numbers; create and delete a test task.

## Rollback
For Phase 2: redeploy the previous commit. The old code runs on the migrated schema, because it ignores the new columns and tables (not tested). Only restore the DB backup if you need the old schema itself, and note that doing so discards anything recorded after the deploy.

For Phase 1:
`git checkout 7bfb277` (or restore from `backups/devnaji-2026-12-20/devnaji.bundle`), then redeploy. No database rollback is needed, because the schema did not change.

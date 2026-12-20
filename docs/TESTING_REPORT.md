# TESTING REPORT — 2026-12-20

> **Phase 2 update:** `npm test` 21/21 pass. The new real-database suite (`tests/integration.db.test.js`, local MariaDB 11.4.5) has 12/12 passing, and the admin UI was tested by hand in a browser (languages, dark mode, phone width, viewer role). Details and remaining gaps are in `PHASE2_REPORT.md` §7–8. The gaps below were Phase 1's; "no browser test" and "no real MySQL run" are now partly closed (local MariaDB, not MySQL 8 or production).

## Automated (`npm test`, Node test runner, mocked MySQL pool)
**15 / 15 pass.** The 10 original tests still pass. The 5 new regression tests were also run against the **pre-fix source**, where all 5 fail, which confirms they catch the bugs.

| New test | Covers |
|---|---|
| Admin project list includes drafts; public excludes them; anonymous → 401 | B1 |
| Invalid `due_date` / `valid_until` → 400 | B2 |
| `add_collected` / `add_expenses` increment stored amounts | B3 |
| Malformed JSON → 400 (guard; already true before); `/docs/*`, `/package.json`, `/backend/.env` → 404 | S2 |
| Audit IP = proxy-appended hop | S4 |

Other checks: `node --check` on `js/admin.js` and `js/api-client.js` (ES-module syntax) passed. `npm audit --omit=dev` (backend) shows 0 vulnerabilities.

## Not tested (honest gaps)
- **No browser test** of `admin.html`: the new status selector, badges, and delete toasts were syntax-checked only.
- **No real MySQL run.** The mock pool matches SQL text and cannot catch SQL dialect errors. Run `npm run verify:mysql` (staging-guarded) on the staging DB to cover this.
- Rate-limit thresholds (review 5/h) were not exercised to the limit.
- Root-level `npm install` with the updated manifest was not run.

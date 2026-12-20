# BUGS AND FIXES REPORT — 2026-12-20

| # | Bug | Root cause | Fix | Files | Test |
|---|---|---|---|---|---|
| B1 | Draft or archived projects disappear from the admin panel and can never be re-published | Admin used public `GET /projects` (published only); the project form had no status field | New `GET /admin/projects` (all statuses, any staff role). Admin uses it. Status selector (Published / Draft / Archived) and badge added | `projectsController.js`, `adminRoutes.js`, `api-client.js`, `admin.js`, `admin.html` | "Admin project list includes draft projects…" |
| B2 | Invalid task `due_date` or quotation `valid_until` → HTTP 500 | Raw input passed to a MySQL `DATE` column | `parseOptionalDate()` validator → 400 | `validators.js`, `tasksController.js`, `quotationsController.js` | "Rejects invalid task due_date…" |
| B3 | Quick payment/expense could overwrite other changes | Browser sent `old_total + amount` computed from possibly stale data | `add_collected` / `add_expenses` applied server-side to the stored row | `accountingController.js`, `admin.js` | "Accounting quick entries increment…" |
| B4 | Linking a ledger record to a project on edit was silently ignored | `UPDATE` did not include `project_id` | `project_id` persisted on update | `accountingController.js` | Covered by the update mock |
| B5 | Client update accepted invalid email | Validation only on create | Validate on update | `clientsController.js` | — (code review) |
| B6 | Upload-size / Multer errors and disallowed CORS origins returned 500 | Error handler used only `err.statusCode`, which Multer and the CORS callback do not set (body-parser errors already had it) | Map Multer / CORS errors to 400 / 413 / 403 (body-parser mapping kept as a fallback) | `errorHandler.js` | "Malformed JSON returns 400…" (regression guard only; this case was already 400) |
| B7 | Audit log list can fail on MySQL 8.0.22+ | `LIMIT ?` through `execute()` is rejected by newer MySQL | Inline the clamped integer | `auditController.js` | Existing audit tests |
| B8 | Deleting a client or ledger record failed silently | Missing `try/catch`, so an unhandled rejection showed no feedback | Toasts on success and error | `admin.js` | Syntax-checked; **not browser-tested** |

Known bugs left open (see roadmap):
- Accounting headline totals add different currencies together. The per-currency bar is correct.
- The chat widget stores the fake email `chat-user@devnaji.com` when a visitor gives a phone number.
- First-login password reset uses `prompt()`.
- Quotations API has no UI.

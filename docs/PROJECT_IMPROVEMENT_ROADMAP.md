# PROJECT IMPROVEMENT ROADMAP

Status legend: ✅ done in this pass · ⏳ next · 🔒 needs your decision or credentials.

## P0 — Critical
| Task | Status | Notes |
|---|---|---|
| Align root dependency ranges (multer 2, nodemailer 10) | ✅ | Run `npm install` on host; check which `package.json` Hostinger uses |
| Stop serving internal docs and manifests | ✅ | If Apache serves `public_html` directly, add `.htaccess` deny for `backend/`, `docs/`, `*.json` (see DEPLOYMENT_GUIDE) |
| Confirm live env: `NODE_ENV=production`, `COOKIE_SECURE=true`, real `SESSION_SECRET` | 🔒 | Only you can see hPanel |
| Database backup before any migration | 🔒 | phpMyAdmin export |

## P1 — High
| Task | Status |
|---|---|
| Admin can see and edit draft/archived projects (B1) | ✅ |
| Date validation → 400 (B2); error mapping (B6) | ✅ |
| Server-side incremental payments (B3), project link on edit (B4) | ✅ |
| Audit IP spoofing, login timing, review rate limit, session purge | ✅ |
| Replace `prompt()` first-login reset with a proper form | ⏳ |
| Restore Quotations UI (backend exists, fully tested) with print/PDF | ⏳ |
| Clients: edit form, status, link inquiries/quotations/ledger into a client timeline | ⏳ |

## P2 — Medium
| Task | Status |
|---|---|
| Accounting headline: per-currency totals instead of mixed sum | ⏳ |
| Chat widget: store phone without a fake email (needs nullable `inquiries.email` → migration) | 🔒 migration |
| Pagination + server-side search on admin lists | ⏳ |
| User management (create/disable staff, roles) + password recovery by email (needs SMTP) | 🔒 SMTP |
| Password policy strengthening | ⏳ |
| DB TLS with CA verification | 🔒 |

## P3 — Enhancements (Phase 6–8 of the brief)
Ordered by business value for a freelance studio:
1. **Admin UI redesign**: extract the inline CSS from `admin.html` into a design-token stylesheet; light/dark theme; collapsible, searchable sidebar; consistent tables and forms; keep the native-app mobile bottom bar.
2. **Dashboard v2** from real data: overdue tasks, unpaid balances, new inquiries this week, revenue per month (per currency), recent audit activity.
3. **Tasks v2**: optional project, assignee (`users`), comments, archive, overdue filter (needs migration `005`).
4. **Notification center**: derived from real events (new inquiry, overdue task, pending review), with read/unread state (needs table).
5. **Global search** across projects, clients, inquiries, tasks, and ledger.
6. **Reports**: monthly income/expense per currency, inquiry funnel; CSV now, PDF via print stylesheet.
7. Calendar (task due dates + quotation validity), notes, and file manager only if you will actually use them. Each needs new tables and storage decisions.

Each P3 item is a separate, testable increment. Each one that needs a migration gets its own numbered file, written to be additive and idempotent, after a DB backup.

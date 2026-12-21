# Phase 3: Testing report

Date: 2026-12-21. Local computer, throwaway MariaDB database, Google Chrome. Production was not used.

| Suite | Result |
|---|---|
| Unit and API | 28 / 28 |
| Integration, real MariaDB | 12 / 12 (run before the last design changes; backend unchanged since) |
| Navigation, filters, project dialogs, legal pages | 39 / 39 |
| Forms: validation, sending, duplicates, offline and server errors | 23 / 23 |
| Request arrives in the admin | 4 / 4 |
| Project search, filters, logo card, pointer | 25 / 25 |
| Hero preview, also without projects | 15 / 15 |
| Carousel desktop / phone and tablet / remaining cases | 41 / 41, 25 / 25, 33 / 33 |
| Request chat in Arabic, Turkish, English | 12 / 12 each |
| Request chat when the server fails (500, 429) | 2 / 2, never shows "sent" |
| Theme button, page transitions, accounts sheet | 29 / 29, 13 / 13, 12 / 12 |
| Motion and effects | 13 / 13, 13 / 13 |
| Hero stays fully visible while scrolling | no problems |
| Layout: 3 pages × 3 languages × 5 sizes, light and dark | 90 / 90 clean |
| Text contrast, 4 combinations | 0 texts below AA |
| Text clipping, 320 to 430 px, 3 languages | none |
| Layout shift with slow fonts | 0.007 at most |
| Security checks | 23 / 23, see `SECURITY_AUDIT_REPORT.md` |

## Found and fixed in the last round
1. The back-to-top button could cover the carousel's "previous" arrow in windows narrower than about 1360 px. Confirmed clear at every scroll position in 6 window sizes.
2. Filter labels were cut off in Turkish and on very small phones.
3. The language levels ran past the edge on 320 px phones.
4. The preview dots were almost invisible in the light theme.

## Not tested
Safari and Firefox; physical phones; real email delivery; a real message through the backup form service; screen readers (automated accessibility checks only); the live site. WhatsApp sending ends with the visitor pressing send in WhatsApp. An AI assistant is not connected, so only its "not connected" state exists for visitors.

## Round for version 7.3 — 2026-12-21
Chrome only, local server, throwaway database.

| Area | Result |
|---|---|
| Unit tests / tests on a real database | 28 of 28 / 12 of 12 |
| Project details: stored data against the page, 8 projects, 4 sizes, 3 languages | 16 of 16 |
| Navigation and sections | 39 and 42 pass |
| Forms, then the same requests in the dashboard | 23 and 4 pass |
| Request chat in Arabic and Turkish; failed sending | 12, 12 and 2 pass |
| Project slider: desktop, phone, other | 41, 25 and 33 pass |
| Every section in 3 languages at 4 widths | 120 screens; four Turkish ones cut one word at 320 px, fixed and measured again |
| Dashboard: every screen in Arabic, Turkish and English | 42 of 42 |
| Text contrast in both themes | 0 texts below AA |
| Security checks | 23 of 23 |
| Layout shift over a full scroll | 0.001 to 0.027 |

**Not tested:** Safari, Firefox, real phones, real email delivery, the live server.

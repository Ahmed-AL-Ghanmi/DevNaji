# Phase 3: Implementation report

Date: 2026-12-21. Branch `feat/public-website-redesign` (from `main` at `54e9634`).
Status: implemented and tested locally. **Not committed, not deployed.** No production data or credentials were touched.

## Public pages
| Area | What it does |
|---|---|
| Brand | Personal portfolio of Ahmed Al-Ghanmi in Arabic, English and Turkish |
| Themes | Dark and light, following the device, with a button |
| Hero | DevNaji picture first, then real published projects |
| About | Text, languages with levels, logo card with years of work, education timeline |
| Skills | Icons; marks technologies used in published projects |
| Projects | Search, filters with live counts, carousel, details dialog, "similar project" request |
| Contact | Form and guided chat. Both are saved in Client Requests |
| Phone | App bar, bottom sheets for accounts and more, full-screen chat |
| Legal pages | Same design, theme button and languages |

Project search looks at titles, descriptions, technologies, field, year and address in all three languages. It ignores case, accents and Arabic spelling variants, and runs in the browser on published projects only.

## Main files
`index.html`, `privacy.html`, `terms.html`, `css/site.css`, `js/site.js`, `js/theme.js`, `js/assistant.js`, `js/translations.js`, `js/legal.js`, `js/project-details.js`, `images/` (WebP screenshots, logo, pointer files).

## Backend
| Item | Change |
|---|---|
| `POST /api/v1/inquiries` | Same email and message within 10 minutes is not stored twice |
| `GET /` | Language, direction, text and metadata filled in on the server |
| `GET /projects` | Published projects only, without internal fields |
| Static files | Allow list (`utils/publicFiles.js`) |
| `/api/v1/assistant` | Prepared for a future AI provider, off. The site does not claim to use AI |
| Database | No schema change, no migration |

## Removed
`js/script.js`, `js/chat.js`, `js/reviews.js`, `images/dn.png`: no references left; they stay in git history. The logo card uses a small WebP copy of `dn.png`.

## Remaining
- Project texts in the database still contain wording such as "Elite", "النخبوي", "CSS3 Elite" and "Bento UI". Ahmed can edit them in the dashboard.
- Biography and education wording should be checked by Ahmed.
- Images uploaded through the admin are shown as uploaded (no automatic WebP).
- Everything under "Not tested" in `PHASE_3_TESTING_REPORT.md`.

## Version 7.3
- **Project details** (`openProject` in `js/site.js`): a full page over the site with every stored field: picture, description, type, field, year, status, website, problem, features and technologies, plus previous and next. Empty fields show nothing. There is no link to source files.
- **Home:** full-width identity card, six steps along a winding line, "Why me" tile, projects that move by themselves and can be paused.
- **All pages:** one shape for cards and buttons, and one page banner, also on the privacy and terms pages.
- **Dashboard:** the same banner and shapes on every screen, larger buttons on phones.

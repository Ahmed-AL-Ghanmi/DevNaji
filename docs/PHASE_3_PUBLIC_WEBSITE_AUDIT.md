# Phase 3 — Public Website Audit

Audit of the public DevNaji website **before** the Phase 3 redesign. Branch `feat/public-website-redesign`, cut from `main` at `54e9634` (Phase 1 + Phase 2 + the owner's mobile admin fix). It's read-only: nothing was changed while this was written.

## 1. What the public site is

| Page | File | Purpose |
|---|---|---|
| Homepage (single page) | `index.html` (1,496 lines) | Portfolio, services, process, FAQ, quotation form, reviews, chat widget |
| Privacy policy | `privacy.html` + `js/legal.js` | Legal text in AR/EN/TR (own dictionary in `legal.js`) |
| Terms of service | `terms.html` + `js/legal.js` | Same |
| `index.md`, `llms.txt` | Markdown versions for AI agents (served at `/` with `Accept: text/markdown`) |
| `robots.txt`, `sitemap.xml` | Crawler files |

`admin.html` and `login.html` are private, and Phase 2 already covered them.

### Front-end architecture
- **Plain HTML/CSS/JS, no build step.** `css/style.css` is 3,498 lines; `js/script.js` is 1,326 lines and global; `js/chat.js` (547), `js/reviews.js` (247, ES module), `js/translations.js` (560, `window.translations.{ar,en,tr}`), `projects.js` (static project list), `js/api-client.js` (ES module shared with the admin).
- **Third-party assets:** Google Fonts (Cairo + Outfit, 12 weights), Font Awesome 6.5.1 (full CSS from cdnjs), vanilla-tilt 1.8.0 (cdnjs).
- **i18n:** `data-i18n` / `data-i18n-placeholder` attributes, replaced by `innerHTML` from `window.translations`. Language comes from `?lang=`, then `localStorage.selectedLang`, then the browser language. An inline head script sets `lang`/`dir` before render.

### How it talks to the backend

| Feature | Endpoint | Notes |
|---|---|---|
| Projects | `GET /api/v1/projects` (published only) | **Merged with the static `projects.js` list** (see bug B1) |
| Site settings | `GET /api/v1/settings` | Email, WhatsApp number, social URLs, `hero_available`; `notify_email` and `admin_scratchpad` are filtered out |
| Quotation form | `POST /api/v1/inquiries` (15 per 15 min per IP, honeypot) | Falls back to Web3Forms, then `mailto:` |
| Chat widget | `POST /api/v1/inquiries` with `source: chat_widget` | Same fallbacks |
| Reviews | `GET /api/v1/reviews` (approved only), `POST /api/v1/reviews` (5/hour) | New reviews are `pending` until an admin approves them |

The database already supports everything the public site needs: `projects` (AR/EN/TR title and description, image, URL, category, type, year, technologies JSON, `status`, `sort_order`), `inquiries`, `reviews`, `site_settings`. **No schema change is needed for Phase 3.**

## 2. Baseline measurements

Lighthouse 12 run locally (Chrome, `http://localhost:3999/?lang=en`, local test DB with the 8 real portfolio projects):

| | Performance | Accessibility | Best practices | SEO | LCP | Speed Index |
|---|---|---|---|---|---|---|
| Mobile | **54** | 94 | 100 | 54* | **12.0 s** | **29.3 s** |
| Desktop | 83 | 94 | 100 | 54* | 2.2 s | 1.7 s |

\* The local server runs as `development`, which sends `X-Robots-Tag: noindex` on purpose; that alone fails "is-crawlable". The other SEO failures are real (below).

Page weight is 1,951 KiB. The images folder holds 5.4 MB of PNGs: project screenshots are 294–841 KB each, the 479 KB `dn.png` is preloaded as the hero image, and the 748 KB `devnaji-portfolio.png` is the social share image.

## 3. Findings

### Bugs (functional)

| # | Issue | Where | Impact |
|---|---|---|---|
| B1 | Projects from the API are **merged** with the static `projects.js` list. A project the admin sets to Draft or Archived still shows publicly if it is also in `projects.js` | `index.html` inline module | Admin "status" doesn't control visibility, which breaks the Phase 2 projects workflow |
| B2 | "Request a similar project" in the project dialog maps categories to `website` / `mobile` / `custom_system`, values the select doesn't have, and writes to `#form-details`, which doesn't exist | `script.js` ~L1281 | The button scrolls but pre-fills nothing |
| B3 | If the backend, Web3Forms and everything else fail, the form opens `mailto:` **and shows "Sent successfully"** | `script.js` ~L1077 | False success: the visitor thinks the request was sent |
| B4 | With "WhatsApp" chosen, the form opens WhatsApp and shows success **without saving the inquiry** to the backend | `script.js` ~L1003 | WhatsApp requests never reach the admin "Client requests" list |
| B5 | The WhatsApp message text is hard-coded in Arabic | `script.js` | English/Turkish visitors send an Arabic template |
| B6 | Validation uses `alert()`; errors aren't shown next to the field | `script.js` | Poor UX; not localized for all keys |
| B7 | `sitemap.xml` uses the namespace `http://www.sitemaps.com/...`; the correct one is `sitemaps.org` | `sitemap.xml` | Search engines may reject the sitemap |
| B8 | Links use `href="javascript:void(0)"` in the mobile bottom nav | `index.html` | "Links are not crawlable" (Lighthouse SEO) |
| B9 | The footer year is hard-coded to 2026 in two places | `index.html`, `chat` footer | Will go stale |
| B10 | Heading levels skip (h1 → h3) and some icon-only links have no accessible name | Hero, bento cards | Lighthouse accessibility failures |

### Content and trust problems
- **Statistics with no source:** "98% client satisfaction", "100% reliability", "Trusted by ambitious clients and companies", counters animating to 10+/5/98. The Phase 3 brief forbids fabricated achievements. The admin settings `stat_satisfaction` / `stat_projects` / `stat_experience` exist, but the page ignored them and hard-coded the numbers.
- **Chat widget claims:** "Available now · reply in minutes" and "Secure, encrypted chat". The widget is a form that creates an inquiry; nothing is real-time or end-to-end encrypted.
- **Inflated copy:** "digital dominance", "skyrocket", "unparalleled performance", "SLA-backed", "international security and encryption standards". These are hard to back up and read as template text.
- **Identity mix-up:** the page alternates between "I" (personal portfolio) and "we" (studio). The brief positions DevNaji as a software studio brand.
- **Tech list** includes tools the portfolio doesn't show (Swift, Kotlin, .NET, AWS, Redis, Power BI). The redesign keeps only the services the existing site already offered, described in plain terms.

### Visual and UX problems
- A **3.35-second intro animation** (canvas particles plus SVG masks) blocks scrolling on every visit (`overflow:hidden` until it ends). It's the main cause of the 12 s mobile LCP.
- A custom cursor, magnetic buttons, 3D tilt, a noise overlay, aurora gradients and glass on every card: heavy and distracting, and the opposite of "minimal".
- **Crowded mobile UI:** bottom tab bar, floating social button, chat bubble, scroll-to-top button and the header, all fixed at once.
- The submit button has `cursor: none`, so desktop users with the custom cursor turned off see no pointer.
- **Inconsistent styling:** hundreds of inline `style=""` attributes (the review card, modals and form), several "V6/V7/V13/V20" layers of CSS overriding each other, and an unused Font Awesome download of about 100 KB CSS plus fonts.
- The hero headline is a typewriter effect cycling job titles. It doesn't say what DevNaji delivers and causes layout movement.
- Portfolio cards scroll horizontally with drag-to-scroll on desktop, which hides most projects.

### Performance problems
- Render-blocking CSS: 3,498 lines of `style.css` plus Font Awesome from a third-party CDN.
- 12 font weights across 2 families.
- No WebP/AVIF; full-size PNG screenshots load for 300 px-wide cards.
- `vanilla-tilt` loads from a CDN for a single card.
- Scroll handlers run layout reads (`getBoundingClientRect` on six sections) on every scroll event.

### SEO
- `<title>`/description stay English-only whatever the language; there's no per-language canonical, and `og:locale` is fixed to `ar_YE`.
- The JSON-LD is otherwise good (Person, Organization, Service, FAQPage) and is kept.
- `robots.txt` contains `Content-Signal: search=yes, ai-train=no, ai-input=yes`. Lighthouse flags it as an unknown directive, but it's a deliberate AI-usage policy that Google ignores, so it's kept.

### Accessibility
- Modals are `div`s without focus management (except the review modal's close button); the review modal has no labelled close button.
- The language dropdown has no `aria-expanded` and no keyboard support.
- Several elements only respond to `mouseenter`.

### What works and is kept
- The backend APIs, rate limits, honeypot, review approval flow and settings filtering.
- The JSON-LD structure, hreflang alternates and the AI/markdown files.
- Trilingual content: every existing translation key is either reused or replaced by a new key in all three languages.
- The chat widget's flow (name → contact → message → saved inquiry, with WhatsApp/email shortcuts). It's restyled, and its unsupported claims are removed.
- The legal pages' content and `legal.js`.

## 4. Decisions for the redesign

1. The **API is the source of truth for projects.** `projects.js` is used only when the API is unreachable (static hosting or an outage), never merged in.
2. **Remove every unsourced statistic.** The only number shown is the live count of published projects.
3. The **intro animation, custom cursor, tilt, magnetic effects, noise and Font Awesome are removed.** Icons become an inline SVG sprite.
4. **One coherent design system** (see `PHASE_3_DESIGN_SYSTEM.md`), replacing `style.css` on the homepage and legal pages.
5. The **contact form always saves to the backend first.** WhatsApp becomes an option after the save, and failures show a real error with alternatives.
6. **Server-side language for `/?lang=xx`:** the Node server sets `lang`, `dir`, title, description, canonical and `og:locale` in the HTML, so crawlers and no-JS visitors get the right language.
7. Images are converted to WebP at sensible sizes; the PNG originals stay for the admin and as fallbacks.

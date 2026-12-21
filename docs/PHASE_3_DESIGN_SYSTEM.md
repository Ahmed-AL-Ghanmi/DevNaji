# Phase 3: DevNaji design system (public website)

One stylesheet, `css/site.css`, used by `index.html`, `privacy.html` and `terms.html`. The admin keeps `css/admin.css`, the login page `css/style.css`.

## Principles
1. Personal brand of Ahmed Al-Ghanmi: first person, no agency tone.
2. Real data only. No invented numbers, clients or testimonials.
3. Same experience in Arabic (RTL), English and Turkish. Layouts use logical properties.
4. Phones get an app layout, not a squeezed desktop page.

## Colour
Taken from the logo: navy, royal blue, light blue, teal. No yellow or gold.
Values are tokens at the top of `css/site.css`. The light theme overrides them under `:root[data-theme="light"]`.

| Token | Use |
|---|---|
| `--accent`, `--accent-hi`, `--royal`, `--teal` | Buttons, links, active states, highlights |
| `--text`, `--muted`, `--faint` | Text levels |
| `--tint`, `--line`, `--g1` | Glass fills and borders |
| `--bar`, `--sheet`, `--well` | Header, phone sheets, form fields |

Measured contrast: no text below AA (4 runs: light and dark, phone and desktop).

## Themes and language
`js/theme.js` runs in the head: it follows the device, and the header button switches and remembers the choice. The first language follows the device too, until the visitor chooses one.

## Type
Montserrat (Latin headings), Inter (Latin text), IBM Plex Sans Arabic. Arabic never gets letter-spacing.

## Components
| Component | Notes |
|---|---|
| Header | Glass bar, logo without background, centred links, theme, language, call to action |
| Phone app bar | Home, Projects, Chat, My accounts, More. Sheets open from the bottom |
| Hero preview | Browser frame: the DevNaji picture first, then five published projects |
| Logo card | Logo artwork with years of work; the number comes from the setting `stat_experience` |
| Skills | Icons per technology; a dot marks what is used in a published project |
| Project tools | One panel with search and filters. 2 × 2 grid on phones, one row on larger screens. Counts follow the search |
| Project carousel | 3 cards on desktop, touch, mouse drag, arrows, keyboard |
| Request chat | Guided steps, labelled "not AI". It says "sent" only after the server saved the request |
| Pointer | `images/cursor.svg` and `cursor-hand.svg` with the system pointer as fallback, plus a soft trailing ring. Mouse only |
| Back to top | Desktop. Below 1380 px it sits above the chat button, clear of the carousel arrows |

## Motion
Scroll-driven reveals, page transitions, theme reveal, ripple, card tilt. Everything decorative stops with "reduce motion", and content stays visible without JavaScript or scroll-animation support. The phone hero never fades while it is being read.

## Accessibility rules
Visible focus ring; labels on every icon button; 24 px minimum tap area; one `h1`; search results announced with `role="status"`; dialogs return focus.

## Version 7.3
- **Cut corners** come from `corner-shape: bevel`. Browsers without it (Safari, Firefox) show rounded corners.
- **Page banner:** `.section-head` on the site and `.page-head` in the dashboard, with a slanted plate at the end of the line.
- **Project page:** `dialog.modal--page`, full screen on phones.

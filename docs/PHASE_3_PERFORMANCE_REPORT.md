# Phase 3: Performance report

Lighthouse 12 on this computer, homepage, 2026-12-21, asset version 4.4. One run each. "Before" is the old site on the same computer.

| | Old site, mobile EN | Now, mobile EN | Now, mobile AR | Now, mobile TR | Old site, desktop EN | Now, desktop EN |
|---|---|---|---|---|---|---|
| Performance | 54 | 73 | 72 | 72 | 83 | **97** |
| Accessibility | 94 | 100 | 100 | 100 | 94 | 100 |
| Best practices | 100 | 100 | 100 | 100 | 100 | 100 |
| SEO | 54 | 61 | 61 | 61 | 54 | 61 |
| Main content (LCP) | 12.0 s | 4.5 s | 3.4 s | 3.4 s | 2.2 s | 1.0 s |
| Blocking time | not recorded here | 220 ms | 680 ms | 700 ms | not recorded here | 0 ms |
| Layout shift | 0.074 | 0.007 | 0 | 0.007 | 0.043 | 0.024 |
| Download | 1,951 KiB | 561 KiB | 715 KiB | 748 KiB | 1,951 KiB | 564 KiB |

The local server sends `noindex` and no compression, which lowers SEO and mobile speed.

## With compression, without the local noindex (closer to live hosting)
| Mobile | Performance | LCP | Blocking time | Download | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|---|---|
| English | **86** | 2.1 s | 480 ms | 355 KiB | 100 | 100 | 92 |
| Arabic | **80** | 2.1 s | 740 ms | 450 KiB | 100 | 96 | 92 |
| Turkish | **84** | 2.2 s | 570 ms | 507 KiB | 100 | 96 | 92 |

The two 96 scores come from "429 Too Many Requests" messages caused by many test loads in a row, not from the page.

## Reading the numbers
- An earlier, simpler Phase 3 version scored 92–95 on mobile and 100 on desktop. Glass, two themes and scroll motion cost mobile speed. This is a trade-off, not an improvement.
- Scores move by about 10 points between runs on this computer.
- Most phone time is style and layout work (2.8–4.5 s on Lighthouse's slowed-down processor), not scripts (about 0.3 s).
- SEO stops at 92 because Lighthouse does not know the deliberate `Content-Signal` line in `robots.txt`.

## Next opportunities
Minify CSS and JavaScript (about 49 KiB); fewer glass layers on phones; automatic WebP for admin uploads. Check that the live host compresses text files.

## Version 7.3: compression inside the app
Lighthouse on the local server, simulated phone, one run each. Scores vary by a few points between runs.

| Page | Performance | LCP | Size | Accessibility | Best practices |
|---|---|---|---|---|---|
| Arabic, phone, **before** | 78 | 4.0 s | 674 KiB | 100 | 100 |
| Arabic, phone, after | 87 (another run: 83) | 2.5 s | 381 KiB | 100 | 100 |
| Turkish, phone, after | 83 | 2.9 s | 371 KiB | 100 | 100 |
| English, phone, after | 82 | 2.7 s | 342 KiB | 100 | 96, see below |
| Arabic, desktop, after | 98 | 0.7 s | 368 KiB | 100 | 100 |

- `backend/src/utils/compressedStatic.js` sends HTML, CSS and JS as Brotli or gzip, compressed once and kept in memory. The page went from 100 KB to 18 KB and `site.css` from 143 KB to 26 KB.
- Unchanged files answer 304. A new version shows at once.
- The blocking time on phones did not improve (190 ms before, 360–500 ms after). It comes from the animations and the script, and is the next thing to work on.
- SEO reads 61 only because the local server sends `noindex`. English shows 96 because the local request limit answered 429 during that run.

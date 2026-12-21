/**
 * DevNaji — light or dark
 * Runs in <head> before the first paint, so the page never flashes in the wrong theme.
 * It follows the device until the visitor presses the button; that choice is then remembered here.
 */
(() => {
    const KEY = 'devnaji_theme';
    const root = document.documentElement;
    const device = window.matchMedia('(prefers-color-scheme: light)');
    const COLORS = { dark: '#0B1120', light: '#DCE7FA' };
    const saved = () => { try { const v = localStorage.getItem(KEY); return COLORS[v] ? v : null; } catch { return null; } };

    function apply(theme) {
        root.dataset.theme = theme;
        document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = COLORS[theme]; });
        document.querySelectorAll('[data-theme-toggle]').forEach(b => b.setAttribute('aria-pressed', String(theme === 'dark')));
    }
    const current = () => saved() || (device.matches ? 'light' : 'dark');

    apply(current());
    document.addEventListener('DOMContentLoaded', () => apply(current()));

    // The homepage shows one section at a time, chosen by the address (#work, #contact…). It lives here so that
    // the right one is there from the first paint, and so that links and Back work even if js/site.js fails.
    if (document.currentScript?.hasAttribute('data-loader')) {
        // Language and direction, also before the first paint: ?lang= wins, then the saved choice, then the browser
        const LANGS = ['ar', 'en', 'tr'];
        const asked = (new URLSearchParams(location.search).get('lang') || '').toLowerCase();
        let lang = asked;
        if (!LANGS.includes(lang)) { try { lang = localStorage.getItem('selectedLang'); } catch { lang = ''; } }
        if (!LANGS.includes(lang)) lang = LANGS.find(l => l !== 'en' && (navigator.language || '').toLowerCase().startsWith(l)) || 'en';
        root.lang = lang;
        root.dir = lang === 'ar' ? 'rtl' : 'ltr';
        root.classList.add('js');

        const VIEWS = ['home', 'about', 'skills', 'work', 'reviews', 'services', 'process', 'why', 'faq', 'contact'];
        const show = id => {
            if (!VIEWS.includes(id) || root.dataset.view === id) return;
            root.dataset.view = id;
            window.dispatchEvent(new CustomEvent('devnaji:view', { detail: id }));
        };
        window.devnajiViews = { list: VIEWS, show };
        show('home');
        show(location.hash.slice(1));
        window.addEventListener('hashchange', () => {
            const before = root.dataset.view;
            show(location.hash.slice(1) || 'home'); // other anchors, such as "skip to content", stay in the section
            if (root.dataset.view !== before) window.scrollTo({ top: 0, behavior: 'instant' });
        });
    }

    // Opening screen: each time the homepage is opened or refreshed (data-loader), but not on the way back from
    // the privacy and terms pages. It ends when the first view is really ready, at the first touch, key or
    // scroll, and after about 3 s at the latest (css/site.css has a last resort too). With reduced motion it stands still.
    const isHome = document.currentScript?.hasAttribute('data-loader');
    const arrival = performance.getEntriesByType?.('navigation')[0]?.type;
    let fromInside = arrival === 'back_forward';
    try { // the other pages leave a note for the next one
        if (isHome) { fromInside ||= arrival !== 'reload' && sessionStorage.getItem('devnaji_inside') === '1'; sessionStorage.removeItem('devnaji_inside'); }
        else sessionStorage.setItem('devnaji_inside', '1');
    } catch { /* private mode: the opening screen simply shows */ }
    if (isHome && !fromInside) {
        const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
        const pause = ms => new Promise(r => setTimeout(r, ms));
        root.dataset.loading = 'on';
        const finish = () => {
            if (root.dataset.loading !== 'on') return;
            events.forEach(n => window.removeEventListener(n, finish));
            root.dataset.loading = 'out';
            setTimeout(() => { delete root.dataset.loading; document.querySelector('.loader')?.remove(); }, 520);
        };
        events.forEach(n => window.addEventListener(n, finish, { passive: true }));
        const ready = new Promise(r => document.addEventListener('DOMContentLoaded', r)).then(() => Promise.all([
            document.fonts?.ready,
            document.querySelector('.showcase-cover img')?.decode().catch(() => { /* shown without it */ }),
        ]));
        let isReady = false;
        Promise.race([ready, pause(2100)]).then(() => { isReady = true; });
        // The number and the liquid: they wait at 92% until the first view is ready, then run to 100%
        let p = 0, last = performance.now();
        const start = last;
        const tick = now => {
            if (root.dataset.loading !== 'on') return;
            const goal = Math.min(isReady ? 100 : 92, (now - start) / 14);
            p = Math.min(goal, p + Math.max(0, now - last) * 0.13);
            last = now;
            const box = document.querySelector('.loader');
            if (box) { box.style.setProperty('--p', p.toFixed(1)); box.querySelector('.loader-num span').textContent = String(Math.round(p)); }
            if (p >= 100) setTimeout(finish, 240); else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        setTimeout(finish, 3300); // a page in the background draws no frames
    }
    device.addEventListener?.('change', () => { if (!saved()) apply(current()); });
    window.addEventListener('storage', e => { if (e.key === KEY) apply(current()); }); // other open tabs

    // From one page to another: name the fixed parts just for the transition (see css/site.css)
    window.addEventListener('pageswap', e => { if (e.viewTransition) root.dataset.move = 'page'; });
    window.addEventListener('pagereveal', e => {
        if (!e.viewTransition) { if (root.dataset.move === 'page') delete root.dataset.move; return; } // also a page restored by Back
        root.dataset.move = 'page';
        e.viewTransition.finished.finally(() => { if (root.dataset.move === 'page') delete root.dataset.move; });
    });

    document.addEventListener('click', e => {
        const btn = e.target.closest?.('[data-theme-toggle]');
        if (!btn) return;
        const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
        const change = () => { try { localStorage.setItem(KEY, next); } catch { /* private mode: lasts for this page */ } apply(next); };
        if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { change(); return; }
        // The new theme opens as a circle from the button
        const r = btn.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
        root.dataset.move = 'theme';
        const move = document.startViewTransition(change);
        move.ready.then(() => root.animate(
            { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
            { duration: 620, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
        )).catch(() => { /* skipped: the theme has changed anyway */ });
        move.finished.finally(() => { if (root.dataset.move === 'theme') delete root.dataset.move; });
    });
})();

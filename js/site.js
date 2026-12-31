/* =====================================================================
   DevNaji — public website script (Phase 3)
   Language, navigation, portfolio (live API, static fallback), contact form,
   quick-message launcher, reviews. No dependencies.
   ===================================================================== */

const API = (window.DEVNAJI_API_BASE || '/api/v1').replace(/\/$/, '');
const LANGS = ['ar', 'en', 'tr'];
const WEB3FORMS_KEY = '477c15ca-fe8b-4efe-a5ee-f531c0171185'; // public form key; used only when our API is unreachable
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Screenshots that have optimised WebP versions in /images (name-400.webp, name-800.webp)
const OPTIMIZED = new Set(['alghouli', 'amtc', 'devandinn', 'devnaji-portfolio', 'sakgroup', 'shammar', 'wcfw', 'yodt']);
const CATEGORIES = ['web', 'app', 'sys'];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const state = {
    lang: document.documentElement.lang || 'en',
    projects: [],
    projectsStatus: 'loading', // loading | ready | error
    filter: 'all',
    settings: {},
    reviews: [],
    showcaseIndex: 0,
    showcaseTimer: null,
};

// ---------------------------------------------------------------------
// i18n
// ---------------------------------------------------------------------
function dict(lang = state.lang) {
    const all = window.translations || {};
    return all[lang] || all.en || {};
}
function t(key, vars) {
    let s = dict()[key];
    if (s === undefined) s = (window.translations?.en || {})[key] ?? '';
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v);
    return s;
}

function applyLanguage(lang, { persist = false, updateUrl = false } = {}) {
    if (!LANGS.includes(lang)) lang = 'en';
    state.lang = lang;
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    if (persist) {
        try { localStorage.setItem('selectedLang', lang); localStorage.setItem('devnaji_lang', lang); } catch { /* private mode */ }
    }
    if (updateUrl) {
        const url = new URL(location.href);
        url.searchParams.set('lang', lang);
        history.replaceState(null, '', url);
    }

    // The server usually sends the right language already, so only write what differs
    $$('[data-i18n]').forEach(el => { const v = t(el.dataset.i18n); if (v && el.textContent !== v) el.textContent = v; });
    // Only our own static dictionary is ever inserted as HTML
    $$('[data-i18n-html]').forEach(el => { const v = t(el.dataset.i18nHtml); if (v && el.innerHTML !== v) el.innerHTML = v; });
    $$('[data-i18n-placeholder]').forEach(el => { const v = t(el.dataset.i18nPlaceholder); if (v) el.placeholder = v; });
    $$('[data-i18n-aria]').forEach(el => { const v = t(el.dataset.i18nAria); if (v) el.setAttribute('aria-label', v); });

    document.title = t('meta_title');
    $('meta[name="description"]')?.setAttribute('content', t('meta_desc'));

    $('#langCurrent').textContent = lang.toUpperCase();
    $$('[data-lang]').forEach(b => b.setAttribute('aria-current', String(b.dataset.lang === lang)));
    $$('[data-cv-lang]').forEach(a => a.setAttribute('aria-current', String(a.dataset.cvLang === lang)));
    const formLang = $('#f-lang');
    if (formLang && !formLang.dataset.touched) formLang.value = lang;
    renderNext();
    state.assistant?.relabel();
    requestAnimationFrame(moveNavIndicator);
    renderStatus();
    renderFacts();
    renderFilters();
    renderProjects();
    renderFeatured();
    renderShowcase();
    renderReviews();
    renderRating();
}

// ---------------------------------------------------------------------
// Header, navigation, language menu, mobile menu
// ---------------------------------------------------------------------
// It sits opposite the chat button, and steps aside while a project arrow passes under it
function coversArrow(btn) {
    if (currentView() !== 'work') return false;
    const b = btn.getBoundingClientRect();
    const r = $('#carouselPrev').getBoundingClientRect();
    return r.width > 0 && r.left < b.right + 8 && r.right > b.left - 8 && r.top < b.bottom + 60 && r.bottom > b.top - 60;
}
function initHeader() {
    const header = $('#siteHeader');
    let ticking = false;
    const update = () => {
        header.classList.toggle('is-solid', window.scrollY > 16);
        const top = $('#toTop');
        top.classList.toggle('is-shown', window.scrollY > window.innerHeight * 0.8 && !coversArrow(top));
        ticking = false;
    };
    window.addEventListener('scroll', () => {
        if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();

    // Active section in the main nav
    window.addEventListener('devnaji:view', syncView);
    syncView();

    // Language menu (button + list, keyboard friendly)
    const btn = $('#langBtn');
    const list = $('#langList');
    const close = (focusBtn) => {
        list.hidden = true; btn.setAttribute('aria-expanded', 'false');
        if (focusBtn) btn.focus();
    };
    btn.addEventListener('click', () => {
        const open = list.hidden;
        list.hidden = !open; btn.setAttribute('aria-expanded', String(open));
        if (open) (list.querySelector('[aria-current="true"]') || list.querySelector('button')).focus();
    });
    list.addEventListener('keydown', e => {
        const items = $$('button', list);
        const i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
        if (e.key === 'Escape') close(true);
        if (e.key === 'Tab') close(false);
    });
    document.addEventListener('click', e => { if (!list.hidden && !e.target.closest('.lang')) close(false); });
    $$('[data-lang]').forEach(b => b.addEventListener('click', () => {
        const change = () => {
            applyLanguage(b.dataset.lang, { persist: true, updateUrl: true });
            if (!list.hidden) close(true);
        };
        // The page melts from one language into the other instead of jumping
        pageMove('fade', change);
    }));

    // Bottom sheets of the app bar: the menu and the accounts
    initSheet($('#mobileMenu'), $('#menuBtn'));
    initSheet($('#accountsSheet'), $('#accountsBtn'));
    initCvMenus();
    initPageMoves();
}

function initCvMenus() {
    const menus = $$('[data-cv-menu]');
    if (!menus.length) return;
    const closeMenu = (menu, focusBtn = false) => {
        const list = $('[data-cv-list]', menu);
        const btn = $('[data-cv-toggle]', menu);
        if (!list || list.hidden) return;
        list.hidden = true;
        btn?.setAttribute('aria-expanded', 'false');
        if (focusBtn) btn?.focus();
    };
    menus.forEach(menu => {
        const btn = $('[data-cv-toggle]', menu);
        const list = $('[data-cv-list]', menu);
        if (!btn || !list) return;
        btn.addEventListener('click', () => {
            const willOpen = list.hidden;
            menus.forEach(m => { if (m !== menu) closeMenu(m, false); });
            list.hidden = !willOpen;
            btn.setAttribute('aria-expanded', String(willOpen));
            if (willOpen) {
                (list.querySelector('[aria-current="true"]') || list.querySelector('a'))?.focus();
            }
        });
        list.addEventListener('keydown', e => {
            const items = $$('a', list);
            const i = items.indexOf(document.activeElement);
            if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
            if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
            if (e.key === 'Escape') { e.preventDefault(); closeMenu(menu, true); }
            if (e.key === 'Tab') closeMenu(menu, false);
        });
        $$('a', list).forEach(a => a.addEventListener('click', () => closeMenu(menu, false)));
    });
    document.addEventListener('click', e => {
        menus.forEach(menu => {
            if (!menu.contains(e.target)) closeMenu(menu, false);
        });
    });
}
// Changes the page behind a short transition; without support, or with reduced motion, at once
// Which menu entry a section belongs to, and the order they are read in
const VIEW_GROUPS = { home: ['home'], about: ['about', 'skills'], work: ['work', 'reviews'], services: ['services', 'process', 'why', 'faq'], contact: ['contact'] };
const VIEW_TITLES = { home: 'nav_home', about: 'nav_about', skills: 'nav_skills', work: 'nav_work', reviews: 'reviews_eyebrow', services: 'nav_services', process: 'nav_process', why: 'why_tab', faq: 'nav_faq', contact: 'nav_contact' };
const views = window.devnajiViews;
const currentView = () => document.documentElement.dataset.view || 'home';
function syncView() {
    const id = currentView();
    const group = Object.keys(VIEW_GROUPS).find(g => VIEW_GROUPS[g].includes(id));
    $$('.main-nav a[data-nav]').forEach(a => a.setAttribute('aria-current', String(a.dataset.nav === group)));
    $$('.tabbar a').forEach(a => a.setAttribute('aria-current', String(a.hash === `#${group}`)));
    // Sections without a tab of their own are reached through "More"
    $('#menuBtn').setAttribute('aria-current', String(!['home', 'work'].includes(group)));
    $$('.mobile-menu nav a, .subnav a').forEach(a => a.setAttribute('aria-current', String(a.hash === `#${id}`)));
    renderNext();
    moveNavIndicator();
}
// The way on at the end of a section; the first view has its own cards and the last one is the form
function renderNext() {
    const nav = $('#nextView');
    const list = views?.list || [];
    const next = list[list.indexOf(currentView()) + 1];
    nav.hidden = !next || currentView() === 'home';
    if (nav.hidden) return;
    $('a', nav).href = `#${next}`;
    $('#nextTitle').textContent = t(VIEW_TITLES[next]);
}
function openView(id, { focus = true } = {}) {
    const from = views.list.indexOf(currentView()), to = views.list.indexOf(id);
    if (from === to) { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); return; }
    pageMove(to > from ? 'forward' : 'back', () => {
        views.show(id);
        if (location.hash !== `#${id}`) location.hash = id; // a normal history entry: Back works
        window.scrollTo({ top: 0, behavior: 'instant' });
        const title = focus && $(`#${id} :is(h1, h2)`); // keyboard and screen reader continue in the new section
        if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
    });
}
function pageMove(kind, change) {
    const root = document.documentElement;
    if (reduceMotion || !document.startViewTransition) { change(); return; }
    root.dataset.move = kind;
    const move = document.startViewTransition(change);
    pageMove.current = move;
    move.ready.catch(() => { /* skipped by a newer one or a hidden tab: the change itself still happened */ });
    move.finished.finally(() => {
        if (pageMove.current !== move) return; // a newer one is running
        pageMove.current = null;
        delete root.dataset.move;
    });
}
// Menu links open their section like the next screen of an app, forwards or backwards
function initPageMoves() {
    document.addEventListener('click', e => {
        const a = e.target.closest?.('a[href^="#"]');
        if (!a || a.matches('.skip-link, [data-launcher-close]') || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        const id = a.hash.slice(1);
        if (!views?.list.includes(id)) return;
        e.preventDefault();
        openView(id);
    });
    // While a transition plays, clicks land on its picture of the page: end it and pass the click on
    document.addEventListener('click', e => {
        if (!pageMove.current || e.target !== document.documentElement) return;
        pageMove.current.skipTransition();
        requestAnimationFrame(() => requestAnimationFrame(() => document.elementFromPoint(e.clientX, e.clientY)?.closest('a, button')?.click()));
    });
    $('#toTop').addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
        $('.brand').focus({ preventScroll: true });
    });
}
function initSheet(sheet, opener) {
    const close = (restoreFocus = true) => {
        leave(sheet, [{ opacity: 1 }, { opacity: 0 }]);
        document.body.classList.remove('menu-open');
        opener.setAttribute('aria-expanded', 'false');
        if (restoreFocus) opener.focus();
    };
    opener.addEventListener('click', () => {
        cancelLeave(sheet);
        sheet.hidden = false;
        document.body.classList.add('menu-open');
        opener.setAttribute('aria-expanded', 'true');
        $('a', sheet).focus();
    });
    $('[data-sheet-close]', sheet).addEventListener('click', () => close());
    sheet.addEventListener('click', e => { if (e.target.closest('a')) close(false); else if (e.target === sheet) close(); });
    sheet.addEventListener('keydown', e => {
        if (e.key === 'Escape') close();
        if (e.key === 'Tab') { // keep focus inside the open menu
            const f = $$('a, button', sheet).filter(el => el.offsetParent !== null);
            const first = f[0], last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    });
    window.matchMedia('(min-width: 900px)').addEventListener?.('change', ev => { if (ev.matches && !sheet.hidden) close(false); });
}
// Closing transitions: the element stays until its animation ends, then becomes hidden
function leave(el, frames, done) {
    const finish = () => { el.hidden = true; el.inert = false; done?.(); };
    if (reduceMotion || !el.animate) { finish(); return; }
    el.inert = true;
    const a = el.animate(frames, { duration: 170, easing: 'ease-out' });
    el._leaving = a;
    a.onfinish = () => { el._leaving = null; finish(); };
}
function cancelLeave(el) {
    if (!el._leaving) return;
    el._leaving.onfinish = null;
    el._leaving.cancel();
    el._leaving = null;
    el.inert = false;
}
// The glass plate behind the active link slides from one link to the next
function moveNavIndicator() {
    const mark = $('.nav-indicator');
    const active = $('.main-nav a[aria-current="true"]');
    const tabs = [...$('#tabbar').children].filter(e => !e.matches('.tab-mark')); // the same idea in the app bar on phones
    const tab = tabs.findIndex(a => a.getAttribute('aria-current') === 'true');
    if (tab >= 0) $('#tabbar').style.setProperty('--tab', tab);
    $('.tab-mark').style.opacity = tab >= 0 ? '1' : '0';
    if (!mark) return;
    mark.style.opacity = active ? '1' : '0';
    if (!active) return;
    mark.style.setProperty('--x', `${active.offsetLeft}px`);
    mark.style.setProperty('--w', `${active.offsetWidth}px`);
}

// ---------------------------------------------------------------------
// Reveal on scroll (content stays visible if this never runs)
// ---------------------------------------------------------------------
let revealObserver = null;
function reveal(els) {
    if (!revealObserver) { els.forEach(el => el.classList.add('is-visible')); return; }
    els.forEach(el => {
        // Neighbours in the same row appear one after another
        const row = Array.from(el.parentElement.children).filter(x => x.hasAttribute('data-reveal'));
        const i = row.indexOf(el);
        el.style.setProperty('--i', String(el.classList.contains('step') ? i : i % 4));
        revealObserver.observe(el);
    });
}
function initReveal() {
    if (!reduceMotion && 'IntersectionObserver' in window) {
        revealObserver = new IntersectionObserver((entries, obs) => {
            entries.forEach(e => {
                // Also show blocks that a fast scroll or an anchor jump has already passed
                if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
                e.target.classList.add('is-visible');
                obs.unobserve(e.target);
            });
        }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
        // Ambient movement stops while the hero is off screen
        new IntersectionObserver(([e]) => $('#home').classList.toggle('is-idle', !e.isIntersecting)).observe($('#home'));
    }
    reveal($$('[data-reveal]'));
}
// Soft light under the pointer on glass cards; one listener, at most one update per frame
// A soft ring that trails the pointer and answers to what is under it. The pointer itself stays a normal
// (restyled) cursor, so aiming is never delayed; touch screens and reduced motion get neither.
function initCursor() {
    if (reduceMotion || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const ring = h('div', { class: 'cursor-ring', 'aria-hidden': 'true' });
    document.body.append(ring);
    let x = 0, y = 0, rx = 0, ry = 0, frame = 0;
    const step = () => {
        rx += (x - rx) * 0.2; ry += (y - ry) * 0.2;
        ring.style.translate = `${rx.toFixed(1)}px ${ry.toFixed(1)}px`;
        frame = Math.abs(x - rx) + Math.abs(y - ry) > 0.3 ? requestAnimationFrame(step) : 0;
    };
    document.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') return;
        x = e.clientX; y = e.clientY;
        if (!ring.classList.contains('is-on')) { rx = x; ry = y; ring.classList.add('is-on'); }
        const el = e.target.closest?.('a, button, summary, label, select, input, textarea, .work-grid');
        // Dialogs sit in the browser's top layer, above everything else: the ring rests there
        ring.dataset.on = !el ? '' : el.matches('input:not([type="radio"], [type="checkbox"]), textarea, select') ? 'text' : el.matches('.work-grid') ? 'drag' : 'link';
        if (!frame) frame = requestAnimationFrame(step);
    }, { passive: true });
    document.addEventListener('pointerdown', () => ring.classList.add('is-down'), { passive: true });
    document.addEventListener('pointerup', () => ring.classList.remove('is-down'), { passive: true });
    document.documentElement.addEventListener('pointerleave', () => ring.classList.remove('is-on'));
}
function initPointerLight() {
    if (reduceMotion) return;
    // A press answers with a ripple from the exact point that was touched
    document.addEventListener('pointerdown', e => {
        const b = e.target.closest?.('.btn, .as-option, .tabbar > :is(a, button), .chip');
        if (!b || b.disabled) return;
        const r = b.getBoundingClientRect();
        const dot = h('span', { class: 'ripple', 'aria-hidden': 'true' });
        dot.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;--d:${Math.hypot(r.width, r.height) * 2}px`;
        const clip = h('span', { class: 'ripple-clip', 'aria-hidden': 'true' }, dot);
        b.append(clip);
        dot.addEventListener('animationend', () => clip.remove());
        setTimeout(() => clip.remove(), 900);
    }, { passive: true });
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0;
    document.addEventListener('pointermove', e => {
        const card = e.target.closest?.('.card--hover');
        if (!card || frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            const b = card.getBoundingClientRect();
            card.style.setProperty('--mx', `${Math.round(e.clientX - b.left)}px`);
            card.style.setProperty('--my', `${Math.round(e.clientY - b.top)}px`);
            // and the card leans slightly towards the pointer
            card.style.setProperty('--ry', `${(((e.clientX - b.left) / b.width) * 7 - 3.5).toFixed(2)}deg`);
            card.style.setProperty('--rx', `${(3.5 - ((e.clientY - b.top) / b.height) * 7).toFixed(2)}deg`);
        });
    }, { passive: true });
}

// ---------------------------------------------------------------------
// Small DOM helper (text is always set as text, never as HTML)
// ---------------------------------------------------------------------
function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === false || v === null || v === undefined) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
    }
    children.flat().forEach(c => { if (c !== null && c !== undefined && c !== false) el.append(c); });
    return el;
}
function icon(name, extra = '') {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', `icon ${extra}`.trim());
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
}

function safeUrl(url, fallback = '') {
    if (!url || typeof url !== 'string') return fallback;
    const u = url.trim();
    if (u === '#' || u === '') return fallback;
    if (/^(images\/|\/images\/)/.test(u)) return u;
    try {
        const p = new URL(u, location.origin);
        return (p.protocol === 'https:' || p.protocol === 'http:') ? p.href : fallback;
    } catch { return fallback; }
}
function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

// ---------------------------------------------------------------------
// API helpers
// ---------------------------------------------------------------------
async function getJSON(path) {
    const res = await fetch(`${API}${path}`, { headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
    return data.data;
}
async function postJSON(path, body) {
    let res;
    try {
        res = await fetch(`${API}${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(body),
        });
    } catch (e) {
        throw Object.assign(new Error('network'), { status: 0 });
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
    return data;
}

// ---------------------------------------------------------------------
// Site settings (managed in the admin panel)
// ---------------------------------------------------------------------
function formatPhone(digits) {
    // +90 535 525 54 46 style for Turkish numbers, plain +digits otherwise
    if (/^90\d{10}$/.test(digits)) return `+90 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10)}`;
    return `+${digits}`;
}
function waNumber() {
    const n = String(state.settings.whatsapp_number || '905355255446').replace(/\D/g, '');
    return n || '905355255446';
}
function contactEmail() {
    const e = String(state.settings.contact_email || 'hello@devnaji.com').trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : 'hello@devnaji.com';
}
async function loadSettings() {
    try {
        state.settings = (await getJSON('/settings')) || {};
    } catch { return; /* keep the defaults written in the HTML */ }
    const email = contactEmail();
    const wa = waNumber();
    $$('[data-contact="email"]').forEach(a => { a.href = `mailto:${email}`; });
    $$('[data-contact-text="email"]').forEach(el => { el.textContent = email; });
    $$('[data-contact="whatsapp"]').forEach(a => { a.href = `https://wa.me/${wa}`; });
    $$('[data-contact-text="whatsapp"]').forEach(el => { el.textContent = formatPhone(wa); });
    $$('[data-social]').forEach(a => {
        const url = safeUrl(state.settings[a.dataset.social]);
        if (url) a.href = url;
    });
    const years = Number.parseInt(state.settings.stat_experience, 10);
    if (years > 0 && years < 80) $$('#statYears, [data-years]').forEach(e => { e.textContent = String(years); }); // edited in the dashboard
    renderStatus();
}
// Words of the first view that can be edited in the dashboard; without them the dictionary is used
function renderHeroText() {
    for (const key of ['hero_tag', 'hero_lead']) {
        const el = $(`[data-i18n="${key}"]`);
        const text = String(state.settings[`${key}_${state.lang}`] || '').trim() || t(key);
        if (el && el.textContent !== text) el.textContent = text;
    }
}
function renderStatus() {
    renderHeroText();
    const v = state.settings.hero_available;
    const st = v === 'false' ? 'busy' : (v === 'limited' ? 'limited' : 'open');
    $$('[data-status]').forEach(p => { p.dataset.state = st; });
    const text = t(st === 'busy' ? 'hero_status_busy' : st === 'limited' ? 'hero_status_limited' : 'hero_status');
    $$('[data-status-text]').forEach(s => { s.textContent = text; });
}

// ---------------------------------------------------------------------
// Projects (API is the source of truth; projects.js only if the API is unreachable)
// ---------------------------------------------------------------------
function normalizeProject(p) {
    const cats = String(p.category || '').toLowerCase().split(/[\s,]+/).filter(c => CATEGORIES.includes(c));
    let tech = p.technologies;
    if (typeof tech === 'string') { try { tech = JSON.parse(tech); } catch { tech = []; } }
    return {
        id: p.id,
        title: { ar: p.title_ar || p.title, en: p.title_en || p.title, tr: p.title_tr || p.title_en || p.title },
        desc: {
            ar: p.description_ar || p.description,
            en: p.description_en || p.description,
            tr: p.description_tr || p.description_en || p.description,
        },
        image: p.image || 'images/logo.png',
        link: safeUrl(p.link || p.project_url),
        cats,
        type: p.type || '',
        year: p.year || '',
        tech: Array.isArray(tech) ? tech.filter(x => typeof x === 'string').slice(0, 12) : [],
    };
}
function imageSources(path) {
    const m = /^\/?images\/([a-z0-9-]+)\.png$/i.exec(path || '');
    if (m && OPTIMIZED.has(m[1].toLowerCase())) {
        const n = m[1].toLowerCase();
        return { src: `images/${n}-800.webp`, srcset: `images/${n}-400.webp 400w, images/${n}-800.webp 800w` };
    }
    return { src: safeUrl(path, 'images/logo.png'), srcset: null };
}
function loadStaticProjects() {
    return new Promise((resolve, reject) => {
        if (Array.isArray(window.portfolioProjects)) return resolve(window.portfolioProjects);
        const s = document.createElement('script');
        s.src = 'projects.js?v=3.0';
        s.onload = () => Array.isArray(window.portfolioProjects) ? resolve(window.portfolioProjects) : reject(new Error('empty'));
        s.onerror = reject;
        document.head.append(s);
    });
}
async function loadProjects() {
    state.projectsStatus = 'loading';
    renderProjects();
    renderFeatured();
    let list;
    try {
        list = await getJSON('/projects');
        state.projectsSource = 'api';
    } catch {
        try { list = await loadStaticProjects(); state.projectsSource = 'static'; } catch { list = null; }
    }
    if (!Array.isArray(list)) {
        state.projectsStatus = 'error';
    } else {
        state.projects = list.map(normalizeProject);
        state.projectsStatus = 'ready';
    }
    renderFacts();
    renderFilters();
    renderProjects();
    renderFeatured();
}
const projTitle = p => p.title[state.lang] || p.title.en || '';
const projDesc = p => p.desc[state.lang] || p.desc.en || '';
const catLabel = c => t(`cat_${c}`);

// Problem, features and status written in js/project-details.js; the site's own project has no external link
function projectExtra(p) {
    const key = p.link ? hostOf(p.link).replace(/^www\./, '') : (/devnaji/i.test(p.title.en) ? 'devnaji.com' : '');
    const all = window.projectDetails || {};
    return Object.hasOwn(all, key) ? all[key] : null;
}
const statusLabel = extra => t(extra.status === 'growing' ? 'st_growing' : 'st_live');

// Marks the skills that appear in a published project; the list itself is fixed in the page
function renderSkills() {
    const used = new Set(state.projects.flatMap(p => p.tech.map(x => x.trim().toLowerCase())));
    $$('[data-tech]').forEach(li => {
        const on = used.has(li.dataset.tech);
        li.classList.toggle('is-used', on);
        li.querySelector('.visually-hidden')?.remove();
        if (on) li.append(h('span', { class: 'visually-hidden', lang: state.lang, text: ` (${t('skills_used')})` }));
    });
}

function renderFacts() {
    renderSkills();
    const li = $('#factProjects');
    if (!li) return;
    const n = state.projects.length;
    li.hidden = !(state.projectsStatus === 'ready' && n > 0);
    const fact = $('[data-id-projects]'); // keeps its place while the projects load, so nothing moves when they arrive
    fact.hidden = li.hidden && state.projectsStatus !== 'loading';
    fact.style.visibility = li.hidden ? 'hidden' : '';
    if (!li.hidden) {
        // Number formatting follows the page language; Arabic keeps Latin digits for clarity
        const num = new Intl.NumberFormat(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : state.lang).format(n);
        $('[data-id-count]').textContent = num;
        $('#factProjectsText').innerHTML = t('fact_projects', { n: num });
    }
}

const FILTER_ICONS = { all: 'grid', web: 'monitor', app: 'phone', sys: 'layers' };
// Search ignores case, accents and the usual spelling variants, so "انشاء" finds "إنشاء" and "istanbul" finds "İstanbul"
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ı/g, 'i');
function searchedProjects() {
    const words = plain(state.query || '').split(/\s+/).filter(Boolean);
    if (!words.length) return state.projects;
    return state.projects.filter(p => {
        const text = plain([...Object.values(p.title), ...Object.values(p.desc), ...p.tech, ...p.cats.map(catLabel), p.type, p.year, hostOf(p.link)].join(' '));
        return words.every(w => text.includes(w));
    });
}
function renderFilters() {
    const wrap = $('#workFilters');
    if (!wrap) return;
    const used = CATEGORIES.filter(c => state.projects.some(p => p.cats.includes(c)));
    $('#workTools').hidden = state.projectsStatus !== 'ready' || state.projects.length < 2;
    wrap.hidden = used.length < 2;
    if (wrap.hidden) state.filter = 'all';
    const found = searchedProjects();
    const focused = document.activeElement?.dataset.filter; // the buttons are rebuilt: keep the keyboard where it was
    wrap.replaceChildren(...['all', ...used].map(c => {
        const n = c === 'all' ? found.length : found.filter(p => p.cats.includes(c)).length;
        return h('button', {
            type: 'button', class: 'chip', 'aria-pressed': String(state.filter === c), 'data-filter': c,
            onclick: () => { state.filter = c; renderFilters(); renderProjects(); },
        }, icon(FILTER_ICONS[c] || 'grid'), h('span', { class: 'chip-t', text: t(`filter_${c}`) }), h('span', { class: 'count', text: String(n) }));
    }));
    if (focused) wrap.querySelector(`[data-filter="${focused}"]`)?.focus({ preventScroll: true });
}
function initSearch() {
    const input = $('#workSearch');
    const clear = $('#workSearchClear');
    const run = () => { state.query = input.value.trim(); clear.hidden = !input.value; renderFilters(); renderProjects(); };
    let wait = 0;
    input.addEventListener('input', () => { clear.hidden = !input.value; clearTimeout(wait); wait = setTimeout(run, 160); });
    input.addEventListener('keydown', e => {
        if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; run(); }
        if (e.key === 'Enter') input.blur(); // closes the keyboard of a phone
    });
    clear.addEventListener('click', () => { input.value = ''; run(); input.focus(); });
    state.resetSearch = () => { input.value = ''; state.filter = 'all'; run(); input.focus({ preventScroll: true }); };
}

// First view: the first published projects, in the order set in the dashboard. Three on large screens (CSS);
// up to six in the moving row of a phone
function renderFeatured() {
    if (state.projectsStatus === 'loading') return;
    const list = state.projects.slice(0, 6);
    $('#featured').hidden = !list.length;
    const count = $('#featuredCount');
    count.hidden = !list.length;
    count.textContent = String(state.projects.length);
    $('#featuredRow').replaceChildren(...list.map(p => {
        const img = imageSources(p.image);
        return h('button', { type: 'button', class: 'feat', onclick: () => openProject(p) },
            h('span', { class: 'visually-hidden', text: `${t('home_open')}: ` }),
            h('span', { class: 'feat-shot' }, h('img', { src: img.src, srcset: img.srcset, sizes: img.srcset ? '(min-width: 900px) 380px, 80vw' : null, alt: '', width: 800, height: 500, loading: 'lazy', decoding: 'async' })),
            h('span', { class: 'feat-text' },
                h('span', { class: 'feat-meta', text: [p.cats[0] && catLabel(p.cats[0]), p.year].filter(Boolean).join(' · ') }),
                h('strong', { text: projTitle(p) }),
                icon('arrow', 'feat-go icon--flip')));
    }));
}
// The six steps come in one after the other while the page scrolls down to them, and then stay
function initRoad() {
    const road = $('.road');
    if (!road || reduceMotion || !('IntersectionObserver' in window)) return;
    road.classList.add('is-staged');
    const io = new IntersectionObserver(entries => {
        entries.filter(e => e.isIntersecting || (e.boundingClientRect.height && e.boundingClientRect.bottom < 0)).forEach((e, i) => {
            e.target.style.setProperty('--wait', `${i * (window.innerWidth >= 900 ? 380 : 160)}ms`); // side by side they arrive together, so they take longer turns
            e.target.classList.add('is-on');
            io.unobserve(e.target);
            if (!$('li:not(.is-on)', road)) road.classList.add('is-complete'); // the travelling dash waits for the whole line
        });
    }, { rootMargin: '0px 0px -24% 0px', threshold: 0.25 });
    $$('li', road).forEach(li => io.observe(li));
}
// A short bright dash travels along the line, from one step to the next, and each icon answers as it arrives
function initRoadRunner() {
    const road = $('.road');
    if (!road || reduceMotion || !road.animate || !('ResizeObserver' in window)) return;
    const NS = 'http://www.w3.org/2000/svg', DASH = 30, GO = 1000, REST = 420;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'road-run');
    svg.setAttribute('aria-hidden', 'true');
    const glow = document.createElementNS(NS, 'path'), dash = document.createElementNS(NS, 'path');
    glow.setAttribute('class', 'road-glow');
    svg.append(glow, dash);
    road.prepend(svg);
    let moves = [], seen = false, held = false, size = '';
    const play = () => moves.forEach(m => (seen && !held ? m.play() : m.pause()));
    const legs = () => {
        const box = road.getBoundingClientRect(), lying = window.innerWidth >= 900, r = lying ? 11 : 9;
        const rtl = document.documentElement.dir === 'rtl';
        const at = $$('li', road).map(li => {
            const p = $('.road-pin', li), l = li.getBoundingClientRect();
            // offsets instead of the pin's own box: it may still be growing into place
            return { x: l.left - box.left + p.offsetLeft + p.offsetWidth / 2, y: l.top - box.top + p.offsetTop + p.offsetHeight / 2, below: l.bottom - box.top - 13, edge: (rtl ? l.left + 1 : l.right - 1) - box.left };
        });
        return at.slice(1).map((b, i) => {
            const a = at[i], sx = Math.sign(b.x - a.x), sy = Math.sign(b.y - a.y);
            return lying
                ? `L${a.edge - sx * r} ${a.y}Q${a.edge} ${a.y} ${a.edge} ${a.y + sy * r}L${a.edge} ${b.y - sy * r}Q${a.edge} ${b.y} ${a.edge + sx * r} ${b.y}L${b.x} ${b.y}`
                : `L${a.x} ${a.below - r}Q${a.x} ${a.below} ${a.x + sx * r} ${a.below}L${b.x - sx * r} ${a.below}Q${b.x} ${a.below} ${b.x} ${a.below + r}L${b.x} ${b.y}`;
        }).reduce((all, leg) => [...all, (all.at(-1) || `M${at[0].x} ${at[0].y}`) + leg], []);
    };
    const build = () => {
        if (!road.offsetWidth) return;
        const now = `${road.offsetWidth}x${road.offsetHeight}${document.documentElement.dir}`;
        if (now === size) return;
        size = now;
        moves.forEach(m => m.cancel());
        const paths = legs(), ends = [0, ...paths.map(d => { dash.setAttribute('d', d); return dash.getTotalLength(); })];
        glow.setAttribute('d', paths.at(-1));
        const total = ends.at(-1), duration = paths.length * (GO + REST) + REST * 2;
        const frames = [];
        ends.forEach((len, i) => {
            const here = i * (GO + REST), strokeDashoffset = DASH / 2 - len;
            frames.push({ offset: here / duration, strokeDashoffset, easing: 'linear' }, { offset: Math.min(1, (here + REST) / duration), strokeDashoffset, easing: 'cubic-bezier(.5, 0, .3, 1)' });
        });
        frames.push({ offset: 1, strokeDashoffset: DASH / 2 - total });
        moves = [glow, dash].map(p => { p.style.strokeDasharray = `${DASH} ${total + DASH}`; return p.animate(frames, { duration, iterations: Infinity }); });
        $$('.road-pin', road).forEach((pin, i) => {
            const hit = i * (GO + REST) / duration, step = 260 / duration;
            moves.push(pin.animate([{ offset: 0, scale: 1 }, ...(i ? [{ offset: hit - step / 2, scale: 1 }] : []), { offset: hit + step, scale: 1.16 }, { offset: hit + step * 2.4, scale: 1 }, { offset: 1, scale: 1 }], { duration, iterations: Infinity }));
        });
        play();
    };
    new ResizeObserver(build).observe(road);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; play(); }).observe(road);
    road.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { held = true; play(); } });
    road.addEventListener('pointerleave', () => { held = false; play(); });
}
// On phones one project stands in the middle and the next one follows by itself. A bar per project fills up
// until then. Touching or dragging the row holds it for a moment; the button stops it for good.
function initFeatured() {
    initMovingRow({ row: $('#featuredRow'), marks: $('#featuredMarks'), btn: $('#featuredPause'), words: ['row_pause', 'row_play'] });
    ['reviews', 'homeReviews'].forEach(id => initMovingRow({
        row: $(id === 'reviews' ? '#reviewsGrid' : '#homeReviewsRow'), marks: $(`#${id}Marks`), btn: $(`#${id}Pause`), prev: $(`#${id}Prev`), next: $(`#${id}Next`),
        ctrl: $(`#${id}Ctrl`), stay: id === 'reviews' ? 8000 : 5500, words: ['rev_pause', 'rev_play'], // longer: there is text to read
    }));
}
function initMovingRow({ row, marks, btn, prev, next, ctrl, stay: STAY = 3600, words }) {
    const TICK = 100;
    const sign = () => (document.documentElement.dir === 'rtl' ? -1 : 1);
    const room = () => row.scrollWidth - row.clientWidth;
    const step = () => { const c = row.children; return c.length > 1 ? Math.abs(c[1].offsetLeft - c[0].offsetLeft) : 0; };
    const go = (i, behavior = 'smooth') => row.scrollTo({ left: sign() * i * step(), behavior });
    let now = -1, spent = 0, restUntil = 0, onScreen = false, stopped = reduceMotion;
    const rest = ms => { restUntil = Math.max(restUntil, performance.now() + ms); };
    const mark = () => {
        const cards = row.children, at = step() ? Math.min(cards.length - 1, Math.round(Math.abs(row.scrollLeft) / step())) : 0;
        if (at === now) return;
        now = at; spent = 0;
        [...cards].forEach((c, i) => c.classList.toggle('is-now', i === at));
        [...marks.children].forEach((m, i) => { m.className = i < at ? 'is-past' : i === at ? 'is-now' : ''; m.style.removeProperty('--fill'); });
    };
    // Past the last one it fades back to the first instead of racing through all of them
    const turn = by => {
        const n = row.children.length, to = (now + by + n) % n;
        if (!ctrl || Math.abs(to - now) < 2 || reduceMotion || !row.animate) return go(to, reduceMotion ? 'instant' : 'smooth');
        row.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).onfinish = () => { go(to, 'instant'); row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 }); };
    };
    const rebuild = () => { if (ctrl) ctrl.hidden = row.children.length < 2; now = -1; marks.replaceChildren(...[...row.children].map(() => h('i', {}))); mark(); };
    const label = () => { btn.setAttribute('aria-label', t(words[stopped ? 1 : 0])); $('use', btn).setAttribute('href', stopped ? '#i-play' : '#i-pause'); marks.classList.toggle('is-still', stopped); };
    row.addEventListener('scroll', mark, { passive: true });
    new MutationObserver(() => { rebuild(); label(); }).observe(row, { childList: true });
    window.addEventListener('resize', mark);
    btn.addEventListener('click', () => { stopped = !stopped; restUntil = 0; label(); });
    [[prev, -1], [next, 1]].forEach(([b, by]) => b?.addEventListener('click', () => { rest(4000); spent = 0; turn(by); }));
    // A finger or the mouse takes over at once, also in the middle of a move
    ['pointerdown', 'touchstart'].forEach(n => row.addEventListener(n, () => { rest(4000); row.scrollTo({ left: row.scrollLeft, behavior: 'instant' }); }, { passive: true }));
    ['touchmove', 'wheel', 'keydown'].forEach(n => row.addEventListener(n, () => rest(4000), { passive: true }));
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }, { threshold: 0.4 }).observe(row);
        setInterval(() => {
            if (stopped || !onScreen || document.hidden || drag || performance.now() < restUntil || room() < 8 || $('dialog[open]') || row.querySelector(':focus-visible')) return;
            spent += TICK;
            marks.children[now]?.style.setProperty('--fill', Math.min(1, spent / STAY));
            if (spent >= STAY) { spent = 0; turn(1); }
        }, TICK);
    }
    rebuild();
    label();
    // Fingers scroll the row natively; this is the same movement for a mouse
    let drag = null;
    row.addEventListener('dragstart', e => e.preventDefault());
    row.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !e.button && room() > 8) drag = { x: e.clientX, left: row.scrollLeft, moved: false }; });
    window.addEventListener('pointermove', e => {
        if (!drag || (!drag.moved && Math.abs(e.clientX - drag.x) < 6)) return;
        drag.moved = true;
        row.classList.add('is-dragging');
        row.scrollLeft = drag.left - (e.clientX - drag.x);
    });
    const release = e => {
        const d = drag;
        drag = null;
        if (!d?.moved) return;
        rest(4000);
        const swallow = ev => { ev.preventDefault(); ev.stopPropagation(); }; // the end of a drag opens nothing
        window.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 60);
        const from = Math.round(Math.abs(d.left) / step()), now = Math.abs(row.scrollLeft) / step(), gone = now - from;
        const to = Math.abs(gone) > 0.12 && Math.round(now) === from ? from + Math.sign(gone) : Math.round(now);
        row.scrollTo({ left: sign() * Math.max(0, to) * step(), behavior: reduceMotion ? 'auto' : 'smooth' });
        setTimeout(() => row.classList.remove('is-dragging'), 600);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
}
// The technology rows glide in an endless loop: the copies are for the eye only
function initTicker() {
    if (reduceMotion) return;
    $$('.tick').forEach(ul => {
        ul.append(...[0, 1, 2].flatMap(() => [...ul.children]).map(li => { const c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true'); return c; }));
        ul.classList.add('is-moving');
    });
}

function projectCard(p) {
    const title = projTitle(p);
    const img = imageSources(p.image);
    const media = h('div', { class: 'project-media' },
        h('img', {
            src: img.src, srcset: img.srcset, sizes: img.srcset ? '(min-width: 1000px) 380px, (min-width: 640px) 46vw, 92vw' : null,
            alt: title, width: 800, height: 500, loading: 'lazy', decoding: 'async', draggable: 'false',
        }));
    const meta = h('div', { class: 'project-meta' },
        p.cats.length ? h('span', { class: 'tag', text: catLabel(p.cats[0]) }) : null,
        p.year ? h('span', { text: p.year }) : null,
        projectExtra(p) ? h('span', { class: 'live', text: t('st_live') }) : null);
    const actions = h('div', { class: 'project-actions' },
        h('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => openProject(p), 'aria-label': `${t('work_details')}: ${title}` }, t('work_details')),
        p.link ? h('a', { class: 'btn btn-sm btn-dark', href: p.link, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${t('work_live')}: ${title}` },
            t('work_live'), icon('external', 'icon--flip')) : null);
    return h('article', { class: 'project' },
        media,
        h('div', { class: 'project-body' },
            meta,
            h('h3', { text: title }),
            h('p', { class: 'project-desc', text: projDesc(p) }),
            p.tech.length ? h('ul', { class: 'tech', 'aria-label': t('dlg_tech') }, p.tech.slice(0, 4).map(x => h('li', { text: x }))) : null,
            actions));
}

function renderProjects() {
    const grid = $('#workGrid');
    if (!grid) return;
    if (state.projectsStatus === 'loading') return; // skeletons from the HTML stay
    grid.setAttribute('aria-busy', 'false');
    if (state.projectsStatus === 'error') {
        grid.replaceChildren(h('div', { class: 'state-box' },
            h('p', { text: t('work_error') }),
            h('button', { type: 'button', class: 'btn btn-outline', onclick: loadProjects }, icon('refresh'), t('work_retry'))));
        return;
    }
    const found = searchedProjects();
    const list = state.filter === 'all' ? found : found.filter(p => p.cats.includes(state.filter));
    $('#workFound').textContent = state.query ? t('search_count', { n: list.length, total: state.projects.length }) : '';
    if (!list.length && state.query) {
        grid.replaceChildren(h('div', { class: 'state-box' },
            h('p', { text: t('search_none', { q: state.query }) }),
            h('button', { type: 'button', class: 'btn btn-outline', onclick: () => state.resetSearch() }, icon('refresh'), t('search_all'))));
        state.carousel?.refresh();
        return;
    }
    if (!list.length) {
        grid.replaceChildren(h('p', { class: 'state-box', text: t('work_empty') }));
        return;
    }
    grid.replaceChildren(...list.map(projectCard));
    grid.scrollLeft = 0;
    state.carousel?.refresh();
}

// Project carousel: the browser's own horizontal scrolling with CSS snap points.
// Touch swiping, momentum and vertical page scrolling therefore stay native; this adds arrows,
// the position display, the keyboard and dragging with a mouse. Positions are measured from the
// reading start, so the same arithmetic works for Arabic (where scrollLeft is negative).
function initCarousel() {
    const track = $('#workGrid');
    const bar = $('#carouselBar');
    const prev = $('#carouselPrev'), next = $('#carouselNext');
    const thumb = $('#carouselThumb'), pos = $('#carouselPos'), hint = $('#carouselHint');
    let step = 1, perView = 1, count = 0, index = 0, frame = 0, posText = '';
    const sign = () => (document.documentElement.dir === 'rtl' ? -1 : 1);
    const last = () => Math.max(0, count - perView);
    const goTo = i => track.scrollTo({ left: sign() * Math.min(Math.max(i, 0), last()) * step, behavior: reduceMotion ? 'auto' : 'smooth' });

    const update = () => {
        frame = 0;
        const at = Math.min(Math.abs(track.scrollLeft) / step, last());
        index = Math.round(at);
        thumb.style.transform = `translateX(${sign() * (at / perView) * 100}%)`;
        prev.setAttribute('aria-disabled', String(index <= 0));
        next.setAttribute('aria-disabled', String(index >= last()));
        const text = t(perView > 1 ? 'work_pos_range' : 'work_pos', { a: index + 1, b: Math.min(index + perView, count), n: count });
        if (text !== posText) { posText = text; pos.textContent = text; }
        if (at > 0.3) hint.classList.add('is-done'); // the visitor has found out how it works
    };
    const refresh = () => {
        const cards = $$('.project', track);
        count = cards.length;
        if (!count) { bar.hidden = true; track.classList.add('is-static'); return; }
        const css = getComputedStyle(track);
        const gap = parseFloat(css.columnGap) || 0;
        const inner = track.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
        step = cards[0].offsetWidth + gap;
        perView = Math.max(1, Math.round((inner + gap) / step));
        bar.hidden = count <= perView;
        track.classList.toggle('is-static', count <= perView);
        thumb.style.width = `${(perView / count) * 100}%`;
        update();
    };
    track.addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
    prev.addEventListener('click', () => goTo(index - perView));
    next.addEventListener('click', () => goTo(index + perView));
    track.addEventListener('keydown', e => {
        if (e.target !== track) return;
        const to = { ArrowRight: index + sign(), ArrowLeft: index - sign(), Home: 0, End: last() }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        goTo(to);
    });

    // Dragging with a mouse. Fingers and pens use native scrolling.
    let drag = null;
    track.addEventListener('dragstart', e => e.preventDefault());
    track.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'mouse' || e.button !== 0 || count <= perView) return;
        drag = { x: e.clientX, left: track.scrollLeft, from: index, moved: false, trail: [] };
    });
    window.addEventListener('pointermove', e => {
        if (!drag) return;
        const dx = e.clientX - drag.x;
        if (!drag.moved) {
            if (Math.abs(dx) < 6) return; // still a click
            drag.moved = true;
            track.classList.add('is-dragging');
            hint.classList.add('is-done');
        }
        track.scrollLeft = drag.left - dx;
        drag.trail.push([e.timeStamp, e.clientX]);
        if (drag.trail.length > 6) drag.trail.shift();
    });
    const release = e => {
        if (!drag) return;
        const d = drag;
        drag = null;
        if (!d.moved) return;
        // The click that ends a drag must not open a project or follow a link
        const swallow = ev => { ev.preventDefault(); ev.stopPropagation(); };
        window.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 60);
        // Continue in the direction of the throw, then rest on a card
        const [t0, x0] = d.trail[0] || [e.timeStamp, e.clientX];
        const speed = e.timeStamp > t0 ? (e.clientX - x0) / (e.timeStamp - t0) : 0;
        const at = sign() * (track.scrollLeft - speed * 160) / step;
        let to = Math.round(at);
        const moved = sign() * (track.scrollLeft - d.left);
        if (to === d.from && Math.abs(moved) > step * 0.12) to += Math.sign(moved);
        goTo(to);
        const settle = () => track.classList.remove('is-dragging'); // snapping resumes once at rest
        if ('onscrollend' in window) track.addEventListener('scrollend', settle, { once: true });
        setTimeout(settle, 700);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);

    if ('ResizeObserver' in window) new ResizeObserver(refresh).observe(track);
    state.carousel = { refresh };
}

// Hero showcase: the DevNaji picture that is already in the HTML, then short code samples that type themselves.
// The projects have their own row right below.
const SAMPLES = [
    { file: 'search.js', title: 'code_front', tech: 'JavaScript', code: `// search.js
const find = (projects, text) => {
  const words = plain(text).split(' ');

  return projects.filter(project =>
    words.every(word =>
      project.text.includes(word)));
};` },
    { file: 'server.js', title: 'code_back', tech: 'Node.js · MySQL', code: `app.get('/work', async (_, res) => {
  const rows = await db.query(
    "SELECT * FROM projects " +
    "WHERE status = 'published'"
  );

  res.json({ data: rows });
});` },
    { file: 'home.dart', title: 'code_app', tech: 'Flutter · Dart', code: `class Home extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: ProjectList(),
    );
  }
}` },
];
const TOKENS = /(\/\/.*$)|("[^"]*"|'[^']*')|\b(const|return|async|await|class|extends)\b|(\b[A-Z]\w*|@\w+)|(\w+)(?=\()/g;
function paintLine(line) {
    const parts = [];
    let from = 0;
    for (const m of line.matchAll(TOKENS)) {
        if (m.index > from) parts.push(line.slice(from, m.index));
        parts.push(h('span', { class: `c-${['note', 'text', 'key', 'type', 'call'][m.slice(1).findIndex(Boolean)]}`, text: m[0] }));
        from = m.index + m[0].length;
    }
    parts.push(line.slice(from));
    return parts.filter(Boolean);
}
function buildSamples(stage) {
    stage.append(...SAMPLES.map(s => h('div', { class: 'showcase-slide showcase-code', dir: 'ltr' },
        h('pre', {}, ...s.code.split('\n').map((line, i) => {
            const el = h('span', { class: 'code-line' }, h('span', { class: 'code-text' }, ...paintLine(line)));
            el.style.setProperty('--n', i);
            return el;
        })))));
}
function renderShowcase() {
    const nav = $('#showcaseNav');
    if (!nav) return;
    state.showcaseIndex ??= 0;
    const at = state.showcaseIndex;
    const s = SAMPLES[at - 1];
    nav.replaceChildren(...[null, ...SAMPLES].map((_, i) => h('button', {
        type: 'button', 'aria-label': t('showcase_goto', { n: i + 1 }), 'aria-current': String(i === at),
        onclick: () => { showSlide(i); startShowcase(); },
    })));
    $('#showcaseCaption').replaceChildren(h('span', {}, s ? t(s.title) : 'DevNaji', h('small', { text: s ? s.tech : t('hero_eyebrow'), dir: 'auto' })));
    $('#showcaseUrl').textContent = s ? s.file : 'devnaji.com';
    $('.showcase-url use').setAttribute('href', s ? '#i-code' : '#i-lock');
    $('#showcase').dataset.show = s ? 'code' : 'picture';
}
function showSlide(i) {
    const slides = $$('.showcase-slide');
    const next = (i + slides.length) % slides.length;
    if (next === state.showcaseIndex) return;
    state.showcaseIndex = next;
    slides.forEach((x, k) => x.classList.toggle('is-active', k === next));
    renderShowcase();
}
function startShowcase() {
    clearInterval(state.showcaseTimer);
    if (reduceMotion) return;
    state.showcaseTimer = setInterval(() => {
        if (state.showcasePaused || document.hidden || currentView() !== 'home') return;
        showSlide(state.showcaseIndex + 1);
    }, 7000);
}
function initShowcase() {
    const sc = $('#showcase');
    if (!sc) return;
    buildSamples($('#showcaseStage'));
    startShowcase();
    const pause = v => () => { state.showcasePaused = v; };
    sc.addEventListener('mouseenter', pause(true));
    sc.addEventListener('mouseleave', pause(false));
    sc.addEventListener('focusin', pause(true));
    sc.addEventListener('focusout', pause(false));
}

// ---------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------
function initDialogs() {
    $$('dialog.modal').forEach(d => {
        d.addEventListener('click', e => { if (e.target === d) d.close(); }); // backdrop
        $$('[data-close-dialog]', d).forEach(b => b.addEventListener('click', () => d.close()));
    });
}
let activeProject = null;
function openProject(p) {
    activeProject = p;
    const d = $('#projectDialog');
    const img = imageSources(p.image);
    const im = $('#pdImg');
    im.src = img.src; im.alt = projTitle(p);
    if (img.srcset) { im.srcset = img.srcset; im.sizes = '(min-width: 900px) 600px, 100vw'; } else { im.removeAttribute('srcset'); }
    const extra = projectExtra(p);
    const words = extra && (extra[state.lang] || extra.en);
    const host = p.link ? hostOf(p.link).replace(/^www\./, '') : '';
    $('#pdHost').textContent = host || 'DevNaji';
    $('#pdMeta').replaceChildren(
        ...p.cats.map(c => h('span', { class: 'tag', text: catLabel(c) })),
        extra ? h('span', { class: 'live', text: statusLabel(extra) }) : '');
    $('#pdTitle').textContent = projTitle(p);
    $('#pdDesc').textContent = projDesc(p);
    // Everything that is stored about the project; what is not stored gets no empty box
    const facts = [
        ['layers', 'pd_type', p.cats.map(catLabel).join(state.lang === 'ar' ? '، ' : ', ')],
        ['briefcase', 'pd_field', p.type],
        ['target', 'pd_year', p.year],
        ['check', 'dlg_status', extra && statusLabel(extra)],
        ['globe', 'pd_site', host],
    ].filter(f => f[2]);
    $('#pdFacts').replaceChildren(...facts.map(([ic, key, value]) => h('div', {},
        icon(ic), h('dt', { text: t(key) }), h('dd', { text: value, dir: 'auto' }))));
    $('#pdProblemWrap').hidden = !words;
    $('#pdProblem').textContent = words ? words.problem : '';
    $('#pdFeaturesWrap').hidden = !words;
    $('#pdFeatures').replaceChildren(...(words ? words.features : []).map(x => h('li', {}, icon('check'), h('span', { text: x }))));
    $('#pdTechWrap').hidden = !p.tech.length;
    $('#pdTech').replaceChildren(...p.tech.map(x => {
        const known = $(`#skills [data-tech="${CSS.escape(x.trim().toLowerCase())}"] > svg`); // same picture as in the skills
        return h('li', {}, known ? known.cloneNode(true) : icon('code', 'tech-icon'), h('span', { text: x, dir: 'ltr' }));
    }));
    const visit = $('#pdVisit');
    visit.hidden = !p.link;
    if (p.link) visit.href = p.link;
    const all = state.projects, at = all.indexOf(p);
    $('#pdNav').hidden = all.length < 2 || at < 0;
    [['#pdPrev', -1], ['#pdNext', 1]].forEach(([id, by]) => {
        const other = all[(at + by + all.length) % all.length];
        $(`${id} strong`).textContent = other ? projTitle(other) : '';
        $(id).onclick = () => { openProject(other); $('#pdTitle').focus({ preventScroll: true }); };
    });
    d.scrollTop = 0;
    if (d.open) { if (!reduceMotion && d.animate) $$('.pd-hero, .pd-body', d).forEach(e => e.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2, .7, .2, 1)' })); }
    else d.showModal();
}
function initProjectDialog() {
    $('#pdSimilar').addEventListener('click', () => {
        const p = activeProject;
        $('#projectDialog').close();
        if (!p) return;
        const type = $('#f-type');
        const map = { web: 'web', app: 'app', sys: 'sys' };
        if (p.cats[0] && map[p.cats[0]]) type.value = map[p.cats[0]];
        const msg = $('#f-msg');
        if (!msg.value.trim()) msg.value = `${t('similar_prefix')}${projTitle(p)}\n`;
        goToForm(msg);
    });
}
function goToForm(focusEl) {
    openView('contact', { focus: false });
    setTimeout(() => focusEl?.focus({ preventScroll: true }), reduceMotion ? 0 : 450);
}

// ---------------------------------------------------------------------
// Forms: shared validation helpers
// ---------------------------------------------------------------------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function setError(input, errEl, msg) {
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    errEl.textContent = msg || '';
}
function clearOnInput(form) {
    form.addEventListener('input', e => {
        const el = e.target;
        if (el.getAttribute('aria-invalid') === 'true') {
            el.setAttribute('aria-invalid', 'false');
            const id = el.getAttribute('aria-describedby');
            if (id) $(`#${id}`).textContent = '';
        }
    });
}
function statusBox(box, kind, title, text, actions = []) {
    box.className = `form-status is-${kind}`;
    box.replaceChildren(
        title ? h('strong', { text: title }) : '',
        text ? h('span', { text }) : '',
        actions.length ? h('div', { class: 'status-actions' }, actions) : '');
}
function directContactActions() {
    return [
        h('a', { class: 'btn btn-sm btn-outline', href: `mailto:${contactEmail()}` }, icon('mail'), contactEmail()),
        h('a', { class: 'btn btn-sm btn-outline', href: `https://wa.me/${waNumber()}`, target: '_blank', rel: 'noopener noreferrer' }, icon('whatsapp'), 'WhatsApp'),
    ];
}
function setBusy(btn, busy, labelKey) {
    if (busy) {
        btn.dataset.label = btn.innerHTML;
        btn.disabled = true;
        btn.replaceChildren(h('span', { class: 'spinner', 'aria-hidden': 'true' }), t(labelKey));
    } else if (btn.dataset.label) {
        btn.disabled = false;
        btn.innerHTML = btn.dataset.label;
        $$('[data-i18n]', btn).forEach(el => { el.textContent = t(el.dataset.i18n); });
    }
}

// After a successful send the form is empty. The second half of a double click must not submit that
// empty form, which would replace the success message with validation errors.
function sentGuard(form) {
    let sent = false;
    form.addEventListener('input', () => { sent = false; });
    return { mark: () => { sent = true; }, active: () => sent };
}

// Last-resort delivery when our own API cannot be reached (e.g. the site is served as static files)
async function sendViaWeb3Forms(payload) {
    const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
            access_key: WEB3FORMS_KEY,
            subject: `[DevNaji] ${payload.service || 'request'} — ${payload.name}`,
            from_name: 'DevNaji website',
            ...payload,
        }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error('web3forms');
    return { success: true, data: {} };
}

// ---------------------------------------------------------------------
// Project request form
// ---------------------------------------------------------------------
function initContactForm() {
    const form = $('#contactForm');
    if (!form) return;
    const btn = $('#submitBtn');
    const box = $('#formStatus');
    let sending = false;
    clearOnInput(form);
    const guard = sentGuard(form);
    $('#f-lang').addEventListener('change', e => { e.target.dataset.touched = '1'; });

    // Live character counter & session draft persistence (protects long briefs across accidental refresh)
    const DRAFT_KEY = 'devnaji_quote_draft';
    const draftIds = ['f-name', 'f-email', 'f-phone', 'f-company', 'f-type', 'f-budget', 'f-timeline', 'f-msg'];
    const msgEl = $('#f-msg');
    const msgCount = $('#msgCount');
    const syncMsgCount = () => {
        if (msgCount && msgEl) msgCount.textContent = `${msgEl.value.length} / ${msgEl.maxLength || 4000}`;
    };
    try {
        const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
        if (saved && typeof saved === 'object') {
            draftIds.forEach(id => {
                const el = $(`#${id}`);
                if (el && typeof saved[id] === 'string' && !el.value) el.value = saved[id];
            });
        }
    } catch { /* sessionStorage unavailable */ }
    syncMsgCount();
    form.addEventListener('input', () => {
        syncMsgCount();
        try {
            const snap = {};
            draftIds.forEach(id => { const el = $(`#${id}`); if (el && el.value) snap[id] = el.value; });
            if (Object.keys(snap).length) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(snap));
            else sessionStorage.removeItem(DRAFT_KEY);
        } catch { /* ignore */ }
    });

    // Service cards pre-select the project type
    $$('[data-service]').forEach(a => a.addEventListener('click', () => {
        const sel = $('#f-type');
        if ([...sel.options].some(o => o.value === a.dataset.service)) sel.value = a.dataset.service;
    }));

    const validate = () => {
        const f = {
            name: $('#f-name'), email: $('#f-email'), phone: $('#f-phone'), type: $('#f-type'), msg: $('#f-msg'),
        };
        const method = form.contact_method.value;
        const errors = [];
        const check = (el, errId, bad, key) => {
            setError(el, $(`#${errId}`), bad ? t(key) : '');
            if (bad) errors.push(el);
        };
        check(f.name, 'e-name', f.name.value.trim().length < 2, 'err_name');
        check(f.email, 'e-email', !EMAIL_RE.test(f.email.value.trim()), 'err_email');
        const phone = f.phone.value.trim();
        const phoneBad = phone && !/^\+?[\d\s()-]{7,20}$/.test(phone);
        check(f.phone, 'e-phone', phoneBad || (method === 'whatsapp' && !phone), phoneBad ? 'err_phone' : 'err_phone_wa');
        check(f.type, 'e-type', !f.type.value, 'err_type');
        check(f.msg, 'e-msg', f.msg.value.trim().length < 20, 'err_msg');
        return errors;
    };

    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (sending || guard.active()) return;
        box.className = 'form-status'; box.replaceChildren();
        const errors = validate();
        if (errors.length) { errors[0].focus(); return; }

        const name = $('#f-name').value.trim();
        const email = $('#f-email').value.trim();
        const method = form.contact_method.value;
        const typeSel = $('#f-type');
        const payload = {
            name,
            email,
            phone: $('#f-phone').value.trim() || null,
            company: $('#f-company').value.trim() || null,
            service: typeSel.value,
            budget: $('#f-budget').value || null,
            timeline: $('#f-timeline').value || null,
            preferred_language: $('#f-lang').value || state.lang,
            preferred_method: method,
            message: $('#f-msg').value.trim(),
            source: 'quotation_form',
            website: form.website.value, // honeypot: real visitors leave it empty
        };

        sending = true;
        setBusy(btn, true, 'f_sending');
        let result = null;
        let failure = null;
        try {
            result = await postJSON('/inquiries', payload);
        } catch (err) {
            failure = err;
            // Our API is unreachable (network error / server error): use the backup channel once
            if (err.status === 0 || err.status >= 500 || err.status === 404) {
                try { result = await sendViaWeb3Forms(payload); failure = null; } catch { /* keep original failure */ }
            }
        }
        sending = false;
        setBusy(btn, false);

        if (result) {
            const typeLabel = typeSel.options[typeSel.selectedIndex]?.textContent || payload.service;
            const actions = [];
            if (method === 'whatsapp') {
                const text = t('wa_template', { name, type: typeLabel });
                actions.push(h('a', { class: 'btn btn-sm btn-primary', href: `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener noreferrer' }, icon('whatsapp'), t('ok_wa_btn')));
            }
            const desc = method === 'whatsapp' ? t('ok_desc_whatsapp') : t('ok_desc_email', { email });
            statusBox(box, 'success', t('ok_title', { name }), result.data?.duplicate ? `${desc} ${t('ok_dup')}` : desc, actions);
            const keepLang = $('#f-lang').value;
            form.reset();
            try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
            syncMsgCount();
            guard.mark();
            $('#f-lang').value = keepLang;
        } else {
            statusBox(box, 'error', t('fail_title'), failure?.status === 429 ? t('fail_rate') : t('fail_desc'), directContactActions());
        }
        box.focus({ preventScroll: false });
    });
}

// ---------------------------------------------------------------------
// Request chat: the panel around js/assistant.js
// ---------------------------------------------------------------------
async function sendChatRequest(payload) {
    const data = { ...payload, preferred_language: state.lang };
    try { await postJSON('/inquiries', data); return { ok: true }; } catch (err) {
        if (err.status === 0 || err.status >= 500 || err.status === 404) {
            try { await sendViaWeb3Forms(data); return { ok: true }; } catch { /* report the failure */ }
        }
        return { ok: false, limited: err.status === 429 };
    }
}

function initLauncher() {
    const btn = $('#launcherBtn');
    $('#homeChat').addEventListener('click', e => { e.stopPropagation(); (window.innerWidth < 900 ? $('#tabChat') : $('#launcherBtn')).click(); });
    const tab = $('#tabChat'); // the same chat, opened from the app bar on phones
    const panel = $('#launcherPanel');
    const opener = () => (tab.checkVisibility?.() ? tab : btn);
    const isOpen = () => btn.getAttribute('aria-expanded') === 'true';
    const mark = on => [btn, tab].forEach(b => b.setAttribute('aria-expanded', String(on)));
    const close = (focus = true) => {
        if (!isOpen()) return;
        mark(false);
        document.body.classList.remove('assistant-open');
        leave(panel, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(14px)' }]);
        if (focus) opener().focus();
    };
    // The conversation is a separate small file, fetched on first use. If it cannot be loaded, the
    // panel shows WhatsApp, email and the project form instead.
    const startAssistant = async () => {
        if (state.assistant) { state.assistant.focus(); return; }
        try {
            const { createAssistant } = await import('./assistant.js?v=7.5');
            if (state.assistant) return;
            const whatsappUrl = text => `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}`;
            state.assistant = createAssistant({
                log: $('#asLog'), options: $('#asOptions'), composer: $('#asComposer'), h, icon, t, calm: reduceMotion,
                actions: {
                    send: sendChatRequest,
                    whatsappUrl,
                    whatsapp: () => window.open(whatsappUrl(t('as_wa_hello')), '_blank', 'noopener'),
                    email: () => { window.location.href = `mailto:${contactEmail()}`; },
                    form: () => { close(false); goToForm($('#f-name')); },
                    projects: () => { close(false); openView('work'); },
                },
            });
        } catch { $('#asChat').hidden = true; $('#launcherLinks').hidden = false; }
    };
    const open = () => {
        cancelLeave(panel);
        panel.hidden = false;
        mark(true);
        document.body.classList.add('assistant-open');
        $('#launcherClose').focus({ preventScroll: true });
        startAssistant();
    };
    mark(false);
    [btn, tab].forEach(b => b.addEventListener('click', () => (isOpen() ? close() : open())));
    $('#launcherClose').addEventListener('click', () => close());
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    document.addEventListener('click', e => {
        // composedPath: an option that was clicked may already have been replaced by the next ones
        if (isOpen() && !e.composedPath().some(n => n === $('#launcher') || n === tab)) close(false);
    });
    // On a phone the panel ends above the on-screen keyboard
    const vv = window.visualViewport;
    const fit = () => { if (isOpen()) panel.style.setProperty('--kb', `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`); };
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    $$('[data-launcher-close]', panel).forEach(a => a.addEventListener('click', () => close(false)));
}

// ---------------------------------------------------------------------
// Reviews (approved only) + review form
// ---------------------------------------------------------------------
async function loadReviews() {
    try { state.reviews = (await getJSON('/reviews')) || []; } catch { state.reviews = []; }
    renderReviews();
}
const revWide = window.matchMedia('(min-width: 1100px)'), revMid = window.matchMedia('(min-width: 700px)');
function reviewCard(r) {
    const rating = Math.max(0, Math.min(5, parseInt(r.rating, 10) || 0));
    const comment = r[`comment_${state.lang}`] || r.comment || '';
    const name = (r[`name_${state.lang}`] || r.name || '').trim();
    return h('figure', { class: 'card review' },
        h('div', { class: 'stars', role: 'img', 'aria-label': t('star_n', { n: rating }) },
            Array.from({ length: rating }, () => icon('star', 'icon--fill'))),
        h('blockquote', { dir: 'auto', class: comment.length > 150 ? 'is-long' : '' }, h('p', { text: comment })),
        h('figcaption', {}, h('span', { class: 'rev-mark', 'aria-hidden': 'true', text: ([...name][0] || '').toUpperCase() }), h('span', { dir: 'auto', text: name })));
}
// Homepage: one card at a time. Reviews page: two rows, six cards on a desktop, four on a tablet, two on a phone.
// More than that becomes further pages that move sideways.
function renderReviews() {
    const grid = $('#reviewsGrid');
    if (!grid) return;
    const list = state.reviews;
    const size = revWide.matches ? 6 : revMid.matches ? 4 : 2;
    $('#reviewsEmpty').hidden = list.length > 0;
    grid.hidden = !list.length;
    const pages = [];
    for (let i = 0; i < list.length; i += size) pages.push(h('div', { class: 'rev-page' }, list.slice(i, i + size).map(reviewCard)));
    grid.classList.toggle('is-paged', pages.length > 1);
    grid.replaceChildren(...pages);
    $('#homeReviews').hidden = !list.length;
    $('#homeReviewsRow').replaceChildren(...list.map(reviewCard));
}
[revWide, revMid].forEach(m => m.addEventListener('change', renderReviews));
let ratingValue = 0;
function renderRating() {
    const wrap = $('#rvRating');
    if (!wrap) return;
    wrap.replaceChildren(...[1, 2, 3, 4, 5].flatMap(n => {
        const id = `rv-star-${n}`;
        const input = h('input', { type: 'radio', name: 'rating', id, value: String(n) });
        if (n === ratingValue) input.checked = true;
        input.addEventListener('change', () => { ratingValue = n; paint(); $('#rve-rating').textContent = ''; });
        return [input, h('label', { for: id, title: t('star_n', { n }) }, icon('star', 'icon--fill'), h('span', { class: 'visually-hidden', text: t('star_n', { n }) }))];
    }));
    const paint = () => $$('label', wrap).forEach((l, i) => l.classList.toggle('is-on', i < ratingValue));
    paint();
}
function initReviewForm() {
    const d = $('#reviewDialog');
    const form = $('#reviewForm');
    const box = $('#reviewStatus');
    const btn = $('#reviewSubmit');
    let sending = false;
    $('#openReview').addEventListener('click', () => {
        box.className = 'form-status'; box.replaceChildren();
        btn.hidden = false;
        d.showModal();
        $('#rv-name').focus();
    });
    clearOnInput(form);
    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (sending) return;
        const name = $('#rv-name'), comment = $('#rv-comment');
        const errs = [];
        setError(name, $('#rve-name'), name.value.trim().length < 2 ? t('review_err_name') : '');
        if (name.value.trim().length < 2) errs.push(name);
        $('#rve-rating').textContent = ratingValue ? '' : t('review_rate_first');
        if (!ratingValue) errs.push($('#rvRating input'));
        setError(comment, $('#rve-comment'), comment.value.trim().length < 10 ? t('review_err_comment') : '');
        if (comment.value.trim().length < 10) errs.push(comment);
        if (errs.length) { errs[0].focus(); return; }

        sending = true; setBusy(btn, true, 'review_sending');
        try {
            await postJSON('/reviews', { name: name.value.trim(), rating: ratingValue, comment: comment.value.trim(), language: state.lang });
            statusBox(box, 'success', '', t('review_thanks'));
            form.reset(); ratingValue = 0; renderRating();
            setBusy(btn, false);
            btn.hidden = true; // one review per opening; the dialog can be closed now
        } catch {
            setBusy(btn, false);
            statusBox(box, 'error', '', t('review_error'));
        }
        sending = false;
    });
}

// ---------------------------------------------------------------------
// In-browser agent tools (WebMCP), kept from the previous site
// ---------------------------------------------------------------------
function registerAgentTools() {
    const mc = navigator.modelContext;
    if (!mc || typeof mc.registerTool !== 'function') return;
    try {
        mc.registerTool({
            name: 'list_projects',
            description: 'List or search DevNaji portfolio projects.',
            inputSchema: { type: 'object', properties: { category: { type: 'string', description: 'all, web, app or sys' }, query: { type: 'string' } } },
            execute: async ({ category = 'all', query = '' } = {}) => {
                const q = String(query).toLowerCase();
                const list = state.projects.filter(p => (category === 'all' || p.cats.includes(category))
                    && (!q || `${p.title.en} ${p.desc.en} ${p.tech.join(' ')}`.toLowerCase().includes(q)))
                    .map(p => ({ title: p.title.en, description: p.desc.en, categories: p.cats, year: p.year, url: p.link || null, technologies: p.tech }));
                return { content: [{ type: 'text', text: JSON.stringify(list) }] };
            },
        });
        mc.registerTool({
            name: 'request_quotation',
            description: 'Submit a project quotation request to DevNaji.',
            inputSchema: {
                type: 'object', required: ['name', 'email', 'service', 'message'],
                properties: { name: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' }, company: { type: 'string' }, service: { type: 'string' }, budget: { type: 'string' }, message: { type: 'string' } },
            },
            execute: async input => {
                const data = await postJSON('/inquiries', { ...input, source: 'quotation_form' }).catch(err => ({ success: false, error: err.message }));
                return { content: [{ type: 'text', text: JSON.stringify(data) }] };
            },
        });
        mc.registerTool({
            name: 'get_cv_links',
            description: 'Get direct download and preview URLs for Ahmed Al-Ghanmi (DevNaji) official CV in Arabic, English, and Turkish.',
            inputSchema: { type: 'object', properties: {} },
            execute: async () => ({
                content: [{
                    type: 'text',
                    text: JSON.stringify({
                        ar: { download: '/cv/Ahmed_Al-Ghanmi_CV_AR.pdf', preview: '/cv/Ahmed_Al-Ghanmi_CV_AR.pdf?view=1' },
                        en: { download: '/cv/Ahmed_Al-Ghanmi_CV_EN.pdf', preview: '/cv/Ahmed_Al-Ghanmi_CV_EN.pdf?view=1' },
                        tr: { download: '/cv/Ahmed_Al-Ghanmi_CV_TR.pdf', preview: '/cv/Ahmed_Al-Ghanmi_CV_TR.pdf?view=1' },
                    }),
                }],
            }),
        });
    } catch { /* agent API not available */ }
}

function initContactCopy() {
    $$('[data-copy-contact]').forEach(btn => {
        let timer = null;
        btn.addEventListener('click', async () => {
            const kind = btn.dataset.copyContact;
            const value = kind === 'email' ? contactEmail() : `+${waNumber()}`;
            try {
                await navigator.clipboard.writeText(value);
            } catch {
                const ta = document.createElement('textarea');
                ta.value = value;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); } catch { /* ignore */ }
                ta.remove();
            }
            btn.classList.add('is-copied');
            clearTimeout(timer);
            timer = setTimeout(() => btn.classList.remove('is-copied'), 1800);
        });
    });
}

// ---------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------
// The first screen comes first: the sections below it are laid out one per idle moment, or all at
// once as soon as the visitor does anything, so jumps from the menu always land in the right place.
function renderRemaining() {
    const queue = $$('main > .section');
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    const all = () => {
        queue.splice(0).forEach(s => s.classList.add('is-ready'));
        events.forEach(n => window.removeEventListener(n, all));
    };
    events.forEach(n => window.addEventListener(n, all, { passive: true }));
    const idle = window.requestIdleCallback ? cb => window.requestIdleCallback(cb, { timeout: 400 }) : cb => setTimeout(cb, 60);
    const next = () => {
        queue.shift()?.classList.add('is-ready');
        if (queue.length) idle(next); else all();
    };
    if (location.hash) all(); else idle(next);
}
function boot() {
    $('#year').textContent = String(new Date().getFullYear());
    initHeader();
    initDialogs();
    initProjectDialog();
    initShowcase();
    initCarousel();
    initSearch();
    initContactForm();
    initContactCopy();
    initLauncher();
    initReviewForm();
    applyLanguage(state.lang);
    // Let the browser paint and react to input before the remaining work
    setTimeout(() => {
        initReveal();
        initPointerLight();
        initCursor();
        initTicker();
        initFeatured();
        initRoad();
        initRoadRunner();
        // Late web fonts, language changes and window resizes all change the size of the menu links
        if ('ResizeObserver' in window) {
            const ro = new ResizeObserver(moveNavIndicator);
            $$('.main-nav a').forEach(a => ro.observe(a));
        }
        loadProjects();
        loadSettings();
        loadReviews();
        registerAgentTools();
        renderRemaining();
    }, 0);
}
if (window.translations) boot();
else window.addEventListener('DOMContentLoaded', boot, { once: true });

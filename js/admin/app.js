// Admin application shell: auth, routing, sidebar, topbar, notifications, command palette, shortcuts.
import { api } from './api.js';
import { t, setLang, getLang, LANGS } from './i18n.js';
import { state, can, setPref, QUICK_ACTIONS } from './state.js';
import { esc, $, $$, toast, popover, closePopover, debounce, relTime, initials, openModal, errMessage, fmtDay } from './ui.js';

import dashboard from './views/dashboard.js';
import projects from './views/projects.js';
import tasks from './views/tasks.js';
import calendar from './views/calendar.js';
import notes from './views/notes.js';
import inquiries from './views/inquiries.js';
import clients from './views/clients.js';
import ledger from './views/ledger.js';
import reports from './views/reports.js';
import reviews from './views/reviews.js';
import settings from './views/settings.js';
import audit from './views/audit.js';

const VIEWS = {
    dashboard: { mod: dashboard, icon: 'fa-gauge-high', group: 'g_overview', key: 'd' },
    tasks: { mod: tasks, icon: 'fa-list-check', group: 'g_work', key: 't', badge: 'tasks' },
    calendar: { mod: calendar, icon: 'fa-calendar-days', group: 'g_work', key: 'c' },
    notes: { mod: notes, icon: 'fa-note-sticky', group: 'g_work', key: 'n' },
    inquiries: { mod: inquiries, icon: 'fa-inbox', group: 'g_business', key: 'i', badge: 'inquiries' },
    clients: { mod: clients, icon: 'fa-address-book', group: 'g_business', key: 'l' },
    ledger: { mod: ledger, icon: 'fa-sack-dollar', group: 'g_business', key: 'm' },
    reports: { mod: reports, icon: 'fa-chart-pie', group: 'g_business', key: 'r' },
    projects: { mod: projects, icon: 'fa-briefcase', group: 'g_content', key: 'p' },
    reviews: { mod: reviews, icon: 'fa-star', group: 'g_content', key: 'v', badge: 'reviews' },
    settings: { mod: settings, icon: 'fa-gear', group: 'g_system', key: 's' },
    audit: { mod: audit, icon: 'fa-shield-halved', group: 'g_system', key: 'a', adminOnly: true },
};
const GROUPS = ['g_overview', 'g_work', 'g_business', 'g_content', 'g_system'];
const MOBILE_TABS = ['dashboard', 'tasks', 'inquiries', 'calendar'];



let currentView = null;
let currentCleanup = null;

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function boot() {
    const stored = (() => { try { return localStorage.getItem('dn_admin_lang'); } catch { return null; } })();
    setLang(stored || 'ar');
    applyTheme((() => { try { return localStorage.getItem('dn_admin_theme'); } catch { return null; } })() || 'system');
    $('#bootText').textContent = t('checking_session');

    let me;
    try {
        me = await api.me();
    } catch {
        window.location.replace('login.html');
        return;
    }
    state.user = me.user;
    const withTimeout = (promise, ms, fallback) => Promise.race([
        promise.catch(() => fallback),
        new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
    ]);
    const [prefs, users] = await Promise.all([
        withTimeout(api.prefs(), 5000, {}),
        withTimeout(api.users(), 5000, []),
    ]);
    state.prefs = prefs || {};
    state.users = users || [];
    if (state.prefs.language && state.prefs.language !== getLang()) setLang(state.prefs.language);
    applyTheme(state.prefs.theme || 'system');

    renderShell();
    $('#boot').hidden = true;
    $('#shell').hidden = false;
    window.addEventListener('hashchange', route);
    route();
    refreshLive();
    setInterval(refreshLive, 60000);
    bindShortcuts();
}

// ---------------------------------------------------------------------------
// Theme & language
// ---------------------------------------------------------------------------
const media = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme(pref) {
    const dark = pref === 'dark' || (pref === 'system' && media.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b1120' : '#e9f0fc');
    try { localStorage.setItem('dn_admin_theme', pref); } catch { /* ignore */ }
}
media.addEventListener?.('change', () => applyTheme(state.prefs.theme || 'system'));

export function setTheme(pref) {
    setPref('theme', pref);
    applyTheme(pref);
}
export function changeLanguage(code) {
    setLang(code);
    setPref('language', code);
    renderShell();
    route();
}

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------
function visibleViews() {
    return Object.entries(VIEWS).filter(([, v]) => !v.adminOnly || can.admin());
}

function renderShell() {
    document.title = `${t('app_name')}`;
    const shell = $('#shell');
    shell.classList.toggle('collapsed', Boolean(state.prefs.sidebar_collapsed));
    const roleLabel = t('role_' + state.user.role);

    const nav = GROUPS.map(g => {
        const items = visibleViews().filter(([, v]) => v.group === g);
        if (!items.length) return '';
        return `<div class="nav-group"><div class="nav-group-title">${esc(t(g))}</div>${items.map(([id, v]) => `
            <a class="nav-link" href="#/${id}" data-nav="${id}" title="${esc(t('m_' + id))}">
                <i class="fa-solid ${v.icon}"></i><span>${esc(t('m_' + id))}</span>
                ${v.badge ? `<b class="nav-badge" data-badge="${v.badge}" hidden></b>` : ''}
            </a>`).join('')}</div>`;
    }).join('');

    shell.innerHTML = `
        <aside class="sidebar" id="sidebar" aria-label="${esc(t('app_name'))}">
            <div class="sidebar-head">
                <a class="brand" href="#/dashboard"><span class="brand-mark"><img src="images/logo.webp" alt="" width="260" height="164"></span><span class="brand-text">Dev<b>Naji</b></span></a>
            </div>
            <div class="nav-search"><div class="input-icon"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="navFilter" type="search" placeholder="${esc(t('nav_search'))}" aria-label="${esc(t('nav_search'))}"></div></div>
            <nav class="nav" id="nav">${nav}</nav>
            <div class="sidebar-foot">
                <a class="nav-link" href="index.html" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i><span>${esc(t('visit_site'))}</span></a>
                <button class="nav-link hide-sm" id="collapseBtn" type="button"><i class="fa-solid fa-angles-${document.documentElement.dir === 'rtl' ? 'right' : 'left'}"></i><span>${esc(t('collapse'))}</span></button>
            </div>
        </aside>
        <div class="backdrop" id="backdrop"></div>
        <div class="main">
            <header class="topbar">
                <button class="icon-btn" id="menuBtn" type="button" aria-label="Menu" style="display:none"><i class="fa-solid fa-bars"></i></button>
                <h2 class="topbar-title" id="topTitle"></h2>
                <div class="topbar-spacer"></div>
                <button class="search-trigger" id="searchBtn" type="button" aria-label="${esc(t('search'))}"><i class="fa-solid fa-magnifying-glass"></i><span>${esc(t('search_placeholder'))}</span><kbd>Ctrl K</kbd></button>
                <button class="icon-btn" id="quickBtn" type="button" aria-label="${esc(t('quick_actions'))}" title="${esc(t('quick_actions'))}" ${can.write() ? '' : 'hidden'}><i class="fa-solid fa-plus"></i></button>
                <button class="icon-btn" id="themeBtn" type="button" aria-label="${esc(t('theme'))}" title="${esc(t('theme'))}"><i class="fa-solid fa-circle-half-stroke"></i></button>
                <button class="icon-btn" id="notifBtn" type="button" aria-label="${esc(t('notifications'))}" title="${esc(t('notifications'))}"><i class="fa-regular fa-bell"></i><b class="dot" id="notifDot" hidden></b></button>
                <button class="profile-btn" id="profileBtn" type="button" aria-label="${esc(t('profile'))}">
                    <span class="avatar">${esc(initials(state.user.name))}</span>
                    <span class="who"><b>${esc(state.user.name)}</b><small>${esc(roleLabel)}</small></span>
                </button>
            </header>
            <main class="content" id="view" tabindex="-1"></main>
        </div>
        <nav class="mobile-tabs" aria-label="Mobile">
            ${MOBILE_TABS.map(id => `<button type="button" data-mnav="${id}"><i class="fa-solid ${VIEWS[id].icon}"></i>${esc(t('m_' + id))}${VIEWS[id].badge ? `<b class="nav-badge" data-badge="${VIEWS[id].badge}" hidden></b>` : ''}</button>`).join('')}
            <button type="button" id="mobileMore"><i class="fa-solid fa-bars"></i>${esc(t('more'))}</button>
        </nav>`;

    // Mobile shows the hamburger in the topbar
    const mq = window.matchMedia('(max-width: 900px)');
    const syncMenuBtn = () => { $('#menuBtn').style.display = mq.matches ? 'inline-grid' : 'none'; };
    syncMenuBtn();
    mq.addEventListener?.('change', syncMenuBtn);

    $('#menuBtn').addEventListener('click', () => shell.classList.add('drawer-open'));
    $('#mobileMore').addEventListener('click', () => shell.classList.add('drawer-open'));
    $('#backdrop').addEventListener('click', () => shell.classList.remove('drawer-open'));
    $('#collapseBtn').addEventListener('click', () => {
        const c = !shell.classList.contains('collapsed');
        shell.classList.toggle('collapsed', c);
        setPref('sidebar_collapsed', c);
    });
    $$('[data-mnav]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.mnav)));
    $('#nav').addEventListener('click', (e) => { if (e.target.closest('.nav-link')) shell.classList.remove('drawer-open'); });
    $('#navFilter').addEventListener('input', (e) => {
        const q = e.target.value.trim().toLowerCase();
        $$('#nav .nav-link').forEach(a => { a.hidden = q && !a.textContent.toLowerCase().includes(q); });
        $$('#nav .nav-group').forEach(g => { g.hidden = !$$('.nav-link', g).some(a => !a.hidden); });
    });
    $('#navFilter').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { const first = $$('#nav .nav-link').find(a => !a.hidden); if (first) { location.hash = first.getAttribute('href'); e.target.value = ''; e.target.dispatchEvent(new Event('input')); } }
    });
    $('#searchBtn').addEventListener('click', () => openPalette());
    $('#quickBtn').addEventListener('click', (e) => openQuickMenu(e.currentTarget));
    $('#themeBtn').addEventListener('click', (e) => openThemeMenu(e.currentTarget));
    $('#notifBtn').addEventListener('click', (e) => openNotifications(e.currentTarget));
    $('#profileBtn').addEventListener('click', (e) => openProfileMenu(e.currentTarget));
    applyBadges();
}

// ---------------------------------------------------------------------------
// Routing: #/view[/param]
// ---------------------------------------------------------------------------
export function navigate(path) {
    const target = `#/${path}`;
    if (location.hash === target) route();
    else location.hash = target;
}

async function route() {
    closePopover();
    // Leaving a page closes its dialogs/drawers (they belong to the previous view)
    $$('dialog[open]').forEach(d => d.close());
    $('#shell')?.classList.remove('drawer-open');
    const [name = 'dashboard', ...rest] = location.hash.replace(/^#\/?/, '').split('/');
    let id = VIEWS[name] ? name : 'dashboard';
    if (VIEWS[id].adminOnly && !can.admin()) id = 'dashboard';
    const view = VIEWS[id];
    $$('[data-nav]').forEach(a => { a.classList.toggle('active', a.dataset.nav === id); a.setAttribute('aria-current', a.dataset.nav === id ? 'page' : 'false'); });
    $$('[data-mnav]').forEach(a => a.classList.toggle('active', a.dataset.mnav === id));
    $('#topTitle').textContent = t('m_' + id);
    document.title = `${t('m_' + id)} · ${t('app_name')}`;

    if (typeof currentCleanup === 'function') { try { currentCleanup(); } catch { /* ignore */ } }
    currentCleanup = null;
    const root = $('#view');
    if (currentView !== id) { root.scrollTop = 0; window.scrollTo(0, 0); }
    currentView = id;
    root.innerHTML = '';
    try {
        currentCleanup = await view.mod.render(root, { param: rest.join('/') || '', navigate, refreshLive, setTheme, changeLanguage });
    } catch (err) {
        root.innerHTML = `<div class="error-box" role="alert">${esc(errMessage(err))}</div>`;
    }
}

// ---------------------------------------------------------------------------
// Live data: badges + notifications (every 60 s and after changes)
// ---------------------------------------------------------------------------
let lastNotifs = { data: [], unread: 0 };
export async function refreshLive() {
    try {
        const [d, n] = await Promise.all([api.dashboard(), api.notifications()]);
        state.counts = {
            inquiries: d.inquiries.new || 0,
            tasks: d.tasks.overdue || 0,
            reviews: d.reviews.pending || 0,
        };
        lastNotifs = n;
        applyBadges();
        return d;
    } catch {
        return null;
    }
}
function applyBadges() {
    $$('[data-badge]').forEach(b => {
        const n = state.counts[b.dataset.badge] || 0;
        b.textContent = n > 99 ? '99+' : String(n);
        b.hidden = n === 0;
    });
    const dot = $('#notifDot');
    if (dot) { dot.textContent = lastNotifs.unread > 99 ? '99+' : String(lastNotifs.unread || ''); dot.hidden = !lastNotifs.unread; }
}

const NOTIF_ICON = { inquiry: 'fa-inbox', task_overdue: 'fa-triangle-exclamation', task_due: 'fa-hourglass-half', review: 'fa-star', follow_up: 'fa-phone', event: 'fa-calendar-day', quotation: 'fa-file-invoice' };
function openNotifications(anchor) {
    const items = lastNotifs.data || [];
    const pop = popover(anchor, `
        <div class="notif-panel">
            <div class="menu-head" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                <b>${esc(t('notifications'))}</b>
                <div class="actions"><button class="btn btn-sm btn-ghost" data-readall ${lastNotifs.unread ? '' : 'disabled'}>${esc(t('mark_all_read'))}</button>
                <button class="btn btn-sm btn-ghost btn-icon" data-nset title="${esc(t('notif_settings'))}" aria-label="${esc(t('notif_settings'))}"><i class="fa-solid fa-sliders"></i></button></div>
            </div>
            <div class="notif-list">${items.length ? items.map((n, i) => `
                <div class="notif ${n.read ? '' : 'unread'}" data-i="${i}" role="button" tabindex="0">
                    <span class="n-dot"></span>
                    <span class="li-icon" style="width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:var(--surface-3)"><i class="fa-solid ${NOTIF_ICON[n.type] || 'fa-bell'}"></i></span>
                    <div style="flex:1;min-width:0"><div style="font-size:.74rem;color:var(--muted);font-weight:700">${esc(t('nt_' + n.type))}</div>
                    <div style="font-weight:650">${esc(n.title)}${n.body ? ` <span style="color:var(--muted);font-weight:500">· ${esc(n.body)}</span>` : ''}</div>
                    <div style="font-size:.74rem;color:var(--muted)">${esc(n.type.startsWith('task') || n.type === 'follow_up' || n.type === 'quotation' ? fmtDay(n.date) : relTime(n.date))}</div></div>
                </div>`).join('') : `<div class="empty"><i class="fa-regular fa-bell"></i><h4>${esc(t('no_notifications'))}</h4></div>`}</div>
        </div>`);
    pop.querySelector('[data-readall]')?.addEventListener('click', async () => {
        try { await api.markRead({ all: true }); await refreshLive(); closePopover(); } catch (err) { toast(errMessage(err), 'error'); }
    });
    pop.querySelector('[data-nset]').addEventListener('click', () => { closePopover(); navigate('settings/notifications'); });
    pop.querySelectorAll('.notif').forEach(el => {
        const go = async () => {
            const n = items[Number(el.dataset.i)];
            closePopover();
            if (!n.read) { api.markRead({ keys: [n.key] }).then(refreshLive).catch(() => {}); }
            const [view, ref] = String(n.link || '').split(':');
            if (n.type === 'quotation') navigate('ledger/quotes');
            else if (VIEWS[view]) navigate(ref ? `${view}/${ref}` : view);
        };
        el.addEventListener('click', go);
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    });
}

function openQuickMenu(anchor) {
    const pop = popover(anchor, `<div class="menu-head"><b>${esc(t('quick_actions'))}</b></div>${QUICK_ACTIONS.map(a => `
        <button class="menu-item" data-route="${a.route}"><i class="fa-solid ${a.icon}"></i>${esc(t(a.label))}</button>`).join('')}`);
    pop.querySelectorAll('[data-route]').forEach(b => b.addEventListener('click', () => { closePopover(); navigate(b.dataset.route); }));
}

function openThemeMenu(anchor) {
    const cur = state.prefs.theme || 'system';
    const pop = popover(anchor, ['light', 'dark', 'system'].map(m => `
        <button class="menu-item ${cur === m ? 'active' : ''}" data-theme="${m}"><i class="fa-solid ${{ light: 'fa-sun', dark: 'fa-moon', system: 'fa-desktop' }[m]}"></i>${esc(t('theme_' + m))}${cur === m ? ' <i class="fa-solid fa-check" style="margin-inline-start:auto;color:var(--brand)"></i>' : ''}</button>`).join(''));
    pop.querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', () => { setTheme(b.dataset.theme); closePopover(); }));
}

function openProfileMenu(anchor) {
    const pop = popover(anchor, `
        <div class="menu-head"><b>${esc(state.user.name)}</b><div style="color:var(--muted);font-size:.8rem" class="ltr">${esc(state.user.email)}</div><span class="badge brand" style="margin-top:6px">${esc(t('role_' + state.user.role))}</span></div>
        <div style="padding:6px 0">
            <div style="padding:6px 14px;font-size:.72rem;color:var(--muted);font-weight:700">${esc(t('language'))}</div>
            ${LANGS.map(l => `<button class="menu-item ${getLang() === l.code ? 'active' : ''}" data-lang="${l.code}"><i class="fa-solid fa-language"></i>${esc(l.label)}${getLang() === l.code ? ' <i class="fa-solid fa-check" style="margin-inline-start:auto;color:var(--brand)"></i>' : ''}</button>`).join('')}
            <div class="menu-sep"></div>
            <button class="menu-item" data-go="settings/security"><i class="fa-solid fa-lock"></i>${esc(t('s_security'))}</button>
            <button class="menu-item" data-go="settings"><i class="fa-solid fa-gear"></i>${esc(t('m_settings'))}</button>
            <button class="menu-item" data-help><i class="fa-regular fa-keyboard"></i>${esc(t('keyboard'))}</button>
            <div class="menu-sep"></div>
            <button class="menu-item" data-logout style="color:var(--danger)"><i class="fa-solid fa-right-from-bracket" style="color:var(--danger)"></i>${esc(t('logout'))}</button>
        </div>`);
    pop.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => { closePopover(); changeLanguage(b.dataset.lang); }));
    pop.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { closePopover(); navigate(b.dataset.go); }));
    pop.querySelector('[data-help]').addEventListener('click', () => { closePopover(); showShortcuts(); });
    pop.querySelector('[data-logout]').addEventListener('click', () => api.logout());
}

// ---------------------------------------------------------------------------
// Command palette (global search + navigation + quick actions)
// ---------------------------------------------------------------------------
const RESULT_ROUTE = {
    project: (r) => `projects/${r.id}`, client: (r) => `clients/${r.id}`, inquiry: (r) => `inquiries/${r.id}`,
    task: (r) => `tasks/${r.id}`, note: (r) => `notes/${r.id}`, ledger: (r) => `ledger/${r.id}`, quotation: () => 'ledger/quotes',
};
const RESULT_ICON = { project: 'fa-briefcase', client: 'fa-address-book', inquiry: 'fa-inbox', task: 'fa-list-check', note: 'fa-note-sticky', ledger: 'fa-sack-dollar', quotation: 'fa-file-invoice' };
const RESULT_LABEL = { project: 'm_projects', client: 'm_clients', inquiry: 'm_inquiries', task: 'm_tasks', note: 'm_notes', ledger: 'm_ledger', quotation: 'kind_quotation' };

function openPalette() {
    if ($('.cmdk')) return;
    const wrap = document.createElement('div');
    wrap.className = 'cmdk';
    wrap.innerHTML = `
        <div class="cmdk-box" role="dialog" aria-modal="true" aria-label="${esc(t('search'))}">
            <div class="cmdk-input"><i class="fa-solid fa-magnifying-glass" style="color:var(--muted)"></i>
                <input type="search" id="cmdkInput" placeholder="${esc(t('search_placeholder'))}" autocomplete="off" aria-label="${esc(t('search'))}"><kbd>Esc</kbd></div>
            <div class="cmdk-results" id="cmdkResults" role="listbox"></div>
            <div class="cmdk-foot"><span><kbd>↑</kbd> <kbd>↓</kbd></span><span><kbd>Enter</kbd> ${esc(t('open'))}</span><span><kbd>Esc</kbd> ${esc(t('close'))}</span></div>
        </div>`;
    document.body.appendChild(wrap);
    const input = $('#cmdkInput', wrap);
    const box = $('#cmdkResults', wrap);
    let items = [];
    let active = 0;
    let seq = 0;

    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey, true); };
    const choose = (it) => { close(); if (it) navigate(it.route); };

    const draw = (groups) => {
        items = [];
        box.innerHTML = groups.filter(g => g.items.length).map(g => `<div class="cmdk-group">${esc(g.title)}</div>${g.items.map(it => {
            items.push(it);
            const i = items.length - 1;
            return `<div class="cmdk-item ${i === active ? 'active' : ''}" data-i="${i}" role="option"><i class="fa-solid ${it.icon}"></i><div style="flex:1;min-width:0"><div style="font-weight:650">${esc(it.title)}</div>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</div></div>`;
        }).join('')}`).join('') || `<div class="empty">${esc(t('no_results'))}</div>`;
        $$('.cmdk-item', box).forEach(el => {
            el.addEventListener('click', () => choose(items[Number(el.dataset.i)]));
            el.addEventListener('mousemove', () => { active = Number(el.dataset.i); highlight(); });
        });
    };
    const highlight = () => $$('.cmdk-item', box).forEach(el => el.classList.toggle('active', Number(el.dataset.i) === active));

    const pages = () => visibleViews().map(([id, v]) => ({ icon: v.icon, title: t('m_' + id), route: id, sub: `g ${v.key}` }));
    const base = (q = '') => {
        const f = (arr) => arr.filter(x => !q || x.title.toLowerCase().includes(q));
        return [
            { title: t('favorites'), items: f((state.prefs.favorites || []).map(r => ({ icon: RESULT_ICON[r.type] || 'fa-star', title: r.title, sub: t(RESULT_LABEL[r.type] || ''), route: RESULT_ROUTE[r.type]?.(r) || 'dashboard' }))) },
            { title: t('recent'), items: q ? [] : (state.prefs.recent || []).map(r => ({ icon: RESULT_ICON[r.type] || 'fa-clock-rotate-left', title: r.title, sub: t(RESULT_LABEL[r.type] || ''), route: RESULT_ROUTE[r.type]?.(r) || 'dashboard' })) },
            { title: t('quick_actions'), items: can.write() ? f(QUICK_ACTIONS.map(a => ({ icon: a.icon, title: t(a.label), route: a.route }))) : [] },
            { title: t('nav_pages'), items: f(pages()) },
        ];
    };

    const runSearch = debounce(async (q) => {
        const my = ++seq;
        try {
            const res = await api.search(q);
            if (my !== seq) return;
            const grouped = {};
            res.forEach(r => {
                if (!grouped[r.type]) grouped[r.type] = [];
                grouped[r.type].push({ icon: RESULT_ICON[r.type], title: r.title, sub: r.sub ? (t('st_' + r.sub) !== 'st_' + r.sub ? t('st_' + r.sub) : r.sub) : '', route: RESULT_ROUTE[r.type](r) });
            });
            active = 0;
            draw([...base(q.toLowerCase()).filter(g => g.title !== t('recent')), ...Object.entries(grouped).map(([type, list]) => ({ title: t(RESULT_LABEL[type]), items: list }))]);
        } catch (err) {
            if (my === seq) box.innerHTML = `<div class="error-box">${esc(errMessage(err))}</div>`;
        }
    }, 220);

    input.addEventListener('input', () => {
        const q = input.value.trim();
        active = 0;
        if (q.length < 2) { draw(base(q.toLowerCase())); return; }
        draw(base(q.toLowerCase()));
        runSearch(q);
    });
    const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(items.length - 1, active + 1); highlight(); $$('.cmdk-item', box)[active]?.scrollIntoView({ block: 'nearest' }); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); highlight(); $$('.cmdk-item', box)[active]?.scrollIntoView({ block: 'nearest' }); }
        else if (e.key === 'Enter' && document.activeElement === input) { e.preventDefault(); choose(items[active]); }
    };
    document.addEventListener('keydown', onKey, true);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
    draw(base());
    input.focus();
}

// ---------------------------------------------------------------------------
// Keyboard shortcuts
// ---------------------------------------------------------------------------
function showShortcuts() {
    const rows = [
        ['Ctrl K  /  /', t('sc_search')],
        ['n', t('sc_new')],
        ['g + ' + visibleViews().map(([, v]) => v.key).join(' '), t('sc_nav')],
        ['Shift D', t('sc_theme')],
        ['?', t('sc_help')],
    ];
    openModal({
        title: t('keyboard'), size: 'narrow',
        body: `<table class="table">${rows.map(([k, d]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(d)}</td></tr>`).join('')}</table>
            <div style="margin-top:12px;font-size:.8rem;color:var(--muted)">${visibleViews().map(([id, v]) => `<span style="display:inline-block;margin:2px 8px 2px 0"><kbd>g ${v.key}</kbd> ${esc(t('m_' + id))}</span>`).join('')}</div>`,
    });
}

function bindShortcuts() {
    let gPending = false;
    let gTimer;
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
        const tag = (e.target.tagName || '').toLowerCase();
        if (['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
        if ($('dialog[open]') || $('.cmdk')) return;
        if (gPending) {
            gPending = false;
            clearTimeout(gTimer);
            const found = visibleViews().find(([, v]) => v.key === e.key.toLowerCase());
            if (found) { e.preventDefault(); navigate(found[0]); }
            return;
        }
        if (e.key === '/') { e.preventDefault(); openPalette(); }
        else if (e.key === 'g') { gPending = true; gTimer = setTimeout(() => { gPending = false; }, 1200); }
        else if (e.key === 'n' && can.write()) { e.preventDefault(); openQuickMenu($('#quickBtn')); }
        else if (e.key === '?') { e.preventDefault(); showShortcuts(); }
        else if (e.shiftKey && e.key.toLowerCase() === 'd') { setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); }
    });
}

boot().catch((err) => {
    const el = $('#bootText');
    if (el) el.textContent = `${t('load_failed')}: ${err.message}`;
});

// Shared UI helpers: escaping, formatting, toasts, dialogs, forms, states, charts, exports.
import { escapeHTML, sanitizeURL } from '../api-client.js?v=41.0';
import { t, getLocale } from './i18n.js';

export const esc = (v) => escapeHTML(v == null ? '' : String(v));
export { sanitizeURL };
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function debounce(fn, ms = 250) {
    let h;
    return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); };
}

// ---------- Dates & numbers ----------
const pad = (n) => String(n).padStart(2, '0');
/** Local calendar day as YYYY-MM-DD. */
export function todayStr(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function addDays(str, n) {
    const [y, m, d] = str.split('-').map(Number);
    return todayStr(new Date(y, m - 1, d + n));
}
/** DATE columns arrive as 'YYYY-MM-DD' or ISO at UTC midnight → take the calendar part. */
export function dateOnly(v) {
    if (!v) return '';
    const s = String(v);
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}
/** DATETIME wall-clock value (stored without zone) → {date:'YYYY-MM-DD', time:'HH:MM'}. */
export function wallClock(v) {
    const s = String(v || '');
    const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);
    return m ? { date: m[1], time: `${m[2]}:${m[3]}` } : { date: dateOnly(s), time: '' };
}
export function fmtDay(v, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
    const s = dateOnly(v);
    if (!s) return t('none');
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(getLocale(), opts);
}
/** Real instants (created_at etc.) shown in the browser's local time. */
export function fmtStamp(v) {
    if (!v) return t('none');
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return t('none');
    return d.toLocaleString(getLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function relTime(v) {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return '';
    const diff = (d.getTime() - Date.now()) / 1000;
    const rtf = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' });
    const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
    for (const [u, s] of units) if (Math.abs(diff) >= s) return rtf.format(Math.round(diff / s), u);
    return rtf.format(Math.round(diff), 'second');
}
export function dueInfo(v) {
    const s = dateOnly(v);
    if (!s) return { label: t('no_date'), cls: '' };
    const today = todayStr();
    if (s < today) return { label: `${t('overdue')} · ${fmtDay(s, { day: 'numeric', month: 'short' })}`, cls: 'overdue' };
    if (s === today) return { label: t('today'), cls: 'overdue' };
    if (s === addDays(today, 1)) return { label: t('tomorrow'), cls: '' };
    return { label: fmtDay(s, { day: 'numeric', month: 'short' }), cls: '' };
}
export function fmtNum(n, digits = 0) {
    return Number(n || 0).toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: 2 });
}
export function fmtMoney(n, currency = 'USD') {
    try {
        return Number(n || 0).toLocaleString(getLocale(), { style: 'currency', currency, maximumFractionDigits: 2 });
    } catch {
        return `${fmtNum(n)} ${currency}`;
    }
}

// ---------- Badges ----------
const TONES = {
    published: 'success', approved: 'success', done: 'success', won: 'success', active: 'success', accepted: 'success',
    draft: 'warning', pending: 'warning', review: 'violet', quoted: 'violet', in_progress: 'info', contacted: 'info', sent: 'info', lead: 'brand',
    new: 'brand', todo: '', archived: '', closed: '', inactive: '', hidden: 'danger', rejected: 'danger', expired: 'danger',
    low: '', medium: 'info', high: 'warning', urgent: 'danger',
};
export function statusBadge(status) {
    return `<span class="badge ${TONES[status] ?? ''}">${esc(t('st_' + status) !== 'st_' + status ? t('st_' + status) : status)}</span>`;
}
export function priorityBadge(p) {
    const icon = { urgent: 'fa-fire', high: 'fa-arrow-up', medium: 'fa-minus', low: 'fa-arrow-down' }[p] || 'fa-minus';
    return `<span class="badge ${TONES[p] ?? ''}"><i class="fa-solid ${icon}"></i>${esc(t('pr_' + p))}</span>`;
}
export function initials(name = '') {
    return String(name).trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
}

// ---------- States ----------
export function skeleton(rows = 5) {
    return `<div aria-busy="true" aria-label="${esc(t('loading'))}">${Array.from({ length: rows }, () => '<div class="skeleton sk-row"></div>').join('')}</div>`;
}
export function empty({ icon = 'fa-inbox', title = t('no_results'), text = '', action = '' } = {}) {
    return `<div class="empty"><i class="fa-solid ${icon}"></i><h4>${esc(title)}</h4>${text ? `<div>${esc(text)}</div>` : ''}${action}</div>`;
}
export function errorBox(container, err, retry) {
    container.innerHTML = `<div class="error-box" role="alert"><span><i class="fa-solid fa-circle-exclamation"></i> ${esc(t('load_failed'))}: ${esc(err?.message || '')}</span>
        ${retry ? `<button class="btn btn-sm" data-retry>${esc(t('retry'))}</button>` : ''}</div>`;
    container.querySelector('[data-retry]')?.addEventListener('click', retry);
}
export function spinnerHTML() { return '<span class="spinner" aria-hidden="true"></span>'; }

/** Runs an async action while showing a spinner on the button; shows a toast on error. */
export async function withBusy(btn, fn, { success } = {}) {
    const original = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = spinnerHTML() + (btn.dataset.busyText ? ' ' + esc(btn.dataset.busyText) : ''); }
    try {
        const out = await fn();
        if (success) toast(success, 'success');
        return out;
    } catch (err) {
        toast(errMessage(err), 'error');
        throw err;
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = original; }
    }
}
export function errMessage(err) {
    if (err?.status === 403) return t('permission_denied');
    return err?.message || t('error');
}

// ---------- Toasts ----------
export function toast(message, type = 'info') {
    let box = $('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const icon = { success: 'fa-circle-check', error: 'fa-circle-exclamation', info: 'fa-circle-info' }[type] || 'fa-circle-info';
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML = `<i class="fa-solid ${icon}"></i><span>${esc(message)}</span>`;
    box.appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, type === 'error' ? 6000 : 3200);
}

// ---------- Dialogs ----------
/**
 * Opens a modal dialog. `body` is trusted HTML built with esc(). If `onSubmit` is given the body
 * is wrapped in a <form>; returning false keeps the dialog open.
 */
export function openModal({ title, body, size = '', onSubmit, submitText = t('save'), danger = false, drawer = false, footer = true, onClose } = {}) {
    const dlg = document.createElement('dialog');
    dlg.className = `modal${drawer ? ' drawer' : ''}`;
    const tag = onSubmit ? 'form' : 'div';
    dlg.innerHTML = `
        <${tag} class="modal-box ${size}" ${onSubmit ? 'novalidate' : ''}>
            <div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="${esc(t('close'))}"><i class="fa-solid fa-xmark"></i></button></div>
            <div class="modal-body">${body}</div>
            ${footer && onSubmit ? `<div class="modal-foot"><button type="button" class="btn" data-close>${esc(t('cancel'))}</button>
                <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-submit>${esc(submitText)}</button></div>` : ''}
        </${tag}>`;
    document.body.appendChild(dlg);
    const close = () => { if (dlg.open) dlg.close(); };
    dlg.addEventListener('close', () => { dlg.remove(); onClose?.(); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    $$('[data-close]', dlg).forEach(b => b.addEventListener('click', close));
    if (onSubmit) {
        const form = dlg.querySelector('form');
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!validateForm(form)) return;
            const btn = form.querySelector('[data-submit]');
            try {
                const keep = await withBusy(btn, () => onSubmit(formValues(form), form));
                if (keep !== false) close();
            } catch { /* toast already shown */ }
        });
    }
    dlg.showModal();
    setTimeout(() => dlg.querySelector('[autofocus], input:not([type=hidden]):not([type=checkbox]), textarea, select')?.focus(), 30);
    return { el: dlg, close };
}

export function confirmDialog({ title = t('are_you_sure'), message = t('cannot_undo'), confirmText = t('yes_delete'), danger = true } = {}) {
    return new Promise((resolve) => {
        let result = false;
        const { el } = openModal({
            title, size: 'narrow', submitText: confirmText, danger,
            body: `<p style="margin:0;color:var(--text-2)">${esc(message)}</p>`,
            onSubmit: () => { result = true; },
            onClose: () => resolve(result),
        });
        el.querySelector('[data-submit]')?.focus();
    });
}

// ---------- Forms ----------
export function field({ name, label, type = 'text', value = '', required = false, options, placeholder = '', hint = '', full = false, attrs = '', rows = 4 }) {
    const id = `f_${name}_${Math.random().toString(36).slice(2, 7)}`;
    const req = required ? 'required' : '';
    let control;
    if (type === 'select') {
        control = `<select id="${id}" name="${esc(name)}" class="select" ${req} ${attrs}>${options.map(o => {
            const [v, l] = Array.isArray(o) ? o : [o, o];
            return `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`;
        }).join('')}</select>`;
    } else if (type === 'textarea') {
        control = `<textarea id="${id}" name="${esc(name)}" class="textarea" rows="${rows}" placeholder="${esc(placeholder)}" ${req} ${attrs}>${esc(value)}</textarea>`;
    } else if (type === 'checkbox') {
        return `<div class="field ${full ? 'full' : ''}"><label class="check"><input type="checkbox" name="${esc(name)}" ${value ? 'checked' : ''} ${attrs}> ${esc(label)}</label>${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</div>`;
    } else {
        control = `<input id="${id}" name="${esc(name)}" type="${type}" class="input" value="${esc(value)}" placeholder="${esc(placeholder)}" ${req} ${attrs}>`;
    }
    return `<div class="field ${full ? 'full' : ''}"><label for="${id}">${esc(label)}${required ? ' <span style="color:var(--danger)">*</span>' : ''}</label>${control}${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</div>`;
}

export function formValues(form) {
    const out = {};
    for (const el of form.elements) {
        if (!el.name) continue;
        if (el.type === 'checkbox') out[el.name] = el.checked;
        else if (el.type === 'number') out[el.name] = el.value === '' ? null : Number(el.value);
        else out[el.name] = el.value.trim();
    }
    return out;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validateForm(form) {
    let ok = true;
    $$('.field .err', form).forEach(e => e.remove());
    for (const el of form.elements) {
        if (!el.name || el.type === 'checkbox' || el.type === 'hidden') continue;
        el.classList.remove('invalid');
        let msg = '';
        const v = el.value.trim();
        if (el.required && !v) msg = t('required');
        else if (v && el.type === 'email' && !EMAIL_RE.test(v)) msg = t('invalid_email');
        else if (v && el.type === 'url') { try { const u = new URL(v); if (!/^https?:$/.test(u.protocol)) msg = t('invalid_url'); } catch { msg = t('invalid_url'); } }
        else if (v && el.type === 'number' && ((el.min !== '' && Number(v) < Number(el.min)) || (el.max !== '' && Number(v) > Number(el.max)))) msg = `${el.min} – ${el.max}`;
        if (msg) {
            ok = false;
            el.classList.add('invalid');
            const err = document.createElement('span');
            err.className = 'err';
            err.textContent = msg;
            el.closest('.field')?.appendChild(err);
        }
    }
    if (!ok) form.querySelector('.invalid')?.focus();
    return ok;
}

// ---------- Popover ----------
let openPop = null;
export function closePopover() { openPop?.remove(); openPop = null; }
export function popover(anchor, html, { width } = {}) {
    closePopover();
    const pop = document.createElement('div');
    pop.className = 'popover';
    pop.setAttribute('role', 'dialog');
    pop.innerHTML = html;
    if (width) pop.style.width = width;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    const rtl = document.documentElement.dir === 'rtl';
    const w = pop.offsetWidth;
    let left = rtl ? r.left : r.right - w;
    left = Math.max(10, Math.min(left, window.innerWidth - w - 10));
    pop.style.left = `${left}px`;
    pop.style.top = `${Math.min(r.bottom + 8, window.innerHeight - 80)}px`;
    openPop = pop;
    setTimeout(() => {
        const off = (e) => { if (!pop.contains(e.target) && !anchor.contains(e.target)) { closePopover(); document.removeEventListener('mousedown', off); } };
        document.addEventListener('mousedown', off);
    });
    return pop;
}

// ---------- Exports ----------
/** CSV with UTF-8 BOM so Excel opens Arabic/Turkish text correctly. */
export function exportCSV(filename, headers, rows) {
    const cell = (v) => {
        let s = v == null ? '' : String(v);
        if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
        return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [headers, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${filename}-${todayStr()}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
/** PDF export uses the browser's print-to-PDF with the print stylesheet (no third-party script). */
export function exportPDF(title) {
    const head = $('#printHeader');
    if (head) head.innerHTML = `<h2 style="margin:0">${esc(title)}</h2><div style="color:#555;font-size:12px">DevNaji · ${esc(t('rep_generated'))}: ${esc(fmtStamp(new Date()))}</div><hr>`;
    window.print();
}

// ---------- Charts (inline SVG, CSP-safe) ----------
export function barChart({ labels, series, height = 220 }) {
    const W = 640, H = height, padL = 46, padB = 28, padT = 10;
    const max = Math.max(1, ...series.flatMap(s => s.values));
    const nice = niceMax(max);
    const groupW = (W - padL - 10) / Math.max(labels.length, 1);
    const barW = Math.max(4, Math.min(26, (groupW - 10) / series.length));
    const y = (v) => H - padB - ((H - padB - padT) * v) / nice;
    let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" direction="ltr">`;
    for (let i = 0; i <= 4; i++) {
        const v = (nice / 4) * i;
        svg += `<line class="grid-line" x1="${padL}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}"/><text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${esc(shortNum(v))}</text>`;
    }
    labels.forEach((lab, i) => {
        const gx = padL + i * groupW + (groupW - barW * series.length) / 2;
        series.forEach((s, si) => {
            const v = s.values[i] || 0;
            const h = Math.max(v > 0 ? 2 : 0, H - padB - y(v));
            svg += `<rect x="${gx + si * barW}" y="${H - padB - h}" width="${barW - 3}" height="${h}" rx="3" fill="${s.color}"><title>${esc(s.name)} · ${esc(lab)}: ${esc(fmtNum(v))}</title></rect>`;
        });
        svg += `<text x="${padL + i * groupW + groupW / 2}" y="${H - 8}" text-anchor="middle">${esc(lab)}</text>`;
    });
    svg += '</svg>';
    const legend = `<div class="legend">${series.map(s => `<span style="--c:${s.color}">${esc(s.name)}</span>`).join('')}</div>`;
    return svg + legend;
}
export function donut(segments, centerLabel = '') {
    const total = segments.reduce((s, x) => s + x.value, 0);
    const R = 52, C = 2 * Math.PI * R;
    let off = 0;
    let arcs = '';
    if (total === 0) arcs = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="var(--surface-3)" stroke-width="16"/>`;
    for (const s of segments) {
        if (!s.value) continue;
        const len = (s.value / total) * C;
        arcs += `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${s.color}" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${esc(s.label)}: ${s.value}</title></circle>`;
        off += len;
    }
    const svg = `<svg class="chart" viewBox="0 0 140 140" role="img">${arcs}<text x="70" y="68" text-anchor="middle" style="font-size:22px;font-weight:800;fill:var(--text)">${esc(fmtNum(total))}</text><text x="70" y="86" text-anchor="middle">${esc(centerLabel)}</text></svg>`;
    const legend = `<div class="stack" style="gap:6px;flex:1;min-width:140px">${segments.map(s => `<div style="display:flex;justify-content:space-between;gap:10px;font-size:.84rem"><span class="legend" style="margin:0"><span style="--c:${s.color}">${esc(s.label)}</span></span><b class="num">${esc(fmtNum(s.value))}</b></div>`).join('')}</div>`;
    return `<div class="donut-wrap">${svg}${legend}</div>`;
}
function niceMax(v) {
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
    return 10 * p;
}
function shortNum(v) {
    if (v >= 1e6) return `${+(v / 1e6).toFixed(1)}M`;
    if (v >= 1e3) return `${+(v / 1e3).toFixed(1)}k`;
    return String(Math.round(v * 100) / 100);
}
export const COLORS = { brand: '#06c4ce', success: '#22c55e', warning: '#f59e0b', danger: '#ef4444', info: '#3b82f6', violet: '#8b5cf6', muted: '#94a3b8' };

/** Wires checkbox selection for bulk actions in a list. Returns helpers. */
export function selection(onChange) {
    const set = new Set();
    return {
        set,
        toggle(id, on) { on ? set.add(String(id)) : set.delete(String(id)); onChange(set); },
        clear() { set.clear(); onChange(set); },
        has: (id) => set.has(String(id)),
        ids: () => [...set].map(Number),
    };
}

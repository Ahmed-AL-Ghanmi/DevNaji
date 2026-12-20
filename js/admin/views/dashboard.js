// Dashboard: KPIs, finance per currency, monthly chart, deadlines, activity — all from /admin/dashboard.
import { api } from '../api.js';
import { t, getLocale } from '../i18n.js';
import { state, can, setPref, QUICK_ACTIONS } from '../state.js';
import { esc, skeleton, errorBox, fmtNum, fmtMoney, fmtDay, relTime, barChart, donut, COLORS, dueInfo, openModal, $$ } from '../ui.js';

const WIDGETS = ['kpis', 'finance', 'monthly', 'deadlines', 'pipeline', 'tasks', 'activity', 'projects'];
const WIDGET_LABEL = { kpis: 'k_projects', finance: 'w_finance', monthly: 'w_monthly', deadlines: 'w_deadlines', pipeline: 'w_pipeline', tasks: 'w_tasks', activity: 'w_activity', projects: 'w_projects' };

const KIND = {
    task: { icon: 'fa-list-check', route: (d) => `tasks/${d.id}`, label: 'kind_task' },
    follow_up: { icon: 'fa-phone', route: (d) => `inquiries/${d.id}`, label: 'kind_follow_up' },
    event: { icon: 'fa-calendar-day', route: () => 'calendar', label: 'kind_event' },
    quotation: { icon: 'fa-file-invoice', route: () => 'ledger/quotes', label: 'kind_quotation' },
};
const ENTITY_ROUTE = { project: 'projects', client: 'clients', inquiry: 'inquiries', task: 'tasks', review: 'reviews', note: 'notes', event: 'calendar', finance: 'ledger', project_finance: 'ledger' };

export default {
    async render(root, { navigate }) {
        root.innerHTML = skeleton(8);
        let d;
        try {
            d = await api.dashboard();
        } catch (err) {
            errorBox(root, err, () => this.render(root, { navigate }));
            return;
        }
        const visible = (state.prefs.widgets && state.prefs.widgets.length ? state.prefs.widgets : WIDGETS).filter(w => WIDGETS.includes(w));
        const sum = (o) => Object.entries(o || {}).filter(([k]) => !['overdue', 'new_last_7_days'].includes(k)).reduce((s, [, v]) => s + v, 0);
        const P = d.projects, I = d.inquiries, C = d.clients, T = d.tasks, R = d.reviews;
        const openTasks = (T.todo || 0) + (T.in_progress || 0) + (T.review || 0);

        const kpi = (icon, tone, label, value, sub, route) => `
            <div class="card kpi ${tone} ${route ? 'clickable' : ''}" ${route ? `data-route="${route}" role="link" tabindex="0"` : ''}>
                <div class="kpi-icon"><i class="fa-solid ${icon}"></i></div>
                <div style="min-width:0"><div class="kpi-label">${esc(label)}</div><div class="kpi-value num">${esc(value)}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ''}</div>
            </div>`;

        const W = {};
        W.kpis = `<div class="grid grid-kpi" style="margin-bottom:16px">
            ${kpi('fa-briefcase', '', t('k_projects'), fmtNum(sum(P)), `${esc(t('k_published'))}: <b>${fmtNum(P.published || 0)}</b> · ${esc(t('k_drafts'))}: <b>${fmtNum(P.draft || 0)}</b> · ${esc(t('k_archived'))}: <b>${fmtNum(P.archived || 0)}</b>`, 'projects')}
            ${kpi('fa-inbox', 'tone-info', t('k_new_requests'), fmtNum(I.new || 0), esc(t('k_new_week', { n: fmtNum(I.new_last_7_days || 0) })), 'inquiries')}
            ${kpi('fa-users', 'tone-success', t('k_active_clients'), fmtNum(C.active || 0), esc(t('k_leads', { n: fmtNum(C.lead || 0) })), 'clients')}
            ${kpi('fa-list-check', T.overdue ? 'tone-danger' : 'tone-warning', t('k_pending_tasks'), fmtNum(openTasks), T.overdue ? `<span class="overdue">${esc(t('k_overdue', { n: fmtNum(T.overdue) }))}</span>` : '', 'tasks')}
            ${kpi('fa-circle-check', 'tone-success', t('k_done_tasks'), fmtNum(T.done || 0), '', 'tasks')}
            ${kpi('fa-star', 'tone-violet', t('k_pending_reviews'), fmtNum(R.pending || 0), '', 'reviews')}
        </div>`;

        W.finance = card('fa-sack-dollar', t('w_finance'), d.finance.length ? `
            <div class="table-wrap"><table class="table responsive">
                <thead><tr><th>${esc(t('currency'))}</th><th>${esc(t('k_revenue'))}</th><th>${esc(t('k_expenses'))}</th><th>${esc(t('k_profit'))}</th><th>${esc(t('k_outstanding'))}</th></tr></thead>
                <tbody>${d.finance.map(f => `<tr>
                    <td data-label="${esc(t('currency'))}"><span class="badge brand">${esc(f.currency)}</span> <span class="t-sub">${fmtNum(f.records)}</span></td>
                    <td data-label="${esc(t('k_revenue'))}" class="num" style="color:var(--success);font-weight:700">${esc(fmtMoney(f.collected, f.currency))}</td>
                    <td data-label="${esc(t('k_expenses'))}" class="num" style="color:var(--danger)">${esc(fmtMoney(f.expenses, f.currency))}</td>
                    <td data-label="${esc(t('k_profit'))}" class="num" style="font-weight:800;color:${f.net_profit < 0 ? 'var(--danger)' : 'var(--text)'}">${esc(fmtMoney(f.net_profit, f.currency))}</td>
                    <td data-label="${esc(t('k_outstanding'))}" class="num" style="color:var(--warning)">${esc(fmtMoney(f.outstanding, f.currency))}</td></tr>`).join('')}</tbody>
            </table></div><div class="t-sub" style="padding:8px 14px">${esc(t('l_per_currency'))}</div>` : `<div class="card-body">${emptyLine(t('no_finance'), 'fa-sack-dollar')}</div>`, 'flush', `<a class="btn btn-sm btn-ghost" href="#/ledger">${esc(t('m_ledger'))}</a>`);

        W.monthly = card('fa-chart-column', t('w_monthly'), monthlyChart(d.monthly), '', `<span class="t-sub">${esc(t('monthly_hint'))}</span>`);

        W.deadlines = card('fa-hourglass-half', t('w_deadlines'), d.deadlines.length ? `<ul class="list">${d.deadlines.map(x => {
            const k = KIND[x.kind] || KIND.task;
            const due = x.kind === 'event' ? { label: fmtDay(x.date), cls: '' } : dueInfo(x.date);
            return `<li class="list-item clickable" data-route="${esc(k.route(x))}" tabindex="0" role="link">
                <span class="li-icon"><i class="fa-solid ${k.icon}"></i></span>
                <div class="li-main"><div class="li-title">${esc(x.title)}</div><div class="li-sub">${esc(t(k.label))}${x.context ? ` · ${esc(x.context)}` : ''}</div></div>
                <span class="t-sub ${due.cls}" style="white-space:nowrap">${esc(due.label)}</span></li>`;
        }).join('')}</ul>` : emptyLine(t('no_deadlines'), 'fa-mug-hot'));

        W.pipeline = card('fa-filter', t('w_pipeline'), donut([
            { label: t('st_new'), value: I.new || 0, color: COLORS.brand },
            { label: t('st_contacted'), value: I.contacted || 0, color: COLORS.info },
            { label: t('st_quoted'), value: I.quoted || 0, color: COLORS.violet },
            { label: t('st_won'), value: I.won || 0, color: COLORS.success },
            { label: t('st_closed'), value: I.closed || 0, color: COLORS.muted },
        ], t('m_inquiries')));

        W.tasks = card('fa-list-check', t('w_tasks'), donut([
            { label: t('st_todo'), value: T.todo || 0, color: COLORS.muted },
            { label: t('st_in_progress'), value: T.in_progress || 0, color: COLORS.info },
            { label: t('st_review'), value: T.review || 0, color: COLORS.violet },
            { label: t('st_done'), value: T.done || 0, color: COLORS.success },
        ], t('m_tasks')));

        W.projects = card('fa-briefcase', t('w_projects'), donut([
            { label: t('st_published'), value: P.published || 0, color: COLORS.success },
            { label: t('st_draft'), value: P.draft || 0, color: COLORS.warning },
            { label: t('st_archived'), value: P.archived || 0, color: COLORS.muted },
        ], t('m_projects')));

        W.activity = card('fa-clock-rotate-left', t('w_activity'), d.activity.length ? `<ul class="list">${d.activity.map(a => {
            const route = ENTITY_ROUTE[a.entity_type];
            return `<li class="list-item ${route ? 'clickable' : ''}" ${route ? `data-route="${route}" role="link" tabindex="0"` : ''}>
                <span class="li-icon"><i class="fa-solid ${actionIcon(a.action)}"></i></span>
                <div class="li-main"><div class="li-title">${esc(humanAction(a.action))}${a.entity_id ? ` <span class="t-sub">#${esc(a.entity_id)}</span>` : ''}</div>
                <div class="li-sub">${esc(a.user_name || '—')} · ${esc(relTime(a.created_at))}</div></div></li>`;
        }).join('')}</ul>` : emptyLine(t('no_activity'), 'fa-clock-rotate-left'), '', can.admin() ? `<a class="btn btn-sm btn-ghost" href="#/audit">${esc(t('m_audit'))}</a>` : '');

        const firstName = String(state.user.name || '').split(' ')[0];
        const qa = can.write() ? QUICK_ACTIONS.slice(0, 4).map(a => `<a class="btn ${a.id === 'task' ? 'btn-primary' : ''}" href="#/${a.route}"><i class="fa-solid ${a.icon}"></i>${esc(t(a.label))}</a>`).join('') : '';

        const leftCol = visible.filter(w => ['finance', 'monthly', 'activity'].includes(w));
        const rightCol = visible.filter(w => ['deadlines', 'pipeline', 'tasks', 'projects'].includes(w));
        root.innerHTML = `
            <section class="hero" aria-label="${esc(t('m_dashboard'))}">
                <div><h1>${esc(t('welcome', { name: firstName }))}</h1><p>${esc(t('welcome_sub'))}</p>
                    <p style="margin-top:6px;font-size:.8rem"><i class="fa-solid fa-circle" style="color:#4ade80;font-size:.55rem;vertical-align:2px"></i> ${esc(t('api_ok'))} · ${esc(new Date().toLocaleDateString(getLocale(), { weekday: 'long', day: 'numeric', month: 'long' }))}</p></div>
                <div class="actions">${qa}<button class="btn" id="customizeBtn" type="button"><i class="fa-solid fa-sliders"></i>${esc(t('customize'))}</button></div>
            </section>
            ${visible.includes('kpis') ? W.kpis : ''}
            <div class="grid grid-main">
                <div class="stack">${leftCol.map(w => W[w]).join('')}</div>
                <div class="stack">${rightCol.map(w => W[w]).join('')}</div>
            </div>`;

        $$('[data-route]', root).forEach(el => {
            const go = () => navigate(el.dataset.route);
            el.addEventListener('click', go);
            el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
        });
        root.querySelector('#customizeBtn').addEventListener('click', () => customize(visible, () => this.render(root, { navigate })));
    },
};

function card(icon, title, body, bodyClass = '', extra = '') {
    return `<section class="card"><div class="card-head"><h3><i class="fa-solid ${icon}"></i>${esc(title)}</h3>${extra}</div><div class="card-body ${bodyClass}">${body}</div></section>`;
}
function emptyLine(text, icon) {
    return `<div class="empty" style="padding:26px 10px"><i class="fa-solid ${icon}"></i><div>${esc(text)}</div></div>`;
}

function monthlyChart(monthly) {
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
        const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
    }
    const labels = months.map(m => new Date(`${m}-01T12:00:00`).toLocaleDateString(getLocale(), { month: 'short' }));
    const currencies = [...new Set(monthly.finance.map(r => r.currency))];
    if (!currencies.length) {
        // Still show the real inquiry trend so the widget is useful before ledger transactions exist
        const inq = months.map(m => monthly.inquiries.find(r => r.month === m)?.count || 0);
        return barChart({ labels, series: [{ name: t('m_inquiries'), color: COLORS.brand, values: inq }] }) +
            `<div class="t-sub" style="margin-top:6px">${esc(t('no_finance'))}</div>`;
    }
    // One chart per currency — amounts in different currencies are never mixed
    return currencies.map(cur => {
        const val = (type) => months.map(m => monthly.finance.find(r => r.month === m && r.currency === cur && r.type === type)?.total || 0);
        return `<div style="margin-bottom:10px"><span class="badge brand">${esc(cur)}</span>${barChart({
            labels,
            series: [{ name: t('income'), color: COLORS.success, values: val('payment') }, { name: t('expenses'), color: COLORS.danger, values: val('expense') }],
        })}</div>`;
    }).join('');
}

function actionIcon(action) {
    if (/DELETE|REMOVE/.test(action)) return 'fa-trash';
    if (/CREATE|ADD|APPLY/.test(action)) return 'fa-plus';
    if (/UPDATE|REORDER|BULK/.test(action)) return 'fa-pen';
    if (/UPLOAD/.test(action)) return 'fa-upload';
    return 'fa-bolt';
}
export function humanAction(action) {
    return String(action || '').toLowerCase().replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
}

function customize(visible, rerender) {
    const order = [...visible, ...WIDGETS.filter(w => !visible.includes(w))];
    const { el, close } = openModal({
        title: t('customize'), size: 'narrow',
        body: `<p class="t-sub" style="margin-top:0">${esc(t('widgets'))}</p><div class="stack" style="gap:8px" id="wList">${order.map(w => `
            <label class="check" style="justify-content:space-between;padding:8px 10px;border:1px solid var(--border);border-radius:10px" draggable="true" data-w="${w}">
                <span><input type="checkbox" ${visible.includes(w) ? 'checked' : ''}> ${esc(t(WIDGET_LABEL[w]))}</span><i class="fa-solid fa-grip-vertical" style="color:var(--muted);cursor:grab"></i></label>`).join('')}</div>`,
        onSubmit: () => {
            const chosen = $$('#wList [data-w]', el).filter(l => l.querySelector('input').checked).map(l => l.dataset.w);
            setPref('widgets', chosen.length ? chosen : WIDGETS);
            setTimeout(rerender, 0);
        },
    });
    // drag to reorder
    let dragEl = null;
    $$('#wList [data-w]', el).forEach(item => {
        item.addEventListener('dragstart', () => { dragEl = item; item.style.opacity = '.4'; });
        item.addEventListener('dragend', () => { item.style.opacity = ''; dragEl = null; });
        item.addEventListener('dragover', (e) => {
            e.preventDefault();
            if (!dragEl || dragEl === item) return;
            const r = item.getBoundingClientRect();
            item.parentNode.insertBefore(dragEl, e.clientY < r.top + r.height / 2 ? item : item.nextSibling);
        });
    });
    return close;
}

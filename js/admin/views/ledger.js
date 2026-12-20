// Profit ledger: per-currency summaries, records, dated payments/expenses, transaction history,
// plus quotations (price offers). Amounts are never summed across currencies.
import { api } from '../api.js';
import { t } from '../i18n.js';
import { can, trackRecent } from '../state.js';
import {
    esc, $, $$, skeleton, errorBox, empty, toast, openModal, confirmDialog, field, withBusy, errMessage,
    fmtMoney, fmtDay, dateOnly, todayStr, statusBadge, exportCSV, exportPDF, debounce, validateForm, formValues,
} from '../ui.js';

const CURRENCIES = ['USD', 'SAR', 'TRY', 'EUR'];
const Q_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'expired'];

export default {
    async render(root, { param, refreshLive }) {
        const ui = { tab: param === 'quotes' ? 'quotes' : 'records', filter: 'all', currency: '', q: '' };
        let records = [];
        let projects = [];
        let clients = [];
        let quotes = [];

        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_ledger'))}</h1><p>${esc(t('l_sub'))}</p></div>
                <div class="actions">
                    <div class="seg"><button data-tab="records">${esc(t('l_records'))}</button><button data-tab="quotes">${esc(t('q_tab'))}</button></div>
                    <button class="btn" id="csv"><i class="fa-solid fa-file-excel"></i>${esc(t('export_csv'))}</button>
                    <button class="btn" id="pdf"><i class="fa-solid fa-file-pdf"></i>${esc(t('export_pdf'))}</button>
                    ${can.write() ? `<button class="btn btn-primary" id="add"><i class="fa-solid fa-plus"></i><span id="addLabel"></span></button>` : ''}
                </div></div>
            <div id="tabBody">${skeleton(6)}</div>`;
        const tabBody = $('#tabBody', root);

        async function load() {
            try {
                const [led, p, c, q] = await Promise.all([api.ledger(), api.projects(), api.clients(), api.quotations()]);
                records = led.data; projects = p; clients = c; quotes = q;
                draw();
            } catch (err) {
                errorBox(tabBody, err, load);
            }
        }

        function draw() {
            $$('[data-tab]', root).forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
            const lbl = $('#addLabel', root);
            if (lbl) lbl.textContent = ui.tab === 'records' ? t('l_add') : t('q_add');
            if (ui.tab === 'records') drawRecords(); else drawQuotes();
        }

        // ---------------- records ----------------
        function filteredRecords() {
            const q = ui.q.toLowerCase();
            return records.filter(r => {
                if (ui.currency && r.currency !== ui.currency) return false;
                if (q && !`${r.project_name} ${r.client_name || ''} ${r.notes || ''}`.toLowerCase().includes(q)) return false;
                if (ui.filter === 'due') return r.remaining_amount > 0;
                if (ui.filter === 'paid') return r.remaining_amount <= 0;
                if (ui.filter === 'loss') return r.net_profit < 0;
                return true;
            });
        }

        function drawRecords() {
            const sums = {};
            records.forEach(r => {
                if (!sums[r.currency]) sums[r.currency] = { agreed: 0, collected: 0, expenses: 0, n: 0 };
                const s = sums[r.currency];
                s.agreed += r.agreed_price; s.collected += r.collected_amount; s.expenses += r.expenses_amount; s.n++;
            });
            const list = filteredRecords();
            tabBody.innerHTML = `
                ${Object.keys(sums).length ? `<div class="grid grid-kpi" style="margin-bottom:16px">${Object.entries(sums).map(([cur, s]) => `
                    <div class="card kpi ${s.collected - s.expenses < 0 ? 'tone-danger' : 'tone-success'}"><div class="kpi-icon"><i class="fa-solid fa-coins"></i></div><div style="min-width:0">
                        <div class="kpi-label">${esc(t('l_profit'))} · ${esc(cur)}</div><div class="kpi-value num">${esc(fmtMoney(s.collected - s.expenses, cur))}</div>
                        <div class="kpi-sub">${esc(t('l_collected'))} ${esc(fmtMoney(s.collected, cur))} · ${esc(t('l_expenses'))} ${esc(fmtMoney(s.expenses, cur))}<br>${esc(t('l_remaining'))} <b>${esc(fmtMoney(s.agreed - s.collected, cur))}</b></div></div></div>`).join('')}</div>
                    <p class="t-sub" style="margin:-6px 0 14px">${esc(t('l_per_currency'))}</p>` : ''}
                <div class="toolbar">
                    <div class="seg">${[['all', t('all')], ['due', t('l_due_filter')], ['paid', t('l_paid_filter')], ['loss', t('l_loss_filter')]].map(([v, l]) => `<button data-f="${v}" class="${ui.filter === v ? 'active' : ''}">${esc(l)}</button>`).join('')}</div>
                    <select class="select" id="cur" style="width:auto" aria-label="${esc(t('currency'))}"><option value="">${esc(t('currency'))}: ${esc(t('all'))}</option>${CURRENCIES.map(c => `<option ${ui.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
                    <div class="grow input-icon"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="q" type="search" value="${esc(ui.q)}" placeholder="${esc(t('search_in'))}" aria-label="${esc(t('search'))}"></div>
                </div>
                <section class="card">${list.length ? `<div class="table-wrap"><table class="table responsive">
                    <thead><tr><th>${esc(t('l_project'))}</th><th>${esc(t('l_agreed'))}</th><th>${esc(t('l_collected'))}</th><th>${esc(t('l_remaining'))}</th><th>${esc(t('l_expenses'))}</th><th>${esc(t('l_profit'))}</th></tr></thead>
                    <tbody>${list.map(r => {
                        const pct = r.agreed_price > 0 ? Math.min(100, Math.round((r.collected_amount / r.agreed_price) * 100)) : 0;
                        return `<tr class="clickable" data-id="${r.id}">
                            <td class="t-main"><div class="t-title">${esc(r.project_name)}</div><div class="t-sub">${esc(r.client_name || '—')} · <span class="badge" style="height:18px">${esc(r.currency)}</span></div>
                                <div class="progress" style="margin-top:6px;max-width:220px" title="${pct}%"><span style="width:${pct}%;background:var(--success)"></span></div></td>
                            <td data-label="${esc(t('l_agreed'))}" class="num">${esc(fmtMoney(r.agreed_price, r.currency))}</td>
                            <td data-label="${esc(t('l_collected'))}" class="num" style="color:var(--success)">${esc(fmtMoney(r.collected_amount, r.currency))}</td>
                            <td data-label="${esc(t('l_remaining'))}" class="num" style="color:${r.remaining_amount > 0 ? 'var(--warning)' : 'var(--muted)'}">${esc(fmtMoney(r.remaining_amount, r.currency))}</td>
                            <td data-label="${esc(t('l_expenses'))}" class="num" style="color:var(--danger)">${esc(fmtMoney(r.expenses_amount, r.currency))}</td>
                            <td data-label="${esc(t('l_profit'))}" class="num" style="font-weight:800;color:${r.net_profit < 0 ? 'var(--danger)' : 'var(--text)'}">${esc(fmtMoney(r.net_profit, r.currency))}</td></tr>`;
                    }).join('')}</tbody></table></div>` : empty({ icon: 'fa-sack-dollar', title: t('l_empty') })}</section>`;
            $$('[data-f]', tabBody).forEach(b => b.addEventListener('click', () => { ui.filter = b.dataset.f; drawRecords(); }));
            $('#cur', tabBody).addEventListener('change', (e) => { ui.currency = e.target.value; drawRecords(); });
            $('#q', tabBody).addEventListener('input', debounce((e) => { ui.q = e.target.value.trim(); drawRecords(); const q = $('#q', tabBody); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 250));
            $$('tbody tr', tabBody).forEach(tr => tr.addEventListener('click', () => openRecord(records.find(r => String(r.id) === tr.dataset.id))));
        }

        function recordForm(r) {
            const isNew = !r;
            const v = r || { currency: 'USD' };
            const { el } = openModal({
                title: isNew ? t('l_add') : t('l_edit'),
                body: `<div class="form-grid">
                    ${field({ name: 'project_id', label: t('l_link_project'), type: 'select', value: v.project_id || '', full: true, options: [['', t('l_custom')], ...projects.map(p => [p.id, p.title])] })}
                    ${field({ name: 'project_name', label: t('l_project'), value: v.project_name || '', required: true, full: true, attrs: 'maxlength="200"' })}
                    <div class="field"><label>${esc(t('l_client'))}</label><input class="input" name="client_name" list="clientNames" value="${esc(v.client_name || '')}" maxlength="150">
                        <datalist id="clientNames">${clients.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist></div>
                    ${field({ name: 'currency', label: t('currency'), type: 'select', value: v.currency, options: CURRENCIES })}
                    ${field({ name: 'agreed_price', label: t('l_agreed'), type: 'number', value: v.agreed_price ?? 0, attrs: 'min="0" step="0.01"' })}
                    ${field({ name: 'collected_amount', label: isNew ? `${t('l_collected')} (${t('l_opening')})` : t('l_collected'), type: 'number', value: v.collected_amount ?? 0, attrs: 'min="0" step="0.01"', hint: isNew ? '' : t('l_direct_hint') })}
                    ${field({ name: 'expenses_amount', label: isNew ? `${t('l_expenses')} (${t('l_opening')})` : t('l_expenses'), type: 'number', value: v.expenses_amount ?? 0, attrs: 'min="0" step="0.01"' })}
                    ${field({ name: 'notes', label: t('notes'), type: 'textarea', value: v.notes || '', full: true })}
                </div>`,
                onSubmit: async (val) => {
                    const payload = { ...val, project_id: val.project_id || null };
                    const saved = isNew ? await api.createLedger(payload) : await api.updateLedger(r.id, payload);
                    toast(t('saved'), 'success');
                    await load();
                    refreshLive();
                    const fresh = records.find(x => x.id === (saved?.id || r?.id));
                    if (fresh) openRecord(fresh);
                },
            });
            const sel = el.querySelector('[name=project_id]');
            const name = el.querySelector('[name=project_name]');
            sel.addEventListener('change', () => { const p = projects.find(x => String(x.id) === sel.value); if (p) name.value = p.title; });
        }

        async function openRecord(r) {
            if (!r) return;
            trackRecent({ type: 'ledger', id: r.id, title: r.project_name });
            let txs = [];
            try { txs = await api.transactions(r.id); } catch (err) { toast(errMessage(err), 'error'); }
            const tracked = txs.reduce((s, x) => s + (x.type === 'payment' ? x.amount : 0), 0);
            const { el, close } = openModal({
                title: r.project_name, drawer: true, footer: false,
                body: `
                    <div class="t-sub" style="margin-bottom:12px">${esc(r.client_name || '—')} · ${esc(r.currency)}</div>
                    <div class="grid grid-2" style="margin-bottom:14px">
                        ${[['l_agreed', r.agreed_price, ''], ['l_collected', r.collected_amount, 'var(--success)'], ['l_remaining', r.remaining_amount, 'var(--warning)'], ['l_expenses', r.expenses_amount, 'var(--danger)']].map(([k, val, c]) => `
                            <div class="card" style="padding:12px 14px"><div class="kpi-label">${esc(t(k))}</div><div style="font-size:1.15rem;font-weight:800;color:${c || 'var(--text)'}" class="num">${esc(fmtMoney(val, r.currency))}</div></div>`).join('')}
                    </div>
                    <div class="card" style="padding:12px 14px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center"><b>${esc(t('l_profit'))}</b><b class="num" style="font-size:1.25rem;color:${r.net_profit < 0 ? 'var(--danger)' : 'var(--success)'}">${esc(fmtMoney(r.net_profit, r.currency))}</b></div>
                    ${r.notes ? `<p style="white-space:pre-line;color:var(--text-2)">${esc(r.notes)}</p>` : ''}
                    ${can.write() ? `<form class="card" id="txForm" novalidate style="margin-bottom:14px"><div class="card-body form-grid">
                        <div class="field full"><div class="seg" id="txType"><button type="button" data-t="payment" class="active"><i class="fa-solid fa-arrow-down" style="color:var(--success)"></i> ${esc(t('l_add_payment'))}</button><button type="button" data-t="expense"><i class="fa-solid fa-arrow-up" style="color:var(--danger)"></i> ${esc(t('l_add_expense'))}</button></div></div>
                        ${field({ name: 'amount', label: `${t('amount')} (${r.currency})`, type: 'number', required: true, attrs: 'min="0.01" step="0.01"' })}
                        ${field({ name: 'occurred_on', label: t('l_tx_date'), type: 'date', value: todayStr(), required: true })}
                        ${field({ name: 'note', label: t('l_tx_note'), full: true, attrs: 'maxlength="255"' })}
                        <div class="full actions"><button class="btn btn-primary" type="submit"><i class="fa-solid fa-plus"></i>${esc(t('save'))}</button>
                            <button type="button" class="btn" id="editRec"><i class="fa-solid fa-pen"></i>${esc(t('edit'))}</button>
                            ${can.admin() ? `<button type="button" class="btn btn-danger" id="delRec"><i class="fa-solid fa-trash"></i>${esc(t('delete'))}</button>` : ''}</div>
                    </div></form>` : ''}
                    <h4 style="margin:4px 0 8px">${esc(t('l_history'))}</h4>
                    ${txs.length ? `<div class="table-wrap"><table class="table">
                        <thead><tr><th>${esc(t('date'))}</th><th>${esc(t('type'))}</th><th>${esc(t('amount'))}</th><th>${esc(t('l_tx_note'))}</th>${can.admin() ? '<th></th>' : ''}</tr></thead>
                        <tbody>${txs.map(x => `<tr><td>${esc(fmtDay(x.occurred_on))}</td>
                            <td>${x.note === 'opening' || x.is_opening ? `<span class="badge">${esc(t('l_opening'))}</span> ` : ''}<span class="badge ${x.type === 'payment' ? 'success' : 'danger'}">${esc(t(x.type === 'payment' ? 'l_payment' : 'l_expense'))}</span></td>
                            <td class="num" style="font-weight:700;color:${x.type === 'payment' ? 'var(--success)' : 'var(--danger)'}">${x.type === 'payment' ? '+' : '−'}${esc(fmtMoney(x.amount, r.currency))}</td>
                            <td>${esc(x.note && x.note !== 'opening' ? x.note : '')}${x.user_name ? `<div class="t-sub">${esc(x.user_name)}</div>` : ''}</td>
                            ${can.admin() ? `<td class="t-actions"><button class="btn btn-sm btn-ghost btn-icon" data-tx="${x.id}" aria-label="${esc(t('delete'))}" title="${esc(t('delete'))}"><i class="fa-solid fa-rotate-left"></i></button></td>` : ''}</tr>`).join('')}</tbody></table></div>` : ''}
                    ${Math.abs(tracked - r.collected_amount) > 0.009 ? `<p class="t-sub"><i class="fa-solid fa-circle-info"></i> ${esc(t('l_untracked_record'))}</p>` : ''}`,
            });
            let txType = 'payment';
            $$('#txType [data-t]', el).forEach(b => b.addEventListener('click', () => { txType = b.dataset.t; $$('#txType [data-t]', el).forEach(x => x.classList.toggle('active', x === b)); }));
            $('#txForm', el)?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                if (!validateForm(f)) return;
                const v = formValues(f);
                try {
                    await withBusy(f.querySelector('[type=submit]'), () => api.addTransaction(r.id, { type: txType, amount: v.amount, occurred_on: v.occurred_on, note: v.note }), { success: t('saved') });
                    close(); await load(); refreshLive();
                    openRecord(records.find(x => x.id === r.id));
                } catch { /* shown */ }
            });
            $('#editRec', el)?.addEventListener('click', () => { close(); recordForm(r); });
            $('#delRec', el)?.addEventListener('click', async (e) => {
                if (!(await confirmDialog({ message: t('l_delete_confirm', { name: r.project_name }) }))) return;
                try { await withBusy(e.currentTarget, () => api.deleteLedger(r.id), { success: t('deleted') }); close(); await load(); refreshLive(); } catch { /* shown */ }
            });
            $$('[data-tx]', el).forEach(b => b.addEventListener('click', async () => {
                if (!(await confirmDialog({ message: t('l_tx_delete_confirm'), confirmText: t('confirm') }))) return;
                try { await withBusy(b, () => api.deleteTransaction(r.id, b.dataset.tx), { success: t('updated') }); close(); await load(); refreshLive(); openRecord(records.find(x => x.id === r.id)); } catch { /* shown */ }
            }));
        }

        // ---------------- quotations ----------------
        function drawQuotes() {
            tabBody.innerHTML = `<section class="card">${quotes.length ? `<div class="table-wrap"><table class="table responsive">
                <thead><tr><th>${esc(t('q_number'))}</th><th>${esc(t('l_client'))}</th><th>${esc(t('q_total'))}</th><th>${esc(t('status'))}</th><th>${esc(t('q_valid'))}</th></tr></thead>
                <tbody>${quotes.map(q => `<tr class="clickable" data-id="${q.id}">
                    <td class="t-main"><div class="t-title ltr" style="text-align:start">${esc(q.quote_number)}</div><div class="t-sub">${esc(q.project_title)}</div></td>
                    <td data-label="${esc(t('l_client'))}">${esc(q.client_name)}</td>
                    <td data-label="${esc(t('q_total'))}" class="num" style="font-weight:700">${esc(fmtMoney(q.total_amount, q.currency))}</td>
                    <td data-label="${esc(t('status'))}">${statusBadge(q.status)}</td>
                    <td data-label="${esc(t('q_valid'))}">${esc(fmtDay(q.valid_until))}</td></tr>`).join('')}</tbody></table></div>` : empty({ icon: 'fa-file-invoice', title: t('q_empty') })}</section>`;
            $$('tbody tr', tabBody).forEach(tr => tr.addEventListener('click', () => openQuote(quotes.find(q => String(q.id) === tr.dataset.id))));
        }

        function quoteForm() {
            openModal({
                title: t('q_add'), size: 'wide',
                body: `<div class="form-grid">
                    ${field({ name: 'client_id', label: t('l_client'), type: 'select', options: [['', '—'], ...clients.map(c => [c.id, c.name])] })}
                    ${field({ name: 'client_name', label: t('name'), required: true, attrs: 'maxlength="150"' })}
                    ${field({ name: 'client_email', label: t('email'), type: 'email', attrs: 'maxlength="190" dir="ltr"' })}
                    ${field({ name: 'project_title', label: t('q_project'), required: true, attrs: 'maxlength="200"' })}
                    ${field({ name: 'currency', label: t('currency'), type: 'select', options: CURRENCIES })}
                    ${field({ name: 'valid_until', label: t('q_valid'), type: 'date' })}
                    ${field({ name: 'items', label: t('q_items'), type: 'textarea', required: true, full: true, rows: 5, hint: t('q_items_hint'), placeholder: 'Design|1|300\nDevelopment|1|1200' })}
                    ${field({ name: 'discount', label: t('q_discount'), type: 'number', value: 0, attrs: 'min="0" step="0.01"' })}
                    ${field({ name: 'notes', label: t('notes'), type: 'textarea', full: true })}
                </div>`,
                onSubmit: async (v, form) => {
                    const items = v.items.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
                        const [title, qty, price] = l.split('|').map(s => (s || '').trim());
                        return { title, qty: Number(qty) || 1, unit_price: Number(price) || 0 };
                    }).filter(i => i.title);
                    if (!items.length) { form.items.classList.add('invalid'); return false; }
                    await api.createQuotation({ ...v, items, client_id: v.client_id || null, valid_until: v.valid_until || null });
                    toast(t('saved'), 'success');
                    await load();
                },
            }).el.querySelector('[name=client_id]').addEventListener('change', (e) => {
                const c = clients.find(x => String(x.id) === e.target.value);
                const f = e.target.form;
                if (c) { f.client_name.value = c.name; f.client_email.value = c.email || ''; }
            });
        }

        function openQuote(q) {
            const { el, close } = openModal({
                title: q.quote_number, size: 'wide', submitText: t('save'),
                body: `<div id="quotePrint">
                    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px">
                        <div><b>${esc(q.client_name)}</b><div class="t-sub ltr" style="text-align:start">${esc(q.client_email || '')}</div></div>
                        <div style="text-align:end"><div>${esc(q.project_title)}</div><div class="t-sub">${esc(t('q_valid'))}: ${esc(fmtDay(q.valid_until))}</div></div></div>
                    <table class="table"><thead><tr><th>${esc(t('title'))}</th><th>Qty</th><th>${esc(t('amount'))}</th><th>${esc(t('total'))}</th></tr></thead>
                    <tbody>${q.items.map(i => `<tr><td>${esc(i.title)}</td><td class="num">${esc(i.qty)}</td><td class="num">${esc(fmtMoney(i.unit_price, q.currency))}</td><td class="num">${esc(fmtMoney(Number(i.qty) * Number(i.unit_price), q.currency))}</td></tr>`).join('')}
                    <tr><td colspan="3" style="text-align:end">${esc(t('q_subtotal'))}</td><td class="num">${esc(fmtMoney(q.subtotal, q.currency))}</td></tr>
                    ${q.discount ? `<tr><td colspan="3" style="text-align:end">${esc(t('q_discount'))}</td><td class="num">−${esc(fmtMoney(q.discount, q.currency))}</td></tr>` : ''}
                    <tr><td colspan="3" style="text-align:end;font-weight:800">${esc(t('q_total'))}</td><td class="num" style="font-weight:800">${esc(fmtMoney(q.total_amount, q.currency))}</td></tr></tbody></table></div>
                    <div class="form-grid" style="margin-top:14px">
                        ${field({ name: 'status', label: t('status'), type: 'select', value: q.status, options: Q_STATUSES.map(s => [s, t('st_' + s)]), attrs: can.write() ? '' : 'disabled' })}
                        ${field({ name: 'notes', label: t('notes'), type: 'textarea', value: q.notes || '', full: true, attrs: can.write() ? '' : 'readonly' })}
                    </div>
                    <div class="actions" style="margin-top:12px"><button type="button" class="btn btn-sm" id="qPrint"><i class="fa-solid fa-print"></i>${esc(t('print'))}</button>
                    ${can.admin() ? `<button type="button" class="btn btn-sm btn-danger" id="qDel"><i class="fa-solid fa-trash"></i>${esc(t('delete'))}</button>` : ''}</div>`,
                onSubmit: can.write() ? async (v) => { await api.updateQuotation(q.id, v); toast(t('saved'), 'success'); await load(); refreshLive(); } : undefined,
            });
            $('#qPrint', el).addEventListener('click', () => {
                const w = window.open('', '_blank', 'width=820,height=900');
                if (!w) { toast(t('error'), 'error'); return; }
                w.document.write(`<!DOCTYPE html><html lang="${document.documentElement.lang}" dir="${document.documentElement.dir}"><head><meta charset="utf-8"><title>${esc(q.quote_number)}</title>
                    <style>body{font-family:system-ui,sans-serif;padding:32px;color:#111}table{width:100%;border-collapse:collapse}th,td{padding:8px;border-bottom:1px solid #ddd;text-align:start}.num{font-variant-numeric:tabular-nums}.t-sub{color:#555;font-size:12px}.ltr{direction:ltr}</style></head>
                    <body><h2>DevNaji — ${esc(t('kind_quotation'))} ${esc(q.quote_number)}</h2>${$('#quotePrint', el).innerHTML}${q.notes ? `<p style="white-space:pre-line">${esc(q.notes)}</p>` : ''}</body></html>`);
                w.document.close();
                w.focus();
                w.print();
            });
            $('#qDel', el)?.addEventListener('click', async (e) => {
                if (!(await confirmDialog({ message: t('q_delete_confirm', { name: q.quote_number }) }))) return;
                try { await withBusy(e.currentTarget, () => api.deleteQuotation(q.id), { success: t('deleted') }); close(); await load(); } catch { /* shown */ }
            });
        }

        // ---------------- wiring ----------------
        $$('[data-tab]', root).forEach(b => b.addEventListener('click', () => { ui.tab = b.dataset.tab; history.replaceState(null, '', ui.tab === 'quotes' ? '#/ledger/quotes' : '#/ledger'); draw(); }));
        $('#add', root)?.addEventListener('click', () => (ui.tab === 'records' ? recordForm() : quoteForm()));
        $('#pdf', root).addEventListener('click', () => exportPDF(`${t('m_ledger')} — ${ui.tab === 'records' ? t('l_records') : t('q_tab')}`));
        $('#csv', root).addEventListener('click', () => {
            if (ui.tab === 'records') {
                exportCSV('ledger', [t('l_project'), t('l_client'), t('currency'), t('l_agreed'), t('l_collected'), t('l_remaining'), t('l_expenses'), t('l_profit'), t('notes')],
                    filteredRecords().map(r => [r.project_name, r.client_name, r.currency, r.agreed_price, r.collected_amount, r.remaining_amount, r.expenses_amount, r.net_profit, r.notes]));
            } else {
                exportCSV('quotations', [t('q_number'), t('l_client'), t('q_project'), t('currency'), t('q_subtotal'), t('q_discount'), t('q_total'), t('status'), t('q_valid')],
                    quotes.map(q => [q.quote_number, q.client_name, q.project_title, q.currency, q.subtotal, q.discount, q.total_amount, t('st_' + q.status), dateOnly(q.valid_until)]));
            }
        });

        await load();
        if (param === 'new' && can.write()) { history.replaceState(null, '', '#/ledger'); recordForm(); }
        else if (/^\d+$/.test(param)) { history.replaceState(null, '', '#/ledger'); openRecord(records.find(r => String(r.id) === param)); }
    },
};

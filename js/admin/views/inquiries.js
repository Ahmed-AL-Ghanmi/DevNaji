// Client requests: status pipeline, priority, internal notes, follow-ups, convert to client, bulk, CSV.
import { api } from '../api.js';
import { t } from '../i18n.js';
import { can, trackRecent, isFavorite, toggleFavorite } from '../state.js';
import {
    esc, $, $$, skeleton, errorBox, empty, toast, openModal, confirmDialog, field, withBusy,
    statusBadge, priorityBadge, fmtStamp, relTime, dateOnly, dueInfo, exportCSV, selection, debounce, todayStr, addDays,
} from '../ui.js';

const STATUSES = ['new', 'contacted', 'quoted', 'won', 'closed'];
const PRIORITIES = ['urgent', 'high', 'medium', 'low'];

export default {
    async render(root, { param, navigate, refreshLive }) {
        const ui = { status: '', priority: '', q: '', followDue: false };
        let list = [];
        const sel = selection(() => drawBulk());

        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_inquiries'))}</h1><p>${esc(t('i_sub'))}</p></div>
                <div class="actions"><button class="btn" id="csv"><i class="fa-solid fa-file-excel"></i>${esc(t('export_csv'))}</button></div></div>
            <div class="toolbar">
                <div class="seg" id="seg"></div>
                <div class="grow input-icon"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="q" type="search" placeholder="${esc(t('search_in'))}" aria-label="${esc(t('search'))}"></div>
                <select class="select" id="fp" style="width:auto" aria-label="${esc(t('priority'))}"><option value="">${esc(t('priority'))}: ${esc(t('all'))}</option>${PRIORITIES.map(p => `<option value="${p}">${esc(t('pr_' + p))}</option>`).join('')}</select>
                <label class="check"><input type="checkbox" id="ff"> <i class="fa-solid fa-bell"></i> ${esc(t('i_follow_up'))} ≤ ${esc(t('today'))}</label>
            </div>
            <div id="bulk"></div>
            <section class="card"><div id="body">${skeleton(6)}</div></section>`;
        const body = $('#body', root);

        async function load() {
            try { list = await api.inquiries(); draw(); } catch (err) { errorBox(body, err, load); }
        }

        function filtered() {
            const q = ui.q.toLowerCase();
            const today = todayStr();
            return list.filter(i => (!ui.status || i.status === ui.status) && (!ui.priority || i.priority === ui.priority)
                && (!ui.followDue || (dateOnly(i.follow_up_at) && dateOnly(i.follow_up_at) <= today && !['won', 'closed'].includes(i.status)))
                && (!q || `${i.name} ${i.email} ${i.phone || ''} ${i.company || ''} ${i.message} ${i.service}`.toLowerCase().includes(q)));
        }

        function draw() {
            $('#seg', root).innerHTML = [['', t('all'), list.length], ...STATUSES.map(s => [s, t('st_' + s), list.filter(i => i.status === s).length])]
                .map(([v, l, c]) => `<button data-s="${v}" class="${ui.status === v ? 'active' : ''}">${esc(l)}<span class="count">${c}</span></button>`).join('');
            $$('[data-s]', root).forEach(b => b.addEventListener('click', () => { ui.status = b.dataset.s; draw(); }));
            const rows = filtered();
            if (!rows.length) { body.innerHTML = empty({ icon: 'fa-inbox', title: t('i_empty') }); return; }
            body.innerHTML = `<div class="table-wrap"><table class="table responsive">
                <thead><tr>${can.write() ? '<th class="w-check"><input type="checkbox" id="all" aria-label="select all"></th>' : ''}<th>${esc(t('name'))}</th><th>${esc(t('i_service'))}</th><th>${esc(t('status'))}</th><th>${esc(t('priority'))}</th><th>${esc(t('i_follow_up'))}</th><th>${esc(t('date'))}</th></tr></thead>
                <tbody>${rows.map(i => {
                    const fu = dateOnly(i.follow_up_at) ? dueInfo(i.follow_up_at) : null;
                    return `<tr class="clickable" data-id="${i.id}">
                        ${can.write() ? `<td class="w-check"><input type="checkbox" class="pick" data-id="${i.id}" ${sel.has(i.id) ? 'checked' : ''} aria-label="select"></td>` : ''}
                        <td class="t-main"><div class="t-title">${i.status === 'new' ? '<i class="fa-solid fa-circle" style="color:var(--brand);font-size:.5rem;vertical-align:3px"></i> ' : ''}${esc(i.name)}${i.company ? ` <span class="t-sub">· ${esc(i.company)}</span>` : ''}</div>
                            <div class="t-sub ltr" style="text-align:start">${esc(i.email)}${i.phone ? ` · ${esc(i.phone)}` : ''}</div></td>
                        <td data-label="${esc(t('i_service'))}">${esc(i.service)}${i.budget ? `<div class="t-sub">${esc(i.budget)}</div>` : ''}</td>
                        <td data-label="${esc(t('status'))}">${statusBadge(i.status)}${i.client_id ? ` <i class="fa-solid fa-link" title="${esc(t('i_linked'))}" style="color:var(--muted)"></i>` : ''}</td>
                        <td data-label="${esc(t('priority'))}">${priorityBadge(i.priority || 'medium')}</td>
                        <td data-label="${esc(t('i_follow_up'))}" class="${fu && !['won', 'closed'].includes(i.status) ? fu.cls : ''}">${fu ? esc(fu.label) : '<span class="t-sub">—</span>'}</td>
                        <td data-label="${esc(t('date'))}" title="${esc(fmtStamp(i.created_at))}">${esc(relTime(i.created_at))}</td></tr>`;
                }).join('')}</tbody></table></div>`;
            $$('tbody tr', body).forEach(tr => tr.addEventListener('click', (e) => { if (!e.target.closest('.pick')) openDetail(list.find(i => String(i.id) === tr.dataset.id)); }));
            $$('.pick', body).forEach(cb => cb.addEventListener('change', () => sel.toggle(cb.dataset.id, cb.checked)));
            $('#all', body)?.addEventListener('change', (e) => { rows.forEach(i => sel.toggle(i.id, e.target.checked)); draw(); });
        }

        function drawBulk() {
            const box = $('#bulk', root);
            const n = sel.set.size;
            if (!n) { box.innerHTML = ''; return; }
            box.innerHTML = `<div class="bulkbar"><span>${esc(t('selected', { n }))}</span>
                <select class="select" id="bs" style="width:auto;height:32px"><option value="">${esc(t('bulk_status'))}…</option>${STATUSES.map(s => `<option value="${s}">${esc(t('st_' + s))}</option>`).join('')}</select>
                ${can.admin() ? `<button class="btn btn-sm btn-danger" id="bd"><i class="fa-solid fa-trash"></i>${esc(t('delete'))}</button>` : ''}
                <button class="btn btn-sm btn-ghost" id="bc">${esc(t('clear_selection'))}</button></div>`;
            const run = async (payload, btn) => {
                try {
                    const r = await withBusy(btn, () => api.bulkInquiries({ ids: sel.ids(), ...payload }));
                    toast(`${t('updated')} (${r.affected})`, 'success');
                    sel.clear(); await load(); refreshLive();
                } catch { /* shown */ }
            };
            $('#bs', box).addEventListener('change', (e) => e.target.value && run({ action: 'status', status: e.target.value }));
            $('#bd', box)?.addEventListener('click', async (e) => { if (await confirmDialog({ message: `${t('selected', { n })}. ${t('cannot_undo')}` })) run({ action: 'delete' }, e.currentTarget); });
            $('#bc', box).addEventListener('click', () => { sel.clear(); draw(); });
        }

        function openDetail(i) {
            trackRecent({ type: 'inquiry', id: i.id, title: i.name });
            const phone = String(i.phone || '').replace(/[^0-9]/g, '');
            const fav = isFavorite('inquiry', i.id);
            const { el, close } = openModal({
                title: t('i_details'), drawer: true, submitText: t('save'),
                body: `
                    <div style="display:flex;gap:12px;align-items:flex-start;margin-bottom:14px">
                        <div style="flex:1"><h3 style="margin:0">${esc(i.name)}</h3><div class="t-sub">${esc(i.company || '')}</div>
                        <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">${statusBadge(i.status)}${priorityBadge(i.priority || 'medium')}<span class="badge">${esc(t('src_' + i.source) !== 'src_' + i.source ? t('src_' + i.source) : i.source)}</span></div></div>
                        <button type="button" class="btn btn-sm btn-ghost btn-icon" id="fav" aria-pressed="${fav}" title="${esc(t(fav ? 'remove_favorite' : 'add_favorite'))}"><i class="fa-${fav ? 'solid' : 'regular'} fa-star" style="color:var(--warning)"></i></button>
                    </div>
                    <div class="card" style="margin-bottom:14px"><div class="card-body stack" style="gap:8px">
                        <div><i class="fa-regular fa-envelope" style="width:18px;color:var(--muted)"></i> <a class="ltr" href="mailto:${esc(i.email)}">${esc(i.email)}</a></div>
                        ${i.phone ? `<div><i class="fa-solid fa-phone" style="width:18px;color:var(--muted)"></i> <a class="ltr" href="tel:${esc(i.phone)}">${esc(i.phone)}</a></div>` : ''}
                        <div><i class="fa-solid fa-briefcase" style="width:18px;color:var(--muted)"></i> ${esc(i.service)}${i.budget ? ` · ${esc(i.budget)}` : ''}</div>
                        <div class="t-sub"><i class="fa-regular fa-clock" style="width:18px"></i> ${esc(fmtStamp(i.created_at))}</div>
                        <div style="white-space:pre-line;background:var(--surface-2);border-radius:10px;padding:10px 12px;margin-top:4px">${esc(i.message)}</div>
                    </div></div>
                    <div class="actions" style="margin-bottom:16px">
                        <a class="btn btn-sm" href="mailto:${esc(i.email)}?subject=${encodeURIComponent('DevNaji — ' + i.service)}"><i class="fa-solid fa-reply"></i>${esc(t('i_reply_email'))}</a>
                        ${phone ? `<a class="btn btn-sm" target="_blank" rel="noopener noreferrer" href="https://wa.me/${esc(phone)}"><i class="fa-brands fa-whatsapp" style="color:#25d366"></i>${esc(t('i_whatsapp'))}</a>` : ''}
                        ${can.write() ? (i.client_id ? `<button type="button" class="btn btn-sm" id="goClient"><i class="fa-solid fa-address-book"></i>${esc(t('c_profile'))}</button>` : `<button type="button" class="btn btn-sm" id="convert"><i class="fa-solid fa-user-plus"></i>${esc(t('i_convert'))}</button>`) : ''}
                        ${can.admin() ? `<button type="button" class="btn btn-sm btn-danger" id="del"><i class="fa-solid fa-trash"></i>${esc(t('delete'))}</button>` : ''}
                    </div>
                    <div class="form-grid">
                        ${field({ name: 'status', label: t('status'), type: 'select', value: i.status, options: STATUSES.map(s => [s, t('st_' + s)]), attrs: can.write() ? '' : 'disabled' })}
                        ${field({ name: 'priority', label: t('priority'), type: 'select', value: i.priority || 'medium', options: PRIORITIES.map(p => [p, t('pr_' + p)]), attrs: can.write() ? '' : 'disabled' })}
                        <div class="field full"><label>${esc(t('i_follow_up'))}</label><div style="display:flex;gap:6px;flex-wrap:wrap">
                            <input class="input" type="date" name="follow_up_at" value="${esc(dateOnly(i.follow_up_at))}" style="flex:1;min-width:150px" ${can.write() ? '' : 'disabled'}>
                            ${can.write() ? `<button type="button" class="btn btn-sm" data-fu="1">+1</button><button type="button" class="btn btn-sm" data-fu="3">+3</button><button type="button" class="btn btn-sm" data-fu="7">+7</button><button type="button" class="btn btn-sm btn-ghost" data-fu="0" aria-label="clear"><i class="fa-solid fa-xmark"></i></button>` : ''}</div></div>
                        ${field({ name: 'internal_notes', label: t('i_internal'), type: 'textarea', value: i.internal_notes || '', full: true, rows: 5, attrs: `maxlength="5000" ${can.write() ? '' : 'readonly'}` })}
                    </div>`,
                onSubmit: can.write() ? async (v) => {
                    await api.updateInquiry(i.id, { status: v.status, priority: v.priority, follow_up_at: v.follow_up_at || null, internal_notes: v.internal_notes });
                    toast(t('saved'), 'success');
                    await load(); refreshLive();
                } : undefined,
            });
            const fuInput = el.querySelector('[name=follow_up_at]');
            $$('[data-fu]', el).forEach(b => b.addEventListener('click', () => { const d = Number(b.dataset.fu); fuInput.value = d ? addDays(todayStr(), d) : ''; }));
            $('#fav', el).addEventListener('click', (e) => {
                const on = toggleFavorite({ type: 'inquiry', id: i.id, title: i.name });
                e.currentTarget.innerHTML = `<i class="fa-${on ? 'solid' : 'regular'} fa-star" style="color:var(--warning)"></i>`;
                e.currentTarget.setAttribute('aria-pressed', String(on));
            });
            $('#goClient', el)?.addEventListener('click', () => { close(); navigate(`clients/${i.client_id}`); });
            $('#convert', el)?.addEventListener('click', async (e) => {
                try {
                    const client = await withBusy(e.currentTarget, () => api.createClient({
                        name: i.name, company: i.company || '', email: i.email, phone: i.phone || '', status: 'lead',
                        notes: `Converted from request #${i.id} (${i.service}): ${i.message}`.slice(0, 4000),
                    }));
                    await api.updateInquiry(i.id, { client_id: client.id, status: i.status === 'new' ? 'contacted' : i.status });
                    toast(t('i_converted'), 'success');
                    close(); await load(); refreshLive();
                } catch { /* shown */ }
            });
            $('#del', el)?.addEventListener('click', async (e) => {
                if (!(await confirmDialog({ message: t('i_delete_confirm', { name: i.name }) }))) return;
                try { await withBusy(e.currentTarget, () => api.deleteInquiry(i.id), { success: t('deleted') }); close(); await load(); refreshLive(); } catch { /* shown */ }
            });
        }

        $('#q', root).addEventListener('input', debounce((e) => { ui.q = e.target.value.trim(); draw(); }, 150));
        $('#fp', root).addEventListener('change', (e) => { ui.priority = e.target.value; draw(); });
        $('#ff', root).addEventListener('change', (e) => { ui.followDue = e.target.checked; draw(); });
        $('#csv', root).addEventListener('click', () => exportCSV('client-requests',
            [t('name'), t('company'), t('email'), t('phone'), t('i_service'), t('i_budget'), t('status'), t('priority'), t('i_follow_up'), t('i_source'), t('date'), t('i_message'), t('i_internal')],
            filtered().map(i => [i.name, i.company, i.email, i.phone, i.service, i.budget, t('st_' + i.status), t('pr_' + (i.priority || 'medium')), dateOnly(i.follow_up_at), i.source, String(i.created_at).slice(0, 10), i.message, i.internal_notes])));

        await load();
        if (/^\d+$/.test(param)) {
            history.replaceState(null, '', '#/inquiries');
            const i = list.find(x => String(x.id) === param);
            if (i) openDetail(i); else toast(t('no_results'), 'info');
        }
    },
};

// Clients CRM: list, filters, profile with unified timeline, contact log, ledger links, CSV.
import { api } from '../api.js';
import { t } from '../i18n.js';
import { can, trackRecent, isFavorite, toggleFavorite } from '../state.js';
import {
    esc, $, $$, skeleton, errorBox, empty, toast, openModal, confirmDialog, field, withBusy,
    statusBadge, relTime, fmtStamp, fmtMoney, exportCSV, debounce, initials, errMessage,
} from '../ui.js';

const STATUSES = ['lead', 'active', 'inactive', 'archived'];
const ACT_TYPES = ['note', 'call', 'email', 'meeting', 'whatsapp'];
const ACT_ICON = { note: 'fa-note-sticky', call: 'fa-phone', email: 'fa-envelope', meeting: 'fa-handshake', whatsapp: 'fa-comment-dots' };

export default {
    async render(root, { param, navigate, refreshLive }) {
        const ui = { status: '', q: '' };
        let list = [];

        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_clients'))}</h1><p>${esc(t('c_sub'))}</p></div>
                <div class="actions"><button class="btn" id="csv"><i class="fa-solid fa-file-excel"></i>${esc(t('export_csv'))}</button>
                ${can.write() ? `<button class="btn btn-primary" id="add"><i class="fa-solid fa-user-plus"></i>${esc(t('c_add'))}</button>` : ''}</div></div>
            <div class="toolbar"><div class="seg" id="seg"></div>
                <div class="grow input-icon"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="q" type="search" placeholder="${esc(t('search_in'))}" aria-label="${esc(t('search'))}"></div></div>
            <section class="card"><div id="body">${skeleton(6)}</div></section>`;
        const body = $('#body', root);

        async function load() {
            try { list = await api.clients(); draw(); } catch (err) { errorBox(body, err, load); }
        }
        const filtered = () => {
            const q = ui.q.toLowerCase();
            return list.filter(c => (!ui.status || c.status === ui.status) && (!q || `${c.name} ${c.company || ''} ${c.email || ''} ${c.phone || ''} ${c.country || ''}`.toLowerCase().includes(q)));
        };

        function draw() {
            $('#seg', root).innerHTML = [['', t('all'), list.length], ...STATUSES.map(s => [s, t('st_' + s), list.filter(c => c.status === s).length])]
                .map(([v, l, n]) => `<button data-s="${v}" class="${ui.status === v ? 'active' : ''}">${esc(l)}<span class="count">${n}</span></button>`).join('');
            $$('[data-s]', root).forEach(b => b.addEventListener('click', () => { ui.status = b.dataset.s; draw(); }));
            const rows = filtered();
            if (!rows.length) {
                body.innerHTML = empty({ icon: 'fa-address-book', title: list.length ? t('no_results') : t('c_empty'), action: can.write() && !list.length ? `<button class="btn btn-primary" id="add2"><i class="fa-solid fa-user-plus"></i>${esc(t('c_add'))}</button>` : '' });
                $('#add2', body)?.addEventListener('click', () => openForm());
                return;
            }
            body.innerHTML = `<div class="table-wrap"><table class="table responsive">
                <thead><tr><th>${esc(t('name'))}</th><th>${esc(t('email'))} / ${esc(t('phone'))}</th><th>${esc(t('status'))}</th><th>${esc(t('c_requests'))}</th><th>${esc(t('c_last_contact'))}</th></tr></thead>
                <tbody>${rows.map(c => `<tr class="clickable" data-id="${c.id}">
                    <td class="t-main"><div style="display:flex;gap:10px;align-items:center"><span class="avatar" style="width:32px;height:32px;flex-basis:32px;font-size:.75rem">${esc(initials(c.name))}</span>
                        <div><div class="t-title">${esc(c.name)}</div><div class="t-sub">${esc([c.company, c.country].filter(Boolean).join(' · ') || '—')}</div></div></div></td>
                    <td data-label="${esc(t('email'))}"><div class="ltr" style="text-align:start">${esc(c.email || '—')}</div><div class="t-sub ltr" style="text-align:start">${esc(c.phone || '')}</div></td>
                    <td data-label="${esc(t('status'))}">${statusBadge(c.status)}</td>
                    <td data-label="${esc(t('c_requests'))}" class="num">${Number(c.inquiry_count || 0)}</td>
                    <td data-label="${esc(t('c_last_contact'))}">${c.last_contact_at ? esc(relTime(c.last_contact_at)) : '<span class="t-sub">—</span>'}</td></tr>`).join('')}</tbody></table></div>`;
            $$('tbody tr', body).forEach(tr => tr.addEventListener('click', () => openProfile(Number(tr.dataset.id))));
        }

        function openForm(c) {
            const isNew = !c;
            const v = c || { status: 'lead' };
            openModal({
                title: isNew ? t('c_add') : t('c_edit'),
                body: `<div class="form-grid">
                    ${field({ name: 'name', label: t('name'), value: v.name || '', required: true, attrs: 'maxlength="150"' })}
                    ${field({ name: 'company', label: t('company'), value: v.company || '', attrs: 'maxlength="150"' })}
                    ${field({ name: 'email', label: t('email'), type: 'email', value: v.email || '', attrs: 'maxlength="190" dir="ltr"' })}
                    ${field({ name: 'phone', label: t('phone'), type: 'tel', value: v.phone || '', attrs: 'maxlength="50" dir="ltr"' })}
                    ${field({ name: 'country', label: t('country'), value: v.country || '', attrs: 'maxlength="100"' })}
                    ${field({ name: 'status', label: t('status'), type: 'select', value: v.status, options: STATUSES.map(s => [s, t('st_' + s)]) })}
                    ${field({ name: 'address', label: t('c_address'), value: v.address || '', full: true, attrs: 'maxlength="255"' })}
                    ${field({ name: 'notes', label: t('notes'), type: 'textarea', value: v.notes || '', full: true })}
                </div>`,
                onSubmit: async (val) => {
                    const saved = isNew ? await api.createClient(val) : await api.updateClient(c.id, val);
                    toast(t('saved'), 'success');
                    await load();
                    if (isNew && saved?.id) openProfile(saved.id);
                    else if (!isNew) openProfile(c.id);
                },
            });
        }

        async function openProfile(id) {
            let d;
            try { d = await api.clientTimeline(id); } catch (err) { toast(errMessage(err), 'error'); return; }
            const c = d.client;
            trackRecent({ type: 'client', id: c.id, title: c.name });
            const fav = isFavorite('client', c.id);
            const byCur = {};
            d.ledger.forEach(l => {
                const k = l.currency || 'USD';
                if (!byCur[k]) byCur[k] = { agreed: 0, collected: 0 };
                byCur[k].agreed += Number(l.agreed_price || 0);
                byCur[k].collected += Number(l.collected_amount || 0);
            });
            const { el, close } = openModal({
                title: t('c_profile'), drawer: true, footer: false,
                body: `
                    <div style="display:flex;gap:12px;align-items:center;margin-bottom:12px">
                        <span class="avatar" style="width:52px;height:52px;flex-basis:52px;font-size:1.1rem">${esc(initials(c.name))}</span>
                        <div style="flex:1;min-width:0"><h3 style="margin:0">${esc(c.name)}</h3><div class="t-sub">${esc([c.company, c.country].filter(Boolean).join(' · '))}</div><div style="margin-top:4px">${statusBadge(c.status)}</div></div>
                        <button class="btn btn-sm btn-ghost btn-icon" id="fav" aria-pressed="${fav}" title="${esc(t(fav ? 'remove_favorite' : 'add_favorite'))}"><i class="fa-${fav ? 'solid' : 'regular'} fa-star" style="color:var(--warning)"></i></button>
                    </div>
                    <div class="actions" style="margin-bottom:14px">
                        ${c.email ? `<a class="btn btn-sm" href="mailto:${esc(c.email)}"><i class="fa-regular fa-envelope"></i><span class="ltr">${esc(c.email)}</span></a>` : ''}
                        ${c.phone ? `<a class="btn btn-sm" href="tel:${esc(c.phone)}"><i class="fa-solid fa-phone"></i><span class="ltr">${esc(c.phone)}</span></a>
                            <a class="btn btn-sm" target="_blank" rel="noopener noreferrer" href="https://wa.me/${esc(String(c.phone).replace(/[^0-9]/g, ''))}"><i class="fa-brands fa-whatsapp" style="color:#25d366"></i></a>` : ''}
                        ${can.write() ? `<button class="btn btn-sm" id="edit"><i class="fa-solid fa-pen"></i>${esc(t('edit'))}</button>` : ''}
                        ${can.write() ? `<button class="btn btn-sm" id="ev"><i class="fa-solid fa-calendar-plus"></i>${esc(t('qa_event'))}</button>` : ''}
                        ${can.admin() ? `<button class="btn btn-sm btn-danger" id="del"><i class="fa-solid fa-trash"></i>${esc(t('delete'))}</button>` : ''}
                    </div>
                    ${c.address || c.notes ? `<div class="card" style="margin-bottom:14px"><div class="card-body">${c.address ? `<div><i class="fa-solid fa-location-dot" style="color:var(--muted)"></i> ${esc(c.address)}</div>` : ''}${c.notes ? `<div style="white-space:pre-line;margin-top:6px">${esc(c.notes)}</div>` : ''}</div></div>` : ''}
                    ${d.ledger.length ? `<div class="card" style="margin-bottom:14px"><div class="card-head"><h3><i class="fa-solid fa-sack-dollar"></i>${esc(t('c_projects'))}</h3></div><div class="card-body">
                        <ul class="list">${d.ledger.map(l => `<li class="list-item clickable" data-ledger="${l.id}"><span class="li-icon"><i class="fa-solid fa-briefcase"></i></span><div class="li-main"><div class="li-title">${esc(l.project_name)}</div>
                        <div class="li-sub">${esc(t('l_agreed'))}: ${esc(fmtMoney(l.agreed_price, l.currency))} · ${esc(t('l_collected'))}: ${esc(fmtMoney(l.collected_amount, l.currency))}</div></div></li>`).join('')}</ul>
                        ${Object.entries(byCur).map(([cur, v]) => `<div class="t-sub" style="margin-top:6px">${esc(cur)}: ${esc(t('l_remaining'))} <b>${esc(fmtMoney(v.agreed - v.collected, cur))}</b></div>`).join('')}</div></div>` : ''}
                    ${can.write() ? `<form class="card" id="logForm" style="margin-bottom:14px" novalidate><div class="card-body stack" style="gap:10px">
                        <div class="seg" id="actSeg">${ACT_TYPES.map((x, i) => `<button type="button" data-t="${x}" class="${i === 1 ? 'active' : ''}"><i class="fa-solid ${ACT_ICON[x]}"></i> ${esc(t('act_' + x))}</button>`).join('')}</div>
                        <textarea class="textarea" name="body" rows="3" maxlength="3000" placeholder="${esc(t('c_log_placeholder'))}" aria-label="${esc(t('c_log'))}" required></textarea>
                        <div><button class="btn btn-primary btn-sm" type="submit"><i class="fa-solid fa-plus"></i>${esc(t('c_log'))}</button></div></div></form>` : ''}
                    <h4 style="margin:6px 0 12px"><i class="fa-solid fa-timeline" style="color:var(--brand)"></i> ${esc(t('c_timeline'))}</h4>
                    ${d.timeline.length ? `<div class="timeline">${d.timeline.map(x => `
                        <div class="tl-item k-${x.kind}">
                            <div class="tl-meta">${x.kind === 'activity' ? `<i class="fa-solid ${ACT_ICON[x.type] || 'fa-note-sticky'}"></i> ${esc(t('act_' + x.type))}` : x.kind === 'inquiry' ? `<i class="fa-solid fa-inbox"></i> ${esc(t('m_inquiries'))} · ${esc(t('st_' + x.type))}` : x.kind === 'quotation' ? `<i class="fa-solid fa-file-invoice"></i> ${esc(t('kind_quotation'))} · ${esc(t('st_' + x.type))}` : x.kind === 'event' ? `<i class="fa-solid fa-calendar-day"></i> ${esc(t('ev_' + x.type))}` : '<i class="fa-solid fa-clock-rotate-left"></i>'}
                                · <span title="${esc(fmtStamp(x.date))}">${esc(relTime(x.date))}</span>${x.user ? ` · ${esc(x.user)}` : ''}</div>
                            <div class="tl-text">${esc(x.kind === 'audit' ? x.text.toLowerCase().replace(/_/g, ' ') : x.text)}</div>
                        </div>`).join('')}</div>` : `<p class="t-sub">${esc(t('no_timeline'))}</p>`}`,
            });
            let actType = 'call';
            $$('#actSeg [data-t]', el).forEach(b => b.addEventListener('click', () => { actType = b.dataset.t; $$('#actSeg [data-t]', el).forEach(x => x.classList.toggle('active', x === b)); }));
            $('#logForm', el)?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                const text = f.body.value.trim();
                if (!text) { f.body.classList.add('invalid'); f.body.focus(); return; }
                try {
                    await withBusy(f.querySelector('[type=submit]'), () => api.addClientActivity(c.id, { type: actType, body: text }), { success: t('saved') });
                    close(); await load(); openProfile(c.id);
                } catch { /* shown */ }
            });
            $('#fav', el).addEventListener('click', (e) => {
                const on = toggleFavorite({ type: 'client', id: c.id, title: c.name });
                e.currentTarget.innerHTML = `<i class="fa-${on ? 'solid' : 'regular'} fa-star" style="color:var(--warning)"></i>`;
            });
            $('#edit', el)?.addEventListener('click', () => { close(); openForm(c); });
            $('#ev', el)?.addEventListener('click', () => { close(); navigate('calendar/new'); });
            $$('[data-ledger]', el).forEach(li => li.addEventListener('click', () => { close(); navigate(`ledger/${li.dataset.ledger}`); }));
            $('#del', el)?.addEventListener('click', async (e) => {
                if (!(await confirmDialog({ message: t('c_delete_confirm', { name: c.name }) }))) return;
                try { await withBusy(e.currentTarget, () => api.deleteClient(c.id), { success: t('deleted') }); close(); await load(); refreshLive(); } catch { /* shown */ }
            });
        }

        $('#q', root).addEventListener('input', debounce((e) => { ui.q = e.target.value.trim(); draw(); }, 150));
        $('#add', root)?.addEventListener('click', () => openForm());
        $('#csv', root).addEventListener('click', () => exportCSV('clients',
            [t('name'), t('company'), t('email'), t('phone'), t('country'), t('c_address'), t('status'), t('c_requests'), t('c_last_contact'), t('notes')],
            filtered().map(c => [c.name, c.company, c.email, c.phone, c.country, c.address, t('st_' + c.status), c.inquiry_count, c.last_contact_at ? String(c.last_contact_at).slice(0, 10) : '', c.notes])));

        await load();
        if (param === 'new' && can.write()) { history.replaceState(null, '', '#/clients'); openForm(); }
        else if (/^\d+$/.test(param)) { history.replaceState(null, '', '#/clients'); openProfile(Number(param)); }
    },
};

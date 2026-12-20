// Security log (admin): sign-ins, security events, data activity, with filters, search, paging, CSV.
import { api } from '../api.js';
import { t } from '../i18n.js';
import { state, can } from '../state.js';
import { esc, $, $$, skeleton, errorBox, empty, fmtStamp, relTime, exportCSV, debounce, withBusy } from '../ui.js';

const PAGE = 50;
const CATS = [['', 'all'], ['auth', 'a_auth'], ['security', 'a_security'], ['data', 'a_data']];

export default {
    async render(root) {
        if (!can.admin()) { root.innerHTML = `<div class="error-box">${esc(t('a_admin_only'))}</div>`; return; }
        const f = { category: '', user_id: '', q: '', from: '', to: '' };
        let rows = [];
        let more = false;

        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_audit'))}</h1><p>${esc(t('a_sub'))}</p></div>
                <div class="actions"><button class="btn" id="csv"><i class="fa-solid fa-file-excel"></i>${esc(t('export_csv'))}</button></div></div>
            <div class="toolbar">
                <div class="seg">${CATS.map(([v, k]) => `<button data-c="${v}" class="${v === '' ? 'active' : ''}">${esc(t(k))}</button>`).join('')}</div>
                <select class="select" id="user" style="width:auto" aria-label="${esc(t('a_user'))}"><option value="">${esc(t('a_user'))}: ${esc(t('all'))}</option>${state.users.map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select>
                <div class="grow input-icon"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="q" type="search" placeholder="${esc(t('a_action'))} / IP…" aria-label="${esc(t('search'))}"></div>
                <label class="check">${esc(t('a_from'))} <input class="input" type="date" id="from" style="width:auto"></label>
                <label class="check">${esc(t('a_to'))} <input class="input" type="date" id="to" style="width:auto"></label>
            </div>
            <section class="card"><div id="body">${skeleton(8)}</div></section>
            <div style="text-align:center;margin-top:14px"><button class="btn" id="more" hidden>${esc(t('a_more'))}</button></div>`;
        const body = $('#body', root);

        async function load(append = false) {
            try {
                const res = await api.audit({ ...f, limit: PAGE, offset: append ? rows.length : 0 });
                rows = append ? rows.concat(res.data) : res.data;
                more = res.data.length === PAGE;
                draw();
            } catch (err) { errorBox(body, err, () => load(append)); }
        }

        function tone(action) {
            if (/FAILED|REVOKED|RESET/.test(action)) return 'danger';
            if (action.startsWith('AUTH_')) return 'info';
            if (/DELETE/.test(action)) return 'warning';
            return '';
        }

        function draw() {
            $('#more', root).hidden = !more;
            if (!rows.length) { body.innerHTML = empty({ icon: 'fa-shield-halved', title: t('a_empty') }); return; }
            body.innerHTML = `<div class="table-wrap"><table class="table responsive">
                <thead><tr><th>${esc(t('date'))}</th><th>${esc(t('a_action'))}</th><th>${esc(t('a_user'))}</th><th>${esc(t('a_entity'))}</th><th>${esc(t('a_ip'))}</th></tr></thead>
                <tbody>${rows.map(r => `<tr>
                    <td data-label="${esc(t('date'))}" title="${esc(relTime(r.created_at))}" style="white-space:nowrap">${esc(fmtStamp(r.created_at))}</td>
                    <td class="t-main"><span class="badge ${tone(r.action)} ltr">${esc(r.action)}</span>${r.details ? `<div class="t-sub ltr" style="text-align:start;max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(typeof r.details === 'string' ? r.details : JSON.stringify(r.details))}</div>` : ''}</td>
                    <td data-label="${esc(t('a_user'))}">${esc(r.user_name || '—')}<div class="t-sub ltr" style="text-align:start">${esc(r.user_email || '')}</div></td>
                    <td data-label="${esc(t('a_entity'))}">${esc(r.entity_type)}${r.entity_id ? ` #${esc(r.entity_id)}` : ''}</td>
                    <td data-label="${esc(t('a_ip'))}" class="ltr">${esc(r.ip_address || '')}</td></tr>`).join('')}</tbody></table></div>`;
        }

        const reload = () => { body.innerHTML = skeleton(6); load(); };
        $$('[data-c]', root).forEach(b => b.addEventListener('click', () => { f.category = b.dataset.c; $$('[data-c]', root).forEach(x => x.classList.toggle('active', x === b)); reload(); }));
        $('#user', root).addEventListener('change', (e) => { f.user_id = e.target.value; reload(); });
        $('#q', root).addEventListener('input', debounce((e) => { f.q = e.target.value.trim(); reload(); }, 300));
        $('#from', root).addEventListener('change', (e) => { f.from = e.target.value; reload(); });
        $('#to', root).addEventListener('change', (e) => { f.to = e.target.value; reload(); });
        $('#more', root).addEventListener('click', (e) => withBusy(e.currentTarget, () => load(true)).catch(() => {}));
        $('#csv', root).addEventListener('click', () => exportCSV('security-log', [t('date'), t('a_action'), t('a_user'), t('email'), t('a_entity'), t('a_ip'), 'details'],
            rows.map(r => [String(r.created_at), r.action, r.user_name, r.user_email, `${r.entity_type}${r.entity_id ? ' #' + r.entity_id : ''}`, r.ip_address, typeof r.details === 'string' ? r.details : JSON.stringify(r.details || '')])));
        await load();
    },
};

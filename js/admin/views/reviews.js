// Reviews moderation: approve (publish), reject/hide, translate (AR/EN/TR), delete.
import { api } from '../api.js';
import { t } from '../i18n.js';
import { can } from '../state.js';
import { esc, $, $$, skeleton, errorBox, empty, toast, openModal, confirmDialog, field, withBusy, statusBadge, relTime, fmtStamp } from '../ui.js';

const FILTERS = ['pending', 'approved', 'hidden', ''];

export default {
    async render(root, { param, refreshLive }) {
        const ui = { status: 'pending' };
        let list = [];

        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_reviews'))}</h1><p>${esc(t('r_sub'))}</p></div></div>
            <div class="toolbar"><div class="seg" id="seg"></div></div>
            <div id="body">${skeleton(5)}</div>`;
        const body = $('#body', root);

        async function load() {
            try { list = await api.reviews(); draw(); } catch (err) { errorBox(body, err, load); }
        }

        function draw() {
            $('#seg', root).innerHTML = FILTERS.map(s => `<button data-s="${s}" class="${ui.status === s ? 'active' : ''}">${esc(s ? t('st_' + s) : t('all'))}<span class="count">${s ? list.filter(r => r.status === s).length : list.length}</span></button>`).join('');
            $$('[data-s]', root).forEach(b => b.addEventListener('click', () => { ui.status = b.dataset.s; draw(); }));
            const rows = list.filter(r => !ui.status || r.status === ui.status);
            if (!rows.length) { body.innerHTML = `<section class="card">${empty({ icon: 'fa-star', title: t('r_empty') })}</section>`; return; }
            body.innerHTML = `<div class="grid grid-2">${rows.map(r => `
                <article class="card"><div class="card-body">
                    <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
                        <div><b>${esc(r.name)}</b><div style="color:#f59e0b;letter-spacing:2px" aria-label="${r.rating}/5">${'★'.repeat(Number(r.rating) || 0)}<span style="color:var(--border-strong)">${'★'.repeat(5 - (Number(r.rating) || 0))}</span></div></div>
                        <div style="text-align:end">${statusBadge(r.status)}<div class="t-sub" title="${esc(fmtStamp(r.created_at))}">${esc(relTime(r.created_at))}${r.language ? ` · ${esc(String(r.language).toUpperCase())}` : ''}</div></div>
                    </div>
                    <p style="white-space:pre-line;margin:10px 0 12px;color:var(--text-2)">${esc(r.comment)}</p>
                    ${['ar', 'en', 'tr'].filter(l => r['comment_' + l]).length ? `<div class="t-sub" style="margin-bottom:10px"><i class="fa-solid fa-language"></i> ${['ar', 'en', 'tr'].filter(l => r['comment_' + l]).map(l => l.toUpperCase()).join(' · ')}</div>` : ''}
                    ${can.write() ? `<div class="actions">
                        ${r.status !== 'approved' ? `<button class="btn btn-sm btn-primary" data-a="approved" data-id="${r.id}"><i class="fa-solid fa-check"></i>${esc(t('r_approve'))}</button>` : ''}
                        ${r.status !== 'hidden' ? `<button class="btn btn-sm" data-a="hidden" data-id="${r.id}"><i class="fa-solid fa-eye-slash"></i>${esc(t('r_reject'))}</button>` : ''}
                        <button class="btn btn-sm" data-a="translate" data-id="${r.id}"><i class="fa-solid fa-language"></i>${esc(t('r_translate'))}</button>
                        ${can.admin() ? `<button class="btn btn-sm btn-ghost btn-icon" data-a="delete" data-id="${r.id}" aria-label="${esc(t('delete'))}"><i class="fa-solid fa-trash" style="color:var(--danger)"></i></button>` : ''}
                    </div>` : ''}
                </div></article>`).join('')}</div>`;
            $$('[data-a]', body).forEach(b => b.addEventListener('click', async () => {
                const r = list.find(x => String(x.id) === b.dataset.id);
                const a = b.dataset.a;
                if (a === 'translate') return translate(r);
                if (a === 'delete') {
                    if (!(await confirmDialog({ message: t('r_delete_confirm', { name: r.name }) }))) return;
                    try { await withBusy(b, () => api.deleteReview(r.id), { success: t('deleted') }); } catch { return; }
                } else {
                    try { await withBusy(b, () => api.updateReview(r.id, { status: a }), { success: t('updated') }); } catch { return; }
                }
                await load();
                refreshLive();
            }));
        }

        function translate(r) {
            openModal({
                title: t('r_translations'), size: 'wide',
                body: `<div class="card" style="margin-bottom:14px"><div class="card-body"><div class="t-sub">${esc(t('r_original'))}</div><b>${esc(r.name)}</b><p style="white-space:pre-line;margin:6px 0 0">${esc(r.comment)}</p></div></div>
                    <div class="form-grid">
                    ${['ar', 'en', 'tr'].map(l => `
                        ${field({ name: 'name_' + l, label: `${t('r_name')} (${l.toUpperCase()})`, value: r['name_' + l] || '', attrs: `dir="${l === 'ar' ? 'rtl' : 'ltr'}" maxlength="150"` })}
                        ${field({ name: 'comment_' + l, label: `${t('r_comment')} (${l.toUpperCase()})`, type: 'textarea', value: r['comment_' + l] || '', rows: 3, attrs: `dir="${l === 'ar' ? 'rtl' : 'ltr'}"` })}`).join('')}
                    </div>`,
                onSubmit: async (v) => { await api.updateReview(r.id, v); toast(t('saved'), 'success'); await load(); },
            });
        }

        await load();
        if (/^\d+$/.test(param)) {
            history.replaceState(null, '', '#/reviews');
            const r = list.find(x => String(x.id) === param);
            if (r) { ui.status = r.status; draw(); }
        }
    },
};

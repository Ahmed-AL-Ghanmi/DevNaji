// Projects (portfolio): published / draft / archived, categories, trilingual details, image upload,
// preview, search & filters, local import, duplicate-title warning.
import { api } from '../api.js';
import { t, getLang } from '../i18n.js';
import { can, trackRecent, isFavorite, toggleFavorite } from '../state.js';
import {
    esc, $, $$, skeleton, errorBox, empty, toast, openModal, confirmDialog, field, withBusy, errMessage,
    statusBadge, sanitizeURL, debounce, exportCSV,
} from '../ui.js';

const STATUSES = ['published', 'draft', 'archived'];
const CATS = [['web', 'cat_web'], ['app', 'cat_app'], ['sys', 'cat_sys']];

export default {
    async render(root, { param, refreshLive }) {
        const ui = { status: '', cat: '', q: '', view: localStorage.getItem('dn_projects_view') || 'grid' };
        let list = [];

        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_projects'))}</h1><p>${esc(t('p_sub'))}</p></div>
                <div class="actions">
                    <div class="seg"><button data-v="grid"><i class="fa-solid fa-grip"></i> ${esc(t('p_view_grid'))}</button><button data-v="table"><i class="fa-solid fa-table-list"></i> ${esc(t('p_view_table'))}</button></div>
                    <button class="btn" id="csv"><i class="fa-solid fa-file-excel"></i>${esc(t('export_csv'))}</button>
                    ${can.write() && window.portfolioProjects?.length ? `<button class="btn" id="import"><i class="fa-solid fa-file-import"></i>${esc(t('p_import'))}</button>` : ''}
                    ${can.write() ? `<button class="btn btn-primary" id="add"><i class="fa-solid fa-plus"></i>${esc(t('p_add'))}</button>` : ''}
                </div></div>
            <div class="toolbar">
                <div class="seg" id="seg"></div>
                <select class="select" id="cat" style="width:auto" aria-label="${esc(t('p_category'))}"><option value="">${esc(t('p_category'))}: ${esc(t('all'))}</option>${CATS.map(([v, k]) => `<option value="${v}">${esc(t(k))}</option>`).join('')}</select>
                <div class="grow input-icon"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="q" type="search" placeholder="${esc(t('search_in'))}" aria-label="${esc(t('search'))}"></div>
            </div>
            <div id="body">${skeleton(6)}</div>`;
        const body = $('#body', root);
        const titleOf = (p) => (getLang() === 'en' && p.title_en) || (getLang() === 'tr' && p.title_tr) || p.title;

        async function load() {
            try { list = await api.projects(); draw(); } catch (err) { errorBox(body, err, load); }
        }
        const filtered = () => {
            const q = ui.q.toLowerCase();
            return list.filter(p => (!ui.status || p.status === ui.status) && (!ui.cat || String(p.category || '').split(/\s+/).includes(ui.cat))
                && (!q || `${p.title} ${p.title_en || ''} ${p.title_tr || ''} ${p.type || ''} ${(p.technologies || []).join(' ')}`.toLowerCase().includes(q)));
        };

        function draw() {
            $$('[data-v]', root).forEach(b => b.classList.toggle('active', b.dataset.v === ui.view));
            $('#seg', root).innerHTML = [['', t('all'), list.length], ...STATUSES.map(s => [s, t('st_' + s), list.filter(p => p.status === s).length])]
                .map(([v, l, n]) => `<button data-s="${v}" class="${ui.status === v ? 'active' : ''}">${esc(l)}<span class="count">${n}</span></button>`).join('');
            $$('[data-s]', root).forEach(b => b.addEventListener('click', () => { ui.status = b.dataset.s; draw(); }));
            const rows = filtered();
            if (!rows.length) { body.innerHTML = `<section class="card">${empty({ icon: 'fa-briefcase', title: t('p_empty') })}</section>`; return; }
            if (ui.view === 'grid') {
                body.innerHTML = `<div class="pgrid">${rows.map(p => `
                    <article class="card pcard">
                        <div class="p-img">${p.image ? `<img src="${esc(sanitizeURL(p.image, 'images/logo.png'))}" alt="" loading="lazy">` : ''}${statusBadge(p.status)}</div>
                        <div class="p-body"><h4>${esc(titleOf(p))}</h4><div class="t-sub">${esc([p.type, p.year].filter(Boolean).join(' · '))}</div>
                            <div class="tags">${(p.technologies || []).slice(0, 5).map(x => `<span class="tag">${esc(x)}</span>`).join('')}</div></div>
                        <div class="p-foot">
                            ${can.write() ? `<button class="btn btn-sm" data-edit="${p.id}"><i class="fa-solid fa-pen"></i>${esc(t('edit'))}</button>` : `<button class="btn btn-sm" data-edit="${p.id}"><i class="fa-solid fa-eye"></i>${esc(t('view'))}</button>`}
                            ${p.link && p.link !== '#' ? `<a class="btn btn-sm btn-ghost" href="${esc(sanitizeURL(p.link))}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-arrow-up-right-from-square"></i>${esc(t('p_preview'))}</a>` : ''}
                        </div></article>`).join('')}</div>`;
            } else {
                body.innerHTML = `<section class="card"><div class="table-wrap"><table class="table responsive">
                    <thead><tr><th></th><th>${esc(t('title'))}</th><th>${esc(t('status'))}</th><th>${esc(t('p_category'))}</th><th>${esc(t('p_year'))}</th><th>${esc(t('p_sort'))}</th></tr></thead>
                    <tbody>${rows.map(p => `<tr class="clickable" data-edit="${p.id}">
                        <td>${p.image ? `<img class="thumb" src="${esc(sanitizeURL(p.image, 'images/logo.png'))}" alt="" loading="lazy">` : '<span class="thumb" style="display:inline-block"></span>'}</td>
                        <td class="t-main"><div class="t-title">${esc(titleOf(p))}</div><div class="t-sub">${esc(p.type || '')}</div></td>
                        <td data-label="${esc(t('status'))}">${statusBadge(p.status)}</td>
                        <td data-label="${esc(t('p_category'))}">${esc(String(p.category || '').split(/\s+/).filter(Boolean).map(c => t('cat_' + c)).join(', '))}</td>
                        <td data-label="${esc(t('p_year'))}">${esc(p.year || '')}</td>
                        <td data-label="${esc(t('p_sort'))}" class="num">${esc(p.sort_order ?? 0)}</td></tr>`).join('')}</tbody></table></div></section>`;
            }
            $$('[data-edit]', body).forEach(b => b.addEventListener('click', () => openForm(list.find(p => String(p.id) === b.dataset.edit))));
        }

        function openForm(p) {
            const isNew = !p;
            const v = p || { status: 'draft', category: 'web', technologies: [] };
            const ro = !can.write();
            if (p) trackRecent({ type: 'project', id: p.id, title: p.title });
            const cats = String(v.category || '').split(/\s+/);
            const fav = p ? isFavorite('project', p.id) : false;
            const { el, close } = openModal({
                title: isNew ? t('p_add') : t('p_edit'), size: 'wide', submitText: t('save'),
                body: `<div class="form-grid">
                    ${field({ name: 'title', label: t('p_title_ar'), value: v.title || '', required: true, attrs: 'maxlength="200" dir="rtl"' })}
                    ${field({ name: 'status', label: t('status'), type: 'select', value: v.status || 'draft', options: STATUSES.map(s => [s, t('st_' + s)]) })}
                    ${field({ name: 'title_en', label: t('p_title_en'), value: v.title_en || '', attrs: 'maxlength="200" dir="ltr"' })}
                    ${field({ name: 'title_tr', label: t('p_title_tr'), value: v.title_tr || '', attrs: 'maxlength="200" dir="ltr"' })}
                    <div class="field"><label>${esc(t('p_category'))}</label><div style="display:flex;gap:14px;flex-wrap:wrap;padding-top:6px">${CATS.map(([c, k]) => `<label class="check"><input type="checkbox" name="cat_${c}" ${cats.includes(c) ? 'checked' : ''}> ${esc(t(k))}</label>`).join('')}</div></div>
                    ${field({ name: 'type', label: t('p_type'), value: v.type || '', attrs: 'maxlength="100"' })}
                    ${field({ name: 'year', label: t('p_year'), value: v.year || '', attrs: 'maxlength="10" dir="ltr"' })}
                    ${field({ name: 'sort_order', label: t('p_sort'), type: 'number', value: v.sort_order ?? 0, attrs: 'step="1"' })}
                    ${field({ name: 'link', label: t('p_link'), type: 'url', value: v.link && v.link !== '#' ? v.link : '', full: true, attrs: 'dir="ltr" placeholder="https://"' })}
                    ${field({ name: 'technologies', label: t('p_tech'), value: (v.technologies || []).join(', '), full: true, attrs: 'dir="ltr"' })}
                    ${field({ name: 'description', label: t('p_desc_ar'), type: 'textarea', value: v.description || '', full: true, attrs: 'dir="rtl"' })}
                    ${field({ name: 'description_en', label: t('p_desc_en'), type: 'textarea', value: v.description_en || '', attrs: 'dir="ltr"' })}
                    ${field({ name: 'description_tr', label: t('p_desc_tr'), type: 'textarea', value: v.description_tr || '', attrs: 'dir="ltr"' })}
                    <div class="field full"><label>${esc(t('p_image'))}</label>
                        ${ro ? '' : `<div class="dropzone" id="dz" tabindex="0" role="button"><i class="fa-solid fa-cloud-arrow-up" style="font-size:1.4rem"></i><div>${esc(t('p_upload'))}</div><div class="hint">${esc(t('p_upload_hint'))}</div><input type="file" id="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></div>`}
                        <input class="input" name="image" value="${esc(v.image || '')}" placeholder="${esc(t('p_image_path'))}: images/…" dir="ltr" style="margin-top:8px">
                        <span class="hint" id="upState" aria-live="polite"></span>
                        <img class="preview-img" id="prev" alt="" ${v.image ? `src="${esc(sanitizeURL(v.image, 'images/logo.png'))}"` : 'hidden'}></div>
                </div>
                ${!isNew ? `<div class="actions" style="margin-top:14px;border-top:1px solid var(--border);padding-top:12px">
                    <button type="button" class="btn btn-sm btn-ghost" id="fav"><i class="fa-${fav ? 'solid' : 'regular'} fa-star" style="color:var(--warning)"></i>${esc(t(fav ? 'remove_favorite' : 'add_favorite'))}</button>
                    ${v.link && v.link !== '#' ? `<a class="btn btn-sm" href="${esc(sanitizeURL(v.link))}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-arrow-up-right-from-square"></i>${esc(t('p_preview'))}</a>` : ''}
                    ${can.admin() ? `<button type="button" class="btn btn-sm btn-danger" id="del"><i class="fa-solid fa-trash"></i>${esc(t('delete'))}</button>` : ''}</div>` : ''}`,
                onSubmit: ro ? undefined : async (val) => {
                    const category = CATS.map(([c]) => c).filter(c => val['cat_' + c]).join(' ');
                    const payload = {
                        title: val.title, title_en: val.title_en, title_tr: val.title_tr,
                        description: val.description, description_en: val.description_en, description_tr: val.description_tr,
                        category, type: val.type, year: val.year, status: val.status, sort_order: val.sort_order ?? 0,
                        link: val.link || '#', image: val.image,
                        technologies: val.technologies.split(',').map(s => s.trim()).filter(Boolean),
                    };
                    if (isNew) {
                        const dup = list.find(x => x.title.trim().toLowerCase() === payload.title.toLowerCase());
                        if (dup && !(await confirmDialog({ title: t('dup_title'), message: t('dup_project', { name: dup.title }), confirmText: t('create'), danger: false }))) return false;
                        await api.createProject(payload);
                    } else {
                        await api.updateProject(p.id, payload);
                    }
                    toast(t('saved'), 'success');
                    await load();
                    refreshLive();
                },
            });
            const img = el.querySelector('[name=image]');
            const prev = $('#prev', el);
            const state = $('#upState', el);
            const showPrev = (src) => { if (src) { prev.src = sanitizeURL(src, 'images/logo.png'); prev.hidden = false; } else prev.hidden = true; };
            img.addEventListener('input', () => showPrev(img.value.trim()));
            const upload = async (file) => {
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) { state.textContent = '5 MB max'; state.style.color = 'var(--danger)'; return; }
                state.textContent = t('p_uploading'); state.style.color = 'var(--muted)';
                try {
                    const path = await api.uploadImage(file);
                    img.value = path; showPrev(path);
                    state.textContent = `${t('p_uploaded')}: ${path}`; state.style.color = 'var(--success)';
                } catch (err) {
                    state.textContent = errMessage(err); state.style.color = 'var(--danger)';
                }
            };
            const dz = $('#dz', el);
            if (dz) {
                const file = $('#file', el);
                dz.addEventListener('click', () => file.click());
                dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
                file.addEventListener('change', () => upload(file.files?.[0]));
                dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
                dz.addEventListener('dragleave', () => dz.classList.remove('over'));
                dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); upload(e.dataTransfer.files?.[0]); });
            }
            $('#fav', el)?.addEventListener('click', (e) => {
                const on = toggleFavorite({ type: 'project', id: p.id, title: p.title });
                e.currentTarget.innerHTML = `<i class="fa-${on ? 'solid' : 'regular'} fa-star" style="color:var(--warning)"></i>${esc(t(on ? 'remove_favorite' : 'add_favorite'))}`;
            });
            $('#del', el)?.addEventListener('click', async (e) => {
                if (!(await confirmDialog({ message: t('p_delete_confirm', { name: p.title }) }))) return;
                try { await withBusy(e.currentTarget, () => api.deleteProject(p.id), { success: t('deleted') }); close(); await load(); refreshLive(); } catch { /* shown */ }
            });
        }

        async function importLocal(btn) {
            const local = window.portfolioProjects || [];
            const missing = local.filter(lp => !list.some(p => p.title === lp.title));
            if (!missing.length) { toast(t('p_imported', { n: 0 }), 'info'); return; }
            if (!(await confirmDialog({ title: t('p_import'), message: `${t('p_import_confirm')} (${missing.length})`, confirmText: t('p_import'), danger: false }))) return;
            await withBusy(btn, async () => {
                let n = 0;
                for (const lp of missing) {
                    await api.createProject({
                        title: lp.title || '', title_en: lp.title_en || '', title_tr: lp.title_tr || '',
                        description: lp.description || '', description_en: lp.description_en || '', description_tr: lp.description_tr || '',
                        category: lp.category || '', year: lp.year || '', type: lp.type || '', image: lp.image || '',
                        technologies: lp.technologies || [], link: lp.link || '#', status: 'published',
                    });
                    n++;
                }
                toast(t('p_imported', { n }), 'success');
            }).catch(() => {});
            await load();
            refreshLive();
        }

        $$('[data-v]', root).forEach(b => b.addEventListener('click', () => { ui.view = b.dataset.v; localStorage.setItem('dn_projects_view', ui.view); draw(); }));
        $('#cat', root).addEventListener('change', (e) => { ui.cat = e.target.value; draw(); });
        $('#q', root).addEventListener('input', debounce((e) => { ui.q = e.target.value.trim(); draw(); }, 150));
        $('#add', root)?.addEventListener('click', () => openForm());
        $('#import', root)?.addEventListener('click', (e) => importLocal(e.currentTarget));
        $('#csv', root).addEventListener('click', () => exportCSV('projects', [t('p_title_ar'), t('p_title_en'), t('status'), t('p_category'), t('p_type'), t('p_year'), t('p_link'), t('p_tech')],
            filtered().map(p => [p.title, p.title_en, t('st_' + p.status), p.category, p.type, p.year, p.link, (p.technologies || []).join(', ')])));

        await load();
        if (param === 'new' && can.write()) { history.replaceState(null, '', '#/projects'); openForm(); }
        else if (/^\d+$/.test(param)) { history.replaceState(null, '', '#/projects'); const p = list.find(x => String(x.id) === param); if (p) openForm(p); }
    },
};

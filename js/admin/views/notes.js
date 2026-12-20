// Notes & knowledge: folders, favorites, private notes, archive, search, autosave.
import { api } from '../api.js';
import { t } from '../i18n.js';
import { state, can, trackRecent } from '../state.js';
import { esc, $, $$, skeleton, errorBox, toast, confirmDialog, relTime, debounce, errMessage, withBusy } from '../ui.js';

export default {
    async render(root, { param }) {
        const ui = { filter: 'all', q: '', current: null, archived: false };
        let notes = [];
        let saveTimer = null;
        let dirty = false;

        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_notes'))}</h1><p>${esc(t('n_sub'))}</p></div>
                <div class="actions">${can.write() ? `<button class="btn btn-primary" id="newNote"><i class="fa-solid fa-plus"></i>${esc(t('n_add'))}</button>` : ''}</div></div>
            <div id="scratch"></div>
            <section class="card notes-layout">
                <div class="folder-list card-body" id="folders"></div>
                <div style="display:flex;flex-direction:column;min-width:0">
                    <div style="padding:10px;border-bottom:1px solid var(--border)"><div class="input-icon"><i class="fa-solid fa-magnifying-glass"></i><input class="input" type="search" id="nq" placeholder="${esc(t('search_in'))}" aria-label="${esc(t('search'))}"></div></div>
                    <div class="note-list" id="list">${skeleton(5)}</div>
                </div>
                <div class="note-editor-wrap" id="editor"></div>
            </section>`;

        async function load() {
            try {
                notes = await api.notes(ui.archived ? { archived: 1 } : {});
                drawFolders();
                drawList();
                if (ui.current) {
                    const fresh = notes.find(n => n.id === ui.current.id);
                    if (fresh) ui.current = fresh; else { ui.current = null; drawEditor(); }
                }
            } catch (err) {
                errorBox($('#list', root), err, load);
            }
        }

        function drawFolders() {
            const folders = [...new Set(notes.map(n => n.folder).filter(Boolean))].sort();
            const item = (key, icon, label, count) => `<button class="nav-link ${ui.filter === key ? 'active' : ''}" data-f="${esc(key)}"><i class="fa-solid ${icon}"></i><span>${esc(label)}</span><b class="nav-badge soft">${count}</b></button>`;
            $('#folders', root).innerHTML = `
                ${item('all', 'fa-note-sticky', t('n_all'), notes.length)}
                ${item('fav', 'fa-star', t('n_favorites'), notes.filter(n => n.is_favorite).length)}
                ${item('private', 'fa-lock', t('n_private'), notes.filter(n => n.is_private).length)}
                <div class="nav-group-title" style="margin-top:10px">${esc(t('n_folders'))}</div>
                ${folders.map(f => item('folder:' + f, 'fa-folder', f, notes.filter(n => n.folder === f).length)).join('') || '<div class="t-sub" style="padding:4px 10px">—</div>'}
                <div class="menu-sep" style="margin:10px 0"></div>
                <label class="check" style="padding:4px 10px"><input type="checkbox" id="nArch" ${ui.archived ? 'checked' : ''}> ${esc(t('archived'))}</label>`;
            $$('[data-f]', root).forEach(b => b.addEventListener('click', () => { ui.filter = b.dataset.f; drawFolders(); drawList(); }));
            $('#nArch', root).addEventListener('change', (e) => { ui.archived = e.target.checked; ui.current = null; drawEditor(); load(); });
        }

        function visible() {
            const q = ui.q.toLowerCase();
            return notes.filter(n => {
                if (ui.filter === 'fav' && !n.is_favorite) return false;
                if (ui.filter === 'private' && !n.is_private) return false;
                if (ui.filter.startsWith('folder:') && n.folder !== ui.filter.slice(7)) return false;
                return !q || `${n.title} ${n.body || ''} ${n.folder || ''}`.toLowerCase().includes(q);
            });
        }

        function drawList() {
            const list = visible();
            $('#list', root).innerHTML = list.length ? list.map(n => `
                <div class="note-item ${ui.current?.id === n.id ? 'active' : ''}" data-id="${n.id}" tabindex="0" role="button">
                    <h4>${n.is_favorite ? '<i class="fa-solid fa-star" style="color:var(--warning);font-size:.75rem"></i>' : ''}${n.is_private ? '<i class="fa-solid fa-lock" style="color:var(--muted);font-size:.72rem"></i>' : ''}${esc(n.title)}</h4>
                    <p>${esc((n.body || '').slice(0, 160))}</p>
                    <div class="t-sub" style="margin-top:4px">${n.folder ? `<i class="fa-solid fa-folder"></i> ${esc(n.folder)} · ` : ''}${esc(relTime(n.updated_at))}${String(n.user_id) !== String(state.user.id) ? ` · ${esc(n.author || '')}` : ''}</div>
                </div>`).join('') : `<div class="empty"><i class="fa-regular fa-note-sticky"></i><h4>${esc(t('n_empty'))}</h4></div>`;
            $$('.note-item', root).forEach(el => {
                const open = () => select(notes.find(n => String(n.id) === el.dataset.id));
                el.addEventListener('click', open);
                el.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
            });
        }

        const canEdit = (n) => can.write() && (String(n.user_id) === String(state.user.id) || (can.admin() && !n.is_private));

        async function select(n) {
            if (dirty) await flush();
            ui.current = n;
            if (n) trackRecent({ type: 'note', id: n.id, title: n.title });
            drawList();
            drawEditor();
        }

        function drawEditor() {
            const box = $('#editor', root);
            const n = ui.current;
            if (!n) { box.innerHTML = `<div class="empty" style="padding-top:90px"><i class="fa-regular fa-file-lines"></i><h4>${esc(t('n_select'))}</h4></div>`; return; }
            const ed = canEdit(n);
            const mine = String(n.user_id) === String(state.user.id);
            box.innerHTML = `<div class="note-editor">
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                    <span class="save-state" id="saveState">${esc(t('n_saved'))} · ${esc(relTime(n.updated_at))}</span>
                    <span style="flex:1"></span>
                    ${ed ? `<button class="btn btn-sm btn-ghost btn-icon" id="favBtn" title="${esc(t(n.is_favorite ? 'remove_favorite' : 'add_favorite'))}" aria-pressed="${Boolean(n.is_favorite)}"><i class="fa-${n.is_favorite ? 'solid' : 'regular'} fa-star" style="color:var(--warning)"></i></button>
                    <button class="btn btn-sm" id="archBtn"><i class="fa-solid fa-box-archive"></i>${esc(t(n.archived_at ? 'unarchive' : 'archive'))}</button>
                    <button class="btn btn-sm btn-ghost btn-icon" id="delBtn" aria-label="${esc(t('delete'))}"><i class="fa-solid fa-trash" style="color:var(--danger)"></i></button>` : ''}
                </div>
                <input class="input title-input" id="nTitle" value="${esc(n.title)}" maxlength="200" aria-label="${esc(t('title'))}" ${ed ? '' : 'readonly'}>
                <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
                    <div class="input-icon" style="width:200px"><i class="fa-solid fa-folder"></i><input class="input" id="nFolder" list="folderList" value="${esc(n.folder || '')}" placeholder="${esc(t('n_folder'))}" maxlength="80" ${ed ? '' : 'readonly'}></div>
                    <datalist id="folderList">${[...new Set(notes.map(x => x.folder).filter(Boolean))].map(f => `<option value="${esc(f)}">`).join('')}</datalist>
                    ${mine ? `<label class="check"><input type="checkbox" id="nPrivate" ${n.is_private ? 'checked' : ''}> ${esc(t('n_private_label'))}</label>` : `<span class="t-sub"><i class="fa-solid fa-user"></i> ${esc(n.author || '')}</span>`}
                </div>
                ${ed ? '' : `<div class="t-sub"><i class="fa-solid fa-lock"></i> ${esc(t('n_readonly'))}</div>`}
                <textarea class="textarea body-input" id="nBody" placeholder="${esc(t('n_body'))}" aria-label="${esc(t('n_body'))}" ${ed ? '' : 'readonly'}>${esc(n.body || '')}</textarea>
            </div>`;
            if (!ed) return;
            const mark = () => { dirty = true; $('#saveState', root).textContent = t('n_unsaved'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 900); };
            ['#nTitle', '#nFolder', '#nBody'].forEach(s => $(s, root).addEventListener('input', mark));
            $('#nPrivate', root)?.addEventListener('change', mark);
            $('#favBtn', root).addEventListener('click', async () => {
                try { await api.updateNote(n.id, { is_favorite: !n.is_favorite }); await load(); drawEditor(); } catch (err) { toast(errMessage(err), 'error'); }
            });
            $('#archBtn', root).addEventListener('click', async (e) => {
                await withBusy(e.currentTarget, async () => { await flush(); await api.updateNote(n.id, { archived: !n.archived_at }); }, { success: t('updated') }).catch(() => {});
                ui.current = null;
                drawEditor();
                load();
            });
            $('#delBtn', root).addEventListener('click', async () => {
                if (!(await confirmDialog({ message: t('n_delete_confirm', { name: n.title }) }))) return;
                try { clearTimeout(saveTimer); dirty = false; await api.deleteNote(n.id); toast(t('deleted'), 'success'); ui.current = null; drawEditor(); load(); } catch (err) { toast(errMessage(err), 'error'); }
            });
        }

        async function flush() {
            clearTimeout(saveTimer);
            if (!dirty || !ui.current) return;
            const n = ui.current;
            const title = $('#nTitle', root)?.value.trim() || t('n_untitled');
            const payload = { title, body: $('#nBody', root)?.value ?? n.body, folder: $('#nFolder', root)?.value.trim() || null };
            const priv = $('#nPrivate', root);
            if (priv) payload.is_private = priv.checked;
            dirty = false;
            try {
                const saved = await api.updateNote(n.id, payload);
                Object.assign(n, saved);
                const st = $('#saveState', root);
                if (st && ui.current?.id === n.id) st.textContent = `${t('n_saved')} · ${relTime(saved.updated_at || new Date())}`;
                const idx = notes.findIndex(x => x.id === n.id);
                if (idx >= 0) notes[idx] = n;
                drawList();
                drawFolders();
            } catch (err) {
                dirty = true;
                toast(errMessage(err), 'error');
                const st = $('#saveState', root);
                if (st) st.textContent = t('n_unsaved');
            }
        }

        async function create(extra = {}) {
            try {
                const folder = ui.filter.startsWith('folder:') ? ui.filter.slice(7) : null;
                const n = await api.createNote({ title: t('n_untitled'), body: '', folder, is_private: ui.filter === 'private', ...extra });
                ui.archived = false;
                await load();
                await select(notes.find(x => x.id === n.id) || n);
                $('#nTitle', root)?.select();
            } catch (err) { toast(errMessage(err), 'error'); }
        }

        // Legacy scratchpad (settings.admin_scratchpad) — offered as a one-click import, never deleted.
        async function checkScratchpad() {
            if (!can.write()) return;
            try {
                const s = await api.settings();
                const text = String(s.admin_scratchpad || '').trim();
                if (!text || notes.some(n => n.body === text)) return;
                $('#scratch', root).innerHTML = `<div class="bulkbar" style="justify-content:space-between"><span><i class="fa-solid fa-clipboard"></i> ${esc(t('n_scratchpad'))}: <span class="t-sub">${esc(text.slice(0, 90))}${text.length > 90 ? '…' : ''}</span></span>
                    <button class="btn btn-sm btn-primary" id="impScratch">${esc(t('n_scratchpad_import'))}</button></div>`;
                $('#impScratch', root).addEventListener('click', async () => { await create({ title: t('n_scratchpad'), body: text, is_private: true }); $('#scratch', root).innerHTML = ''; });
            } catch { /* settings optional */ }
        }

        $('#nq', root).addEventListener('input', debounce((e) => { ui.q = e.target.value.trim(); drawList(); }, 120));
        $('#newNote', root)?.addEventListener('click', () => create());
        const onLeave = () => { if (dirty) flush(); };
        window.addEventListener('beforeunload', onLeave);

        drawEditor();
        await load();
        checkScratchpad();
        if (param === 'new' && can.write()) { history.replaceState(null, '', '#/notes'); create(); }
        else if (/^\d+$/.test(param)) {
            history.replaceState(null, '', '#/notes');
            const n = notes.find(x => String(x.id) === param);
            if (n) select(n); else toast(t('no_results'), 'info');
        }
        return () => { window.removeEventListener('beforeunload', onLeave); if (dirty) flush(); };
    },
};

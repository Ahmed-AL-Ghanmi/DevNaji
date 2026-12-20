// Tasks: kanban (drag & drop) + list, filters, bulk actions, templates, CSV export.
import { api } from '../api.js';
import { t } from '../i18n.js';
import { state, can } from '../state.js';
import {
    esc, $, $$, skeleton, errorBox, empty, toast, openModal, confirmDialog, field, withBusy, errMessage,
    priorityBadge, statusBadge, dueInfo, dateOnly, todayStr, exportCSV, selection, initials, debounce,
} from '../ui.js';

const STATUSES = ['todo', 'in_progress', 'review', 'done'];
const PRIORITIES = ['urgent', 'high', 'medium', 'low'];
const PR_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };

export default {
    async render(root, { param, refreshLive }) {
        const ui = { view: localStorage.getItem('dn_tasks_view') || 'board', q: '', priority: '', assignee: '', project: '', archived: false };
        let tasks = [];
        let projects = [];
        const sel = selection(() => drawBulk());

        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_tasks'))}</h1><p>${esc(t('t_sub'))}</p></div>
                <div class="actions">
                    <div class="seg" role="tablist"><button data-view="board">${esc(t('t_board'))}</button><button data-view="list">${esc(t('t_list'))}</button></div>
                    <button class="btn" id="tplBtn"><i class="fa-solid fa-layer-group"></i>${esc(t('t_templates'))}</button>
                    <button class="btn" id="csvBtn"><i class="fa-solid fa-file-excel"></i>${esc(t('export_csv'))}</button>
                    ${can.write() ? `<button class="btn btn-primary" id="addBtn"><i class="fa-solid fa-plus"></i>${esc(t('t_add'))}</button>` : ''}
                </div></div>
            <div class="toolbar">
                <div class="grow input-icon"><i class="fa-solid fa-magnifying-glass"></i><input class="input" type="search" id="q" placeholder="${esc(t('search_in'))}" aria-label="${esc(t('search'))}"></div>
                <select class="select" id="fPriority" style="width:auto" aria-label="${esc(t('priority'))}"><option value="">${esc(t('priority'))}: ${esc(t('all'))}</option>${PRIORITIES.map(p => `<option value="${p}">${esc(t('pr_' + p))}</option>`).join('')}</select>
                <select class="select" id="fAssignee" style="width:auto" aria-label="${esc(t('t_assignee'))}"><option value="">${esc(t('t_assignee'))}: ${esc(t('all'))}</option><option value="me">${esc(t('t_mine'))}</option><option value="none">${esc(t('t_unassigned'))}</option>${state.users.map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select>
                <select class="select" id="fProject" style="width:auto" aria-label="${esc(t('m_projects'))}"><option value="">${esc(t('m_projects'))}: ${esc(t('all'))}</option></select>
                <label class="check"><input type="checkbox" id="fArchived"> ${esc(t('show_archived'))}</label>
            </div>
            <div id="bulk"></div>
            <div id="body">${skeleton(6)}</div>`;

        const body = $('#body', root);
        const syncSeg = () => $$('[data-view]', root).forEach(b => b.classList.toggle('active', b.dataset.view === ui.view));
        syncSeg();

        async function load() {
            try {
                [tasks, projects] = await Promise.all([api.tasks(ui.archived), projects.length ? projects : api.projects()]);
                const fp = $('#fProject', root);
                if (fp.options.length === 1) fp.insertAdjacentHTML('beforeend', `<option value="none">${esc(t('t_no_project'))}</option>` + projects.map(p => `<option value="${p.id}">${esc(p.title)}</option>`).join(''));
                draw();
            } catch (err) {
                errorBox(body, err, load);
            }
        }

        function filtered() {
            const q = ui.q.toLowerCase();
            return tasks.filter(x => {
                if (q && !`${x.title} ${x.description || ''} ${x.project_title || ''}`.toLowerCase().includes(q)) return false;
                if (ui.priority && x.priority !== ui.priority) return false;
                if (ui.assignee === 'me' && String(x.assignee_id) !== String(state.user.id)) return false;
                if (ui.assignee === 'none' && x.assignee_id) return false;
                if (ui.assignee && !['me', 'none'].includes(ui.assignee) && String(x.assignee_id) !== ui.assignee) return false;
                if (ui.project === 'none' && x.project_id) return false;
                if (ui.project && ui.project !== 'none' && String(x.project_id) !== ui.project) return false;
                return true;
            });
        }

        function cardHTML(x) {
            const due = x.status === 'done' ? { label: dateOnly(x.due_date) ? dueInfo(x.due_date).label.replace(t('overdue') + ' · ', '') : '', cls: '' } : dueInfo(x.due_date);
            return `<article class="kcard ${sel.has(x.id) ? 'selected' : ''}" draggable="${can.write() && !x.archived_at}" data-id="${x.id}" tabindex="0" aria-label="${esc(x.title)}">
                <div style="display:flex;gap:8px;align-items:flex-start">
                    ${can.write() ? `<input type="checkbox" class="pick" data-id="${x.id}" ${sel.has(x.id) ? 'checked' : ''} aria-label="select" style="margin-top:3px;accent-color:var(--brand)">` : ''}
                    <div class="k-title" style="flex:1">${esc(x.title)}</div>
                </div>
                <div class="k-meta">${priorityBadge(x.priority)}${x.project_title ? `<span class="tag"><i class="fa-solid fa-briefcase"></i> ${esc(x.project_title)}</span>` : ''}${x.archived_at ? `<span class="badge">${esc(t('st_archived'))}</span>` : ''}</div>
                ${x.progress > 0 && x.status !== 'done' ? `<div class="progress" style="margin-top:8px" title="${x.progress}%"><span style="width:${x.progress}%"></span></div>` : ''}
                <div class="k-foot"><span class="t-sub ${due.cls}"><i class="fa-regular fa-calendar"></i> ${esc(due.label || t('no_date'))}</span>
                    ${x.assignee_name ? `<span class="avatar" style="width:24px;height:24px;flex-basis:24px;font-size:.62rem" title="${esc(x.assignee_name)}">${esc(initials(x.assignee_name))}</span>` : ''}</div>
            </article>`;
        }

        function draw() {
            const list = filtered();
            if (ui.view === 'board') {
                body.innerHTML = `<div class="kanban">${STATUSES.map(s => {
                    const col = list.filter(x => x.status === s).sort((a, b) => (a.sort_order - b.sort_order) || (PR_RANK[a.priority] - PR_RANK[b.priority]));
                    return `<section class="kcol"><div class="kcol-head"><span>${statusBadge(s)}</span><span class="t-sub num">${col.length}</span></div>
                        <div class="kcol-body" data-status="${s}">${col.map(cardHTML).join('') || `<div class="t-sub" style="text-align:center;padding:18px 6px">${esc(t('t_empty_col'))}</div>`}</div></section>`;
                }).join('')}</div>`;
                bindBoard();
            } else {
                body.innerHTML = list.length ? `<div class="card"><div class="table-wrap"><table class="table responsive">
                    <thead><tr>${can.write() ? `<th class="w-check"><input type="checkbox" id="pickAll" aria-label="select all"></th>` : ''}<th>${esc(t('title'))}</th><th>${esc(t('status'))}</th><th>${esc(t('priority'))}</th><th>${esc(t('t_due'))}</th><th>${esc(t('t_assignee'))}</th><th>${esc(t('t_progress'))}</th></tr></thead>
                    <tbody>${list.sort((a, b) => (dateOnly(a.due_date) || '9999').localeCompare(dateOnly(b.due_date) || '9999') || PR_RANK[a.priority] - PR_RANK[b.priority]).map(x => {
                        const due = dueInfo(x.due_date);
                        return `<tr class="clickable" data-id="${x.id}">
                            ${can.write() ? `<td class="w-check"><input type="checkbox" class="pick" data-id="${x.id}" ${sel.has(x.id) ? 'checked' : ''} aria-label="select"></td>` : ''}
                            <td class="t-main"><div class="t-title">${esc(x.title)}</div><div class="t-sub">${esc(x.project_title || t('t_no_project'))}</div></td>
                            <td data-label="${esc(t('status'))}">${statusBadge(x.status)}</td>
                            <td data-label="${esc(t('priority'))}">${priorityBadge(x.priority)}</td>
                            <td data-label="${esc(t('t_due'))}" class="${x.status === 'done' ? '' : due.cls}">${esc(due.label)}</td>
                            <td data-label="${esc(t('t_assignee'))}">${esc(x.assignee_name || t('t_unassigned'))}</td>
                            <td data-label="${esc(t('t_progress'))}" style="min-width:110px"><div class="progress"><span style="width:${x.progress}%"></span></div><span class="t-sub num">${x.progress}%</span></td></tr>`;
                    }).join('')}</tbody></table></div></div>` : empty({ icon: 'fa-list-check', title: t('no_results') });
                $$('tbody tr', body).forEach(tr => tr.addEventListener('click', (e) => { if (!e.target.closest('.pick')) openTask(tasks.find(x => String(x.id) === tr.dataset.id)); }));
                $('#pickAll', body)?.addEventListener('change', (e) => { list.forEach(x => sel.toggle(x.id, e.target.checked)); draw(); });
            }
            $$('.pick', body).forEach(cb => {
                cb.addEventListener('click', (e) => e.stopPropagation());
                cb.addEventListener('change', () => { sel.toggle(cb.dataset.id, cb.checked); cb.closest('.kcard')?.classList.toggle('selected', cb.checked); });
            });
        }

        function bindBoard() {
            let dragId = null;
            $$('.kcard', body).forEach(c => {
                c.addEventListener('click', (e) => { if (!e.target.closest('.pick')) openTask(tasks.find(x => String(x.id) === c.dataset.id)); });
                c.addEventListener('keydown', (e) => { if (e.key === 'Enter') openTask(tasks.find(x => String(x.id) === c.dataset.id)); });
                c.addEventListener('dragstart', (e) => { dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); });
                c.addEventListener('dragend', () => { c.classList.remove('dragging'); $$('.kcol-body', body).forEach(z => z.classList.remove('drop')); });
            });
            $$('.kcol-body', body).forEach(zone => {
                zone.addEventListener('dragover', (e) => {
                    if (!dragId) return;
                    e.preventDefault();
                    zone.classList.add('drop');
                    const dragging = $(`.kcard[data-id="${dragId}"]`, body);
                    const after = [...zone.querySelectorAll('.kcard:not(.dragging)')].find(el => e.clientY < el.getBoundingClientRect().top + el.offsetHeight / 2);
                    zone.querySelector(':scope > .t-sub')?.remove();
                    if (after) zone.insertBefore(dragging, after); else zone.appendChild(dragging);
                });
                zone.addEventListener('dragleave', (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('drop'); });
                zone.addEventListener('drop', async (e) => {
                    e.preventDefault();
                    zone.classList.remove('drop');
                    if (!dragId) return;
                    const moved = tasks.find(x => String(x.id) === dragId);
                    const from = moved.status;
                    const to = zone.dataset.status;
                    dragId = null;
                    // New order for every card in the affected columns
                    const items = [];
                    new Set([from, to]).forEach(s => {
                        $$(`.kcol-body[data-status="${s}"] .kcard`, body).forEach((el, i) => items.push({ id: Number(el.dataset.id), status: s, sort_order: i }));
                    });
                    try {
                        await api.reorderTasks(items);
                        items.forEach(it => { const x = tasks.find(k => k.id === it.id); if (x) { x.status = it.status; x.sort_order = it.sort_order; if (it.status === 'done') x.progress = 100; } });
                        if (from !== to) toast(`${t('t_moved')}: ${t('st_' + to)}`, 'success');
                        draw();
                        refreshLive();
                    } catch (err) {
                        toast(errMessage(err), 'error');
                        load();
                    }
                });
            });
        }

        function drawBulk() {
            const box = $('#bulk', root);
            const n = sel.set.size;
            if (!n) { box.innerHTML = ''; return; }
            box.innerHTML = `<div class="bulkbar" role="region" aria-label="bulk">
                <span>${esc(t('selected', { n }))}</span>
                <select class="select" id="bStatus" style="width:auto;height:32px"><option value="">${esc(t('bulk_status'))}…</option>${STATUSES.map(s => `<option value="${s}">${esc(t('st_' + s))}</option>`).join('')}</select>
                <button class="btn btn-sm" data-b="${ui.archived ? 'unarchive' : 'archive'}"><i class="fa-solid fa-box-archive"></i>${esc(t(ui.archived ? 'unarchive' : 'archive'))}</button>
                ${can.admin() ? `<button class="btn btn-sm btn-danger" data-b="delete"><i class="fa-solid fa-trash"></i>${esc(t('delete'))}</button>` : ''}
                <button class="btn btn-sm btn-ghost" data-b="clear">${esc(t('clear_selection'))}</button></div>`;
            const run = async (payload, btn) => {
                try {
                    const r = await withBusy(btn, () => api.bulkTasks({ ids: sel.ids(), ...payload }));
                    toast(`${t('updated')} (${r.affected})`, 'success');
                    sel.clear();
                    await load();
                    refreshLive();
                } catch { /* toast shown */ }
            };
            $('#bStatus', box).addEventListener('change', (e) => { if (e.target.value) run({ action: 'status', status: e.target.value }); });
            $$('[data-b]', box).forEach(b => b.addEventListener('click', async () => {
                const a = b.dataset.b;
                if (a === 'clear') { sel.clear(); draw(); return; }
                if (a === 'delete' && !(await confirmDialog({ message: `${t('selected', { n })}. ${t('cannot_undo')}` }))) return;
                run({ action: a }, b);
            }));
        }

        function openTask(task) {
            const isNew = !task;
            const x = task || { status: 'todo', priority: 'medium', progress: 0 };
            const ro = !can.write();
            const { el, close } = openModal({
                title: isNew ? t('t_add') : t('t_edit'), drawer: !isNew,
                submitText: t('save'),
                body: `<div class="form-grid">
                    ${field({ name: 'title', label: t('title'), value: x.title || '', required: true, full: true, attrs: `maxlength="200" ${ro ? 'readonly' : ''}` })}
                    ${field({ name: 'description', label: t('description'), type: 'textarea', value: x.description || '', full: true, attrs: ro ? 'readonly' : '' })}
                    ${field({ name: 'status', label: t('status'), type: 'select', value: x.status, options: STATUSES.map(s => [s, t('st_' + s)]) })}
                    ${field({ name: 'priority', label: t('priority'), type: 'select', value: x.priority, options: PRIORITIES.map(p => [p, t('pr_' + p)]) })}
                    ${field({ name: 'due_date', label: t('t_due'), type: 'date', value: dateOnly(x.due_date) })}
                    ${field({ name: 'assignee_id', label: t('t_assignee'), type: 'select', value: x.assignee_id || '', options: [['', t('t_unassigned')], ...state.users.map(u => [u.id, `${u.name} · ${t('role_' + u.role)}`])] })}
                    ${field({ name: 'project_id', label: t('t_project'), type: 'select', value: x.project_id || '', options: [['', t('t_no_project')], ...projects.map(p => [p.id, p.title])], full: true })}
                    <div class="field full"><label>${esc(t('t_progress'))}: <b id="pv">${x.progress || 0}%</b></label><input type="range" name="progress" min="0" max="100" step="5" value="${x.progress || 0}" ${ro ? 'disabled' : ''}></div>
                    ${!isNew ? `<div class="full t-sub">${esc(t('created'))}: ${esc(new Date(x.created_at).toLocaleString())}</div>` : ''}
                </div>
                ${!isNew && can.write() ? `<div class="actions" style="margin-top:16px;border-top:1px solid var(--border);padding-top:14px">
                    <button type="button" class="btn btn-sm" data-act="${x.archived_at ? 'unarchive' : 'archive'}"><i class="fa-solid fa-box-archive"></i>${esc(t(x.archived_at ? 'unarchive' : 'archive'))}</button>
                    ${can.admin() ? `<button type="button" class="btn btn-sm btn-danger" data-act="delete"><i class="fa-solid fa-trash"></i>${esc(t('delete'))}</button>` : ''}</div>` : ''}`,
                onSubmit: ro ? undefined : async (v) => {
                    const payload = { ...v, progress: Number(el.querySelector('[name=progress]').value), project_id: v.project_id || null, assignee_id: v.assignee_id || null, due_date: v.due_date || null };
                    if (isNew) await api.createTask(payload); else await api.updateTask(x.id, payload);
                    toast(t('saved'), 'success');
                    await load();
                    refreshLive();
                },
            });
            const range = el.querySelector('[name=progress]');
            range?.addEventListener('input', () => { $('#pv', el).textContent = `${range.value}%`; });
            el.querySelector('[name=status]')?.addEventListener('change', (e) => { if (e.target.value === 'done') { range.value = 100; $('#pv', el).textContent = '100%'; } });
            $$('[data-act]', el).forEach(b => b.addEventListener('click', async () => {
                const a = b.dataset.act;
                if (a === 'delete') {
                    if (!(await confirmDialog({ message: t('t_delete_confirm', { name: x.title }) }))) return;
                    await withBusy(b, () => api.deleteTask(x.id), { success: t('deleted') }).catch(() => {});
                } else {
                    await withBusy(b, () => api.updateTask(x.id, { archived: a === 'archive' }), { success: t('updated') }).catch(() => {});
                }
                close();
                await load();
                refreshLive();
            }));
        }

        // ---------- templates ----------
        async function openTemplates() {
            let list = [];
            try { list = await api.templates(); } catch (err) { toast(errMessage(err), 'error'); return; }
            const { el, close } = openModal({
                title: t('t_templates'), size: 'wide',
                body: `<div class="grid grid-2">
                    <div><h4 style="margin-top:0">${esc(t('t_apply_template'))}</h4>${list.length ? `<ul class="list">${list.map(tp => `
                        <li class="list-item"><span class="li-icon"><i class="fa-solid fa-layer-group"></i></span>
                        <div class="li-main"><div class="li-title">${esc(tp.name)}</div><div class="li-sub">${tp.items.map(i => esc(i.title)).join(' · ')}</div></div>
                        <div class="actions">${can.write() ? `<button class="btn btn-sm btn-primary" data-apply="${tp.id}">${esc(t('t_apply'))}</button>` : ''}
                        ${can.admin() ? `<button class="btn btn-sm btn-ghost btn-icon" data-del="${tp.id}" aria-label="${esc(t('delete'))}"><i class="fa-solid fa-trash"></i></button>` : ''}</div></li>`).join('')}</ul>` : `<p class="t-sub">${esc(t('t_no_templates'))}</p>`}</div>
                    ${can.write() ? `<form id="tplForm" novalidate><h4 style="margin-top:0">${esc(t('t_new_template'))}</h4><div class="stack" style="gap:12px">
                        ${field({ name: 'name', label: t('t_template_name'), required: true, attrs: 'maxlength="120"' })}
                        ${field({ name: 'items', label: t('t_template_items'), type: 'textarea', required: true, rows: 7, placeholder: 'Domain & hosting|0\nDesign mockups|3\nLaunch|14' })}
                        <button class="btn btn-primary" type="submit"><i class="fa-solid fa-plus"></i>${esc(t('create'))}</button></div></form>` : ''}
                </div>`,
            });
            $('#tplForm', el)?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                const name = f.name.value.trim();
                const items = f.items.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
                    const [title, days] = l.split('|');
                    return { title: title.trim(), offset_days: Number.parseInt(days, 10) || 0 };
                });
                if (!name || !items.length) { f.name.classList.toggle('invalid', !name); f.items.classList.toggle('invalid', !items.length); return; }
                await withBusy(f.querySelector('[type=submit]'), () => api.createTemplate({ name, items }), { success: t('saved') }).catch(() => {});
                close();
                openTemplates();
            });
            $$('[data-apply]', el).forEach(b => b.addEventListener('click', () => {
                const tp = list.find(x => String(x.id) === b.dataset.apply);
                close();
                openModal({
                    title: `${t('t_apply_template')}: ${tp.name}`, size: 'narrow', submitText: t('t_apply'),
                    body: `<div class="stack">${field({ name: 'start_date', label: t('t_start_date'), type: 'date', value: todayStr(), required: true })}
                        ${field({ name: 'project_id', label: t('t_project'), type: 'select', options: [['', t('t_no_project')], ...projects.map(p => [p.id, p.title])] })}
                        ${field({ name: 'assignee_id', label: t('t_assignee'), type: 'select', options: [['', t('t_unassigned')], ...state.users.map(u => [u.id, u.name])] })}</div>`,
                    onSubmit: async (v) => {
                        const r = await api.applyTemplate(tp.id, { start_date: v.start_date, project_id: v.project_id || null, assignee_id: v.assignee_id || null });
                        toast(t('t_applied', { n: r.created }), 'success');
                        await load();
                        refreshLive();
                    },
                });
            }));
            $$('[data-del]', el).forEach(b => b.addEventListener('click', async () => {
                if (!(await confirmDialog())) return;
                await withBusy(b, () => api.deleteTemplate(b.dataset.del), { success: t('deleted') }).catch(() => {});
                close();
                openTemplates();
            }));
        }

        // ---------- wiring ----------
        $$('[data-view]', root).forEach(b => b.addEventListener('click', () => { ui.view = b.dataset.view; localStorage.setItem('dn_tasks_view', ui.view); syncSeg(); draw(); }));
        $('#q', root).addEventListener('input', debounce((e) => { ui.q = e.target.value.trim(); draw(); }, 150));
        $('#fPriority', root).addEventListener('change', (e) => { ui.priority = e.target.value; draw(); });
        $('#fAssignee', root).addEventListener('change', (e) => { ui.assignee = e.target.value; draw(); });
        $('#fProject', root).addEventListener('change', (e) => { ui.project = e.target.value; draw(); });
        $('#fArchived', root).addEventListener('change', (e) => { ui.archived = e.target.checked; sel.clear(); body.innerHTML = skeleton(6); load(); });
        $('#addBtn', root)?.addEventListener('click', () => openTask(null));
        $('#tplBtn', root).addEventListener('click', openTemplates);
        $('#csvBtn', root).addEventListener('click', () => exportCSV('tasks',
            [t('title'), t('status'), t('priority'), t('t_due'), t('t_assignee'), t('m_projects'), t('t_progress'), t('description')],
            filtered().map(x => [x.title, t('st_' + x.status), t('pr_' + x.priority), dateOnly(x.due_date), x.assignee_name || '', x.project_title || '', `${x.progress}%`, x.description || ''])));

        await load();
        if (param === 'new' && can.write()) { history.replaceState(null, '', '#/tasks'); openTask(null); }
        else if (/^\d+$/.test(param)) {
            let task = tasks.find(x => String(x.id) === param);
            if (!task) { ui.archived = true; $('#fArchived', root).checked = true; await load(); task = tasks.find(x => String(x.id) === param); }
            history.replaceState(null, '', '#/tasks');
            if (task) openTask(task); else toast(t('no_results'), 'info');
        }
    },
};

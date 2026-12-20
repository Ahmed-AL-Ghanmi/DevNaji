// Calendar: month grid + agenda. Own events (with recurrence) merged with task deadlines,
// inquiry follow-ups and quotation expiry from /admin/calendar.
import { api } from '../api.js';
import { t, getLocale, getLang } from '../i18n.js';
import { can } from '../state.js';
import { esc, $, $$, skeleton, errorBox, toast, openModal, confirmDialog, field, withBusy, todayStr, addDays, dateOnly, wallClock, fmtDay, statusBadge } from '../ui.js';

const TYPES = ['meeting', 'appointment', 'reminder', 'deadline'];
const REC = ['none', 'daily', 'weekly', 'monthly'];
const SOURCE_ICON = { event: 'fa-calendar-day', task: 'fa-list-check', follow_up: 'fa-phone', quotation: 'fa-file-invoice' };

export default {
    async render(root, { param, navigate, refreshLive }) {
        const today = todayStr();
        const ui = { cursor: today.slice(0, 7), mode: 'month', selected: today };
        let items = [];
        let clients = null;
        const weekStart = getLang() === 'ar' ? 6 : 1; // Saturday for Arabic, Monday otherwise

        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_calendar'))}</h1><p>${esc(t('cal_sub'))}</p></div>
                <div class="actions">
                    <div class="seg"><button data-mode="month">${esc(t('cal_month'))}</button><button data-mode="agenda">${esc(t('cal_agenda'))}</button></div>
                    ${can.write() ? `<button class="btn btn-primary" id="addEv"><i class="fa-solid fa-plus"></i>${esc(t('cal_add'))}</button>` : ''}
                </div></div>
            <div class="grid grid-main">
                <section class="card"><div class="card-head">
                    <div class="actions"><button class="btn btn-sm btn-icon" id="prev" aria-label="prev"><i class="fa-solid fa-chevron-${document.documentElement.dir === 'rtl' ? 'right' : 'left'}"></i></button>
                    <button class="btn btn-sm" id="todayBtn">${esc(t('today'))}</button>
                    <button class="btn btn-sm btn-icon" id="next" aria-label="next"><i class="fa-solid fa-chevron-${document.documentElement.dir === 'rtl' ? 'left' : 'right'}"></i></button></div>
                    <h3 id="calTitle"></h3></div>
                    <div id="calBody">${skeleton(6)}</div></section>
                <section class="card"><div class="card-head"><h3><i class="fa-regular fa-calendar"></i><span id="dayTitle"></span></h3></div><div class="card-body" id="dayList"></div></section>
            </div>`;

        const range = () => {
            if (ui.mode === 'agenda') return [today, addDays(today, 45)];
            const [y, m] = ui.cursor.split('-').map(Number);
            const first = new Date(y, m - 1, 1);
            const offset = (first.getDay() - weekStart + 7) % 7;
            const start = todayStr(new Date(y, m - 1, 1 - offset));
            return [start, addDays(start, 41)];
        };

        async function load() {
            const [from, to] = range();
            try {
                items = await api.calendar(from, to);
                draw();
            } catch (err) {
                errorBox($('#calBody', root), err, load);
            }
        }

        const dayOf = (it) => (it.source === 'event' ? wallClock(it.start).date : dateOnly(it.start));
        const sorted = (list) => list.slice().sort((a, b) => (dayOf(a) + (a.all_day ? '' : wallClock(a.start).time)).localeCompare(dayOf(b) + (b.all_day ? '' : wallClock(b.start).time)));

        function itemLine(it) {
            const time = it.source === 'event' && !it.all_day ? wallClock(it.start).time : '';
            const label = it.source === 'event' ? t('ev_' + it.type) : t('cal_source_' + it.source);
            return `<li class="list-item clickable" data-src="${it.source}" data-id="${it.id}" data-day="${dayOf(it)}" tabindex="0" role="button">
                <span class="li-icon"><i class="fa-solid ${SOURCE_ICON[it.source]}"></i></span>
                <div class="li-main"><div class="li-title" style="${it.status === 'done' ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(it.title)}</div>
                <div class="li-sub">${esc(label)}${time ? ` · <span class="ltr">${esc(time)}</span>` : ''}${it.recurrence && it.recurrence !== 'none' ? ` · <i class="fa-solid fa-repeat"></i> ${esc(t('rec_' + it.recurrence))}` : ''}${it.context ? ` · ${esc(it.context)}` : ''}</div></div>
                ${it.status && it.source !== 'event' ? statusBadge(it.status) : ''}</li>`;
        }

        function draw() {
            $$('[data-mode]', root).forEach(b => b.classList.toggle('active', b.dataset.mode === ui.mode));
            const [y, m] = ui.cursor.split('-').map(Number);
            $('#calTitle', root).textContent = ui.mode === 'month'
                ? new Date(y, m - 1, 1).toLocaleDateString(getLocale(), { month: 'long', year: 'numeric' })
                : `${fmtDay(today)} → ${fmtDay(addDays(today, 45))}`;
            $('#prev', root).hidden = $('#next', root).hidden = ui.mode === 'agenda';
            const body = $('#calBody', root);
            if (ui.mode === 'month') {
                const [start] = range();
                const dows = Array.from({ length: 7 }, (_, i) => {
                    const d = new Date(2024, 0, 7 + ((weekStart + i) % 7)); // 2024-01-07 is a Sunday
                    return d.toLocaleDateString(getLocale(), { weekday: 'short' });
                });
                let cells = '';
                for (let i = 0; i < 42; i++) {
                    const ds = addDays(start, i);
                    const dayItems = sorted(items.filter(it => dayOf(it) === ds));
                    cells += `<div class="cal-cell ${ds.slice(0, 7) !== ui.cursor ? 'out' : ''} ${ds === today ? 'today' : ''}" data-day="${ds}" tabindex="0" role="button" aria-label="${esc(fmtDay(ds))}" ${ds === ui.selected ? 'style="box-shadow:inset 0 0 0 2px var(--brand)"' : ''}>
                        <span class="cal-day">${Number(ds.slice(8))}</span>
                        ${dayItems.slice(0, 3).map(it => `<span class="cal-ev t-${it.type} ${it.status === 'done' ? 'done' : ''}" title="${esc(it.title)}">${esc(it.title)}</span>`).join('')}
                        ${dayItems.length > 3 ? `<span class="cal-more">+${dayItems.length - 3}</span>` : ''}</div>`;
                }
                body.innerHTML = `<div class="cal-grid">${dows.map(d => `<div class="cal-dow">${esc(d)}</div>`).join('')}${cells}</div>`;
                $$('.cal-cell', body).forEach(c => {
                    const pick = () => { ui.selected = c.dataset.day; draw(); };
                    c.addEventListener('click', pick);
                    c.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(); });
                    c.addEventListener('dblclick', () => { if (can.write()) openEvent(null, c.dataset.day); });
                });
                drawDay();
            } else {
                const list = sorted(items);
                const byDay = {};
                list.forEach(it => {
                    const dk = dayOf(it);
                    if (!byDay[dk]) byDay[dk] = [];
                    byDay[dk].push(it);
                });
                body.innerHTML = `<div class="card-body agenda">${Object.keys(byDay).length ? Object.entries(byDay).map(([ds, arr]) => `
                    <h4 style="margin:14px 0 4px;${ds === today ? 'color:var(--brand-strong)' : ''}">${esc(fmtDay(ds, { weekday: 'long', day: 'numeric', month: 'long' }))}</h4>
                    <ul class="list">${arr.map(itemLine).join('')}</ul>`).join('') : `<div class="empty"><i class="fa-regular fa-calendar"></i><h4>${esc(t('cal_empty_day'))}</h4></div>`}</div>`;
                bindItems(body);
                drawDay();
            }
        }

        function drawDay() {
            $('#dayTitle', root).textContent = fmtDay(ui.selected, { weekday: 'long', day: 'numeric', month: 'long' });
            const list = sorted(items.filter(it => dayOf(it) === ui.selected));
            const box = $('#dayList', root);
            box.innerHTML = (list.length ? `<ul class="list">${list.map(itemLine).join('')}</ul>` : `<div class="empty" style="padding:24px"><i class="fa-regular fa-calendar"></i><div>${esc(t('cal_empty_day'))}</div></div>`) +
                (can.write() ? `<button class="btn btn-block" id="addDay" style="margin-top:10px"><i class="fa-solid fa-plus"></i>${esc(t('cal_add'))}</button>` : '');
            bindItems(box);
            $('#addDay', box)?.addEventListener('click', () => openEvent(null, ui.selected));
        }

        function bindItems(scope) {
            $$('[data-src]', scope).forEach(li => {
                const go = () => {
                    const { src, id } = li.dataset;
                    if (src === 'event') openEvent(items.find(x => x.source === 'event' && String(x.id) === id && dayOf(x) === li.dataset.day) || items.find(x => x.source === 'event' && String(x.id) === id));
                    else if (src === 'task') navigate(`tasks/${id}`);
                    else if (src === 'follow_up') navigate(`inquiries/${id}`);
                    else navigate('ledger/quotes');
                };
                li.addEventListener('click', go);
                li.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
            });
        }

        async function openEvent(ev, day) {
            if (clients === null) clients = await api.clients().catch(() => []);
            const isNew = !ev;
            const ro = !can.write();
            const s = ev ? wallClock(ev.start) : { date: day || ui.selected, time: '10:00' };
            const e = ev && ev.end ? wallClock(ev.end) : { date: '', time: '' };
            const recurring = ev && ev.recurrence !== 'none';
            const { el, close } = openModal({
                title: isNew ? t('cal_add') : t('cal_edit'),
                body: `<div class="form-grid">
                    ${field({ name: 'title', label: t('title'), value: ev?.title || '', required: true, full: true, attrs: 'maxlength="200"' })}
                    ${field({ name: 'type', label: t('type'), type: 'select', value: ev?.type || 'meeting', options: TYPES.map(x => [x, t('ev_' + x)]) })}
                    ${field({ name: 'recurrence', label: t('cal_recurrence'), type: 'select', value: ev?.recurrence || 'none', options: REC.map(x => [x, t('rec_' + x)]) })}
                    ${field({ name: 'all_day', label: t('cal_all_day'), type: 'checkbox', value: ev?.all_day, full: true })}
                    ${field({ name: 'start_date', label: t('cal_starts'), type: 'date', value: s.date, required: true })}
                    ${field({ name: 'start_time', label: '⏱', type: 'time', value: s.time || '10:00' })}
                    ${field({ name: 'end_date', label: t('cal_ends'), type: 'date', value: e.date })}
                    ${field({ name: 'end_time', label: '⏱', type: 'time', value: e.time })}
                    ${field({ name: 'client_id', label: t('cal_client'), type: 'select', value: ev?.client_id || '', options: [['', t('none')], ...clients.map(c => [c.id, c.company ? `${c.name} (${c.company})` : c.name])], full: true })}
                    ${field({ name: 'description', label: t('description'), type: 'textarea', value: ev?.description || '', full: true })}
                    ${recurring ? `<div class="full t-sub"><i class="fa-solid fa-repeat"></i> ${esc(t('cal_recurring_note'))}</div>` : ''}
                </div>
                ${!isNew && can.write() ? `<div style="margin-top:14px;border-top:1px solid var(--border);padding-top:12px"><button type="button" class="btn btn-sm btn-danger" id="delEv"><i class="fa-solid fa-trash"></i>${esc(t('delete'))}</button></div>` : ''}`,
                onSubmit: ro ? undefined : async (v) => {
                    const payload = {
                        title: v.title, type: v.type, recurrence: v.recurrence, all_day: v.all_day,
                        client_id: v.client_id || null, description: v.description,
                    };
                    const start = `${v.start_date} ${v.all_day ? '00:00' : (v.start_time || '00:00')}`;
                    const end = v.end_date ? `${v.end_date} ${v.all_day ? '23:59' : (v.end_time || '23:59')}` : null;
                    if (end && end < start) { toast(`${t('cal_ends')} < ${t('cal_starts')}`, 'error'); return false; }
                    // For a recurring series only send the dates when the user actually changed them,
                    // so editing one occurrence never shifts the whole series.
                    const dateChanged = v.start_date !== s.date || (v.start_time || '') !== (s.time || '');
                    if (isNew || !recurring || dateChanged) payload.starts_at = start;
                    if (isNew || !recurring || v.end_date !== e.date || (v.end_time || '') !== (e.time || '')) payload.ends_at = end;
                    if (isNew) await api.createEvent(payload); else await api.updateEvent(ev.id, payload);
                    toast(t('saved'), 'success');
                    ui.selected = v.start_date;
                    await load();
                    refreshLive();
                },
            });
            const allDay = el.querySelector('[name=all_day]');
            const syncTime = () => $$('[name=start_time],[name=end_time]', el).forEach(i => { i.closest('.field').hidden = allDay.checked; });
            allDay.addEventListener('change', syncTime);
            syncTime();
            $('#delEv', el)?.addEventListener('click', async () => {
                if (!(await confirmDialog({ message: t('cal_delete_confirm', { name: ev.title }) }))) return;
                await withBusy($('#delEv', el), () => api.deleteEvent(ev.id), { success: t('deleted') }).catch(() => {});
                close();
                await load();
            });
        }

        $$('[data-mode]', root).forEach(b => b.addEventListener('click', () => { ui.mode = b.dataset.mode; load(); }));
        const shift = (n) => { const [y, m] = ui.cursor.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); ui.cursor = todayStr(d).slice(0, 7); load(); };
        $('#prev', root).addEventListener('click', () => shift(-1));
        $('#next', root).addEventListener('click', () => shift(1));
        $('#todayBtn', root).addEventListener('click', () => { ui.cursor = today.slice(0, 7); ui.selected = today; load(); });
        $('#addEv', root)?.addEventListener('click', () => openEvent(null, ui.selected));

        await load();
        if (param === 'new' && can.write()) { history.replaceState(null, '', '#/calendar'); openEvent(null, today); }
    },
};

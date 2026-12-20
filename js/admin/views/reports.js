// Reports: monthly finance per currency (dated transactions), request pipeline, task productivity.
import { api } from '../api.js';
import { t, getLocale } from '../i18n.js';
import { esc, $, skeleton, errorBox, fmtMoney, fmtNum, barChart, COLORS, exportCSV, exportPDF, dateOnly, todayStr } from '../ui.js';

export default {
    async render(root) {
        const thisYear = new Date().getFullYear();
        let year = thisYear;
        let data = null;

        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_reports'))}</h1><p>${esc(t('rep_sub'))}</p></div>
                <div class="actions">
                    <label class="check">${esc(t('rep_year'))} <select class="select" id="year" style="width:auto">${Array.from({ length: 6 }, (_, i) => thisYear - i).map(y => `<option>${y}</option>`).join('')}</select></label>
                    <button class="btn" id="csv"><i class="fa-solid fa-file-excel"></i>${esc(t('export_csv'))}</button>
                    <button class="btn" id="pdf"><i class="fa-solid fa-file-pdf"></i>${esc(t('export_pdf'))}</button>
                </div></div>
            <div id="body">${skeleton(8)}</div>`;
        const body = $('#body', root);
        const monthName = (m) => new Date(2024, m - 1, 1).toLocaleDateString(getLocale(), { month: 'short' });

        async function load() {
            body.innerHTML = skeleton(8);
            try {
                const [report, inquiries, tasks] = await Promise.all([api.report(year), api.inquiries(), api.tasks()]);
                data = { report, inquiries, tasks };
                draw();
            } catch (err) {
                errorBox(body, err, load);
            }
        }

        function draw() {
            const { report, inquiries, tasks } = data;
            const curs = Object.entries(report.currencies);
            const yearInq = inquiries.filter(i => String(i.created_at).slice(0, 4) === String(year));
            const byStatus = ['new', 'contacted', 'quoted', 'won', 'closed'].map(s => [s, yearInq.filter(i => i.status === s).length]);
            const won = yearInq.filter(i => i.status === 'won').length;
            const byService = {};
            yearInq.forEach(i => { byService[i.service] = (byService[i.service] || 0) + 1; });
            const monthlyInq = Array.from({ length: 12 }, (_, m) => yearInq.filter(i => Number(String(i.created_at).slice(5, 7)) === m + 1).length);

            const today = todayStr();
            const people = {};
            tasks.forEach(x => {
                const k = x.assignee_name || t('t_unassigned');
                if (!people[k]) people[k] = { done: 0, open: 0, overdue: 0 };
                const p = people[k];
                if (x.status === 'done') p.done++;
                else { p.open++; if (dateOnly(x.due_date) && dateOnly(x.due_date) < today) p.overdue++; }
            });

            body.innerHTML = `
                <section class="card" style="margin-bottom:16px"><div class="card-head"><h3><i class="fa-solid fa-chart-column"></i>${esc(t('rep_monthly'))} · ${year}</h3></div>
                <div class="card-body">
                    ${report.untracked_records ? `<p class="t-sub" style="margin-top:0"><i class="fa-solid fa-circle-info"></i> ${esc(t('rep_untracked', { n: report.untracked_records }))}</p>` : ''}
                    ${curs.length ? curs.map(([cur, months]) => {
                        const tot = months.reduce((a, m) => ({ income: a.income + m.income, expenses: a.expenses + m.expenses }), { income: 0, expenses: 0 });
                        return `<div style="margin-bottom:22px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><span class="badge brand">${esc(cur)}</span>
                            <span class="t-sub">${esc(t('income'))} <b style="color:var(--success)">${esc(fmtMoney(tot.income, cur))}</b> · ${esc(t('expenses'))} <b style="color:var(--danger)">${esc(fmtMoney(tot.expenses, cur))}</b> · ${esc(t('rep_net'))} <b>${esc(fmtMoney(tot.income - tot.expenses, cur))}</b></span></div>
                            ${barChart({ labels: months.map(m => monthName(m.month)), series: [{ name: t('income'), color: COLORS.success, values: months.map(m => m.income) }, { name: t('expenses'), color: COLORS.danger, values: months.map(m => m.expenses) }] })}
                            <div class="table-wrap" style="margin-top:10px"><table class="table"><thead><tr><th>${esc(t('rep_month'))}</th><th>${esc(t('income'))}</th><th>${esc(t('expenses'))}</th><th>${esc(t('rep_net'))}</th></tr></thead>
                            <tbody>${months.filter(m => m.income || m.expenses).map(m => `<tr><td>${esc(monthName(m.month))}</td><td class="num">${esc(fmtMoney(m.income, cur))}</td><td class="num">${esc(fmtMoney(m.expenses, cur))}</td><td class="num" style="font-weight:700;color:${m.net < 0 ? 'var(--danger)' : 'var(--text)'}">${esc(fmtMoney(m.net, cur))}</td></tr>`).join('') || `<tr><td colspan="4" class="t-sub">${esc(t('no_finance'))}</td></tr>`}</tbody></table></div></div>`;
                    }).join('') : `<div class="empty"><i class="fa-solid fa-sack-dollar"></i><h4>${esc(t('no_finance'))}</h4></div>`}
                </div></section>
                <div class="grid grid-2">
                    <section class="card"><div class="card-head"><h3><i class="fa-solid fa-filter"></i>${esc(t('rep_pipeline'))} · ${year}</h3><span class="t-sub">${esc(t('st_won'))}: ${yearInq.length ? Math.round((won / yearInq.length) * 100) : 0}%</span></div>
                        <div class="card-body">
                            ${barChart({ labels: Array.from({ length: 12 }, (_, m) => monthName(m + 1)), series: [{ name: t('m_inquiries'), color: COLORS.brand, values: monthlyInq }], height: 180 })}
                            ${byStatus.map(([s, n]) => bar(t('st_' + s), n, yearInq.length)).join('')}
                            <h4 style="margin:14px 0 6px">${esc(t('i_service'))}</h4>
                            ${Object.entries(byService).sort((a, b) => b[1] - a[1]).map(([s, n]) => bar(s, n, yearInq.length, COLORS.violet)).join('') || '<span class="t-sub">—</span>'}
                        </div></section>
                    <section class="card"><div class="card-head"><h3><i class="fa-solid fa-list-check"></i>${esc(t('rep_tasks'))}</h3></div>
                        <div class="card-body"><div class="table-wrap"><table class="table"><thead><tr><th>${esc(t('t_assignee'))}</th><th>${esc(t('st_done'))}</th><th>${esc(t('k_pending_tasks'))}</th><th>${esc(t('overdue'))}</th></tr></thead>
                        <tbody>${Object.entries(people).map(([n, p]) => `<tr><td>${esc(n)}</td><td class="num" style="color:var(--success);font-weight:700">${p.done}</td><td class="num">${p.open}</td><td class="num ${p.overdue ? 'overdue' : ''}">${p.overdue}</td></tr>`).join('') || `<tr><td colspan="4" class="t-sub">—</td></tr>`}</tbody></table></div></div></section>
                </div>`;
        }

        function bar(label, n, total, color = COLORS.brand) {
            const pct = total ? Math.round((n / total) * 100) : 0;
            return `<div class="bar-row"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(label)}</span><div class="progress"><span style="width:${pct}%;background:${color}"></span></div><span class="num t-sub">${fmtNum(n)}</span></div>`;
        }

        $('#year', root).addEventListener('change', (e) => { year = Number(e.target.value); load(); });
        $('#pdf', root).addEventListener('click', () => exportPDF(`${t('m_reports')} ${year}`));
        $('#csv', root).addEventListener('click', () => {
            if (!data) return;
            const rows = [];
            Object.entries(data.report.currencies).forEach(([cur, months]) => months.forEach(m => rows.push([year, m.month, cur, m.income, m.expenses, m.net])));
            exportCSV(`finance-report-${year}`, [t('rep_year'), t('rep_month'), t('currency'), t('income'), t('expenses'), t('rep_net')], rows);
        });
        await load();
    },
};

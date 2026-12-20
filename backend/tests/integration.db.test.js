/**
 * Real-database integration tests (MySQL / MariaDB).
 *
 * Runs ONLY when INTEGRATION_DB=1 and DB_NAME contains "test" — it creates and deletes rows,
 * so it must never point at staging or production. Example (local throwaway MariaDB):
 *   INTEGRATION_DB=1 NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=3307 DB_NAME=devnaji_test \
 *   DB_USER=root DB_PASSWORD=... node --test tests/integration.db.test.js
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const enabled = process.env.INTEGRATION_DB === '1' && /test/i.test(process.env.DB_NAME || '');

describe('Integration against a real MySQL/MariaDB test database', { skip: !enabled && 'set INTEGRATION_DB=1 and a *test* DB_NAME' }, () => {
    let server;
    let base;
    let db;
    const sessions = {};

    async function login(email) {
        const c = await fetch(`${base}/auth/csrf`);
        const tok = (await c.json()).csrfToken;
        const cookie = c.headers.get('set-cookie').split(';')[0];
        const r = await fetch(`${base}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': tok },
            body: JSON.stringify({ email, password: 'IntegrationPass123!' }),
        });
        const data = await r.json();
        assert.equal(r.status, 200, `login ${email}: ${data.error}`);
        return { cookies: r.headers.getSetCookie().map(x => x.split(';')[0]).join('; '), csrf: data.csrfToken };
    }

    function api(who) {
        const s = sessions[who];
        return async (method, path, body) => {
            const r = await fetch(`${base}${path}`, {
                method,
                headers: { 'Content-Type': 'application/json', Cookie: s.cookies, 'X-CSRF-Token': s.csrf },
                body: body === undefined ? undefined : JSON.stringify(body),
            });
            const json = await r.json().catch(() => ({}));
            return { status: r.status, ...json };
        };
    }

    before(async () => {
        const bcrypt = require('bcryptjs');
        const { runMigrations } = require('../src/database/migrate');
        db = require('../src/database/pool');
        await runMigrations();
        // Clean slate for the tables these tests own (test DB only — guarded above)
        for (const t of ['notification_reads', 'user_preferences', 'finance_transactions', 'client_activities', 'events',
            'notes', 'task_templates', 'tasks', 'quotations', 'project_finances', 'inquiries', 'clients', 'reviews',
            'projects', 'sessions', 'audit_logs', 'users']) {
            await db.query(`DELETE FROM ${t}`);
        }
        const hash = await bcrypt.hash('IntegrationPass123!', 4);
        for (const [name, email, role] of [['Admin', 'admin@test.local', 'admin'], ['Editor', 'editor@test.local', 'editor'], ['Viewer', 'viewer@test.local', 'viewer']]) {
            await db.query('INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, ?, "active")', [name, email, hash, role]);
        }
        const app = require('../src/app');
        await new Promise(res => { server = app.listen(0, '127.0.0.1', res); });
        base = `http://127.0.0.1:${server.address().port}/api/v1`;
        sessions.admin = await login('admin@test.local');
        sessions.editor = await login('editor@test.local');
        sessions.viewer = await login('viewer@test.local');
    });

    after(async () => {
        if (server) await new Promise(res => server.close(res));
        if (db) await db.closePool();
    });

    it('db sessions run in UTC so NOW()/CURRENT_TIMESTAMP agree with the driver (timezone Z)', async () => {
        const rows = await db.query('SELECT @@session.time_zone AS tz, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) AS drift');
        assert.equal(rows[0].tz, '+00:00');
        assert.equal(Number(rows[0].drift), 0);
    });

    it('migration 005 created every new table and column', async () => {
        const tables = (await db.query('SHOW TABLES')).map(r => Object.values(r)[0]);
        for (const t of ['client_activities', 'finance_transactions', 'notes', 'events', 'notification_reads', 'user_preferences', 'task_templates']) {
            assert.ok(tables.includes(t), `missing ${t}`);
        }
        const cols = (await db.query('SHOW COLUMNS FROM tasks')).map(c => c.Field);
        for (const c of ['assignee_id', 'progress', 'sort_order', 'archived_at']) assert.ok(cols.includes(c), `tasks.${c}`);
        const icols = (await db.query('SHOW COLUMNS FROM inquiries')).map(c => c.Field);
        for (const c of ['priority', 'internal_notes', 'follow_up_at']) assert.ok(icols.includes(c), `inquiries.${c}`);
    });

    it('projects: draft stays out of public list but appears in admin list', async () => {
        const a = api('admin');
        const p1 = await a('POST', '/projects', { title: 'منصة منشورة', description: 'وصف', status: 'published', technologies: ['Node'] });
        const p2 = await a('POST', '/projects', { title: 'مسودة', description: 'وصف', status: 'draft' });
        assert.equal(p1.status, 201);
        assert.equal(p2.status, 201);
        const pub = await (await fetch(`${base}/projects`)).json();
        assert.ok(pub.data.some(p => p.id === p1.data.id) && !pub.data.some(p => p.id === p2.data.id));
        const all = await a('GET', '/admin/projects');
        assert.ok(all.data.some(p => p.id === p2.data.id));
    });

    it('inquiries: public submit, priority/notes/follow-up update, bulk status, RBAC on bulk delete', async () => {
        const r = await fetch(`${base}/inquiries`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Ali', email: 'ali@example.com', message: 'Need a store', service: 'ecommerce' }),
        });
        const id = (await r.json()).data.id;
        const e = api('editor');
        const up = await e('PUT', `/admin/inquiries/${id}`, { priority: 'high', internal_notes: 'call Monday', follow_up_at: new Date().toISOString().slice(0, 10) });
        assert.equal(up.status, 200);
        assert.equal(up.data.priority, 'high');
        assert.equal((await e('PUT', `/admin/inquiries/${id}`, { follow_up_at: '2026-13-01' })).status, 400);
        assert.equal((await e('POST', '/admin/inquiries/bulk', { ids: [id], action: 'status', status: 'contacted' })).affected, 1);
        assert.equal((await e('POST', '/admin/inquiries/bulk', { ids: [id], action: 'delete' })).status, 403);
        assert.equal((await api('viewer')('PUT', `/admin/inquiries/${id}`, { priority: 'low' })).status, 403);
    });

    it('clients: activity log and unified timeline', async () => {
        const a = api('admin');
        const c = await a('POST', '/admin/clients', { name: 'شركة النور', email: 'noor@example.com' });
        assert.equal(c.status, 201);
        const act = await a('POST', `/admin/clients/${c.data.id}/activities`, { type: 'call', body: 'Discussed scope' });
        assert.equal(act.status, 201);
        await a('POST', '/admin/accounting', { project_name: 'Noor site', client_name: 'شركة النور', agreed_price: 500 });
        const tl = await a('GET', `/admin/clients/${c.data.id}/timeline`);
        assert.equal(tl.status, 200);
        assert.ok(tl.data.timeline.some(x => x.kind === 'activity' && x.type === 'call'));
        assert.ok(tl.data.ledger.length >= 1);
        const list = await a('GET', '/admin/clients');
        assert.ok(list.data.find(x => x.id === c.data.id).last_contact_at);
    });

    it('tasks: optional project, assignee, reorder (drag & drop), bulk archive, RBAC on delete', async () => {
        const a = api('admin');
        const users = await a('GET', '/admin/users');
        const editorId = users.data.find(u => u.role === 'editor').id;
        const t1 = await a('POST', '/admin/tasks', { title: 'General task', assignee_id: editorId, due_date: '2026-12-01' });
        const t2 = await a('POST', '/admin/tasks', { title: 'Second', priority: 'urgent' });
        assert.equal(t1.status, 201);
        assert.equal(t1.data.assignee_name, 'Editor');
        assert.equal(t1.data.project_id, null);
        const re = await a('POST', '/admin/tasks/reorder', { items: [{ id: t2.data.id, status: 'done', sort_order: 0 }, { id: t1.data.id, status: 'in_progress', sort_order: 1 }] });
        assert.equal(re.updated, 2);
        const list = await a('GET', '/admin/tasks');
        const done = list.data.find(t => t.id === t2.data.id);
        assert.equal(done.status, 'done');
        assert.equal(done.progress, 100);
        assert.equal((await api('editor')('POST', '/admin/tasks/bulk', { ids: [t1.data.id], action: 'delete' })).status, 403);
        assert.equal((await a('POST', '/admin/tasks/bulk', { ids: [t2.data.id], action: 'archive' })).affected, 1);
        assert.ok(!(await a('GET', '/admin/tasks')).data.some(t => t.id === t2.data.id));
        assert.ok((await a('GET', '/admin/tasks?archived=1')).data.some(t => t.id === t2.data.id));
    });

    it('task templates: create and apply creates dated tasks', async () => {
        const a = api('admin');
        const tpl = await a('POST', '/admin/task-templates', { name: 'Website launch', items: [{ title: 'Domain', offset_days: 0 }, { title: 'SEO', offset_days: 7, priority: 'high' }] });
        assert.equal(tpl.status, 201);
        const ap = await a('POST', `/admin/task-templates/${tpl.data.id}/apply`, { start_date: '2027-01-10' });
        assert.equal(ap.data.created, 2);
        const tasks = (await a('GET', '/admin/tasks')).data.filter(t => ap.data.ids.includes(t.id));
        const seo = tasks.find(t => t.title === 'SEO');
        assert.equal(String(seo.due_date instanceof Date ? seo.due_date.toISOString() : seo.due_date).slice(0, 10), '2027-01-17');
    });

    it('ledger: dated transactions update totals atomically and feed the monthly report', async () => {
        const a = api('admin');
        const rec = await a('POST', '/admin/accounting', { project_name: 'Shop', currency: 'SAR', agreed_price: 3000, collected_amount: 1000 });
        const id = rec.data.id;
        const tx = await a('POST', `/admin/accounting/${id}/transactions`, { type: 'payment', amount: 500, occurred_on: '2026-03-15', note: 'second installment' });
        assert.equal(tx.status, 201);
        assert.equal(tx.data.collected_amount, 1500);
        await a('POST', `/admin/accounting/${id}/transactions`, { type: 'expense', amount: 120.5, occurred_on: '2026-03-20' });
        const report = await a('GET', '/admin/accounting/report?year=2026');
        const march = report.data.currencies.SAR[2];
        assert.equal(march.income, 500);
        assert.equal(march.expenses, 120.5);
        const txs = await a('GET', `/admin/accounting/${id}/transactions`);
        assert.equal(txs.data.length, 3); // opening + payment + expense
        const del = await a('DELETE', `/admin/accounting/${id}/transactions/${txs.data.find(t => t.type === 'expense').id}`);
        assert.equal(del.status, 200);
        const after = (await a('GET', '/admin/accounting')).data.find(r => r.id === id);
        assert.equal(after.expenses_amount, 0);
        assert.equal((await api('editor')('DELETE', `/admin/accounting/${id}/transactions/1`)).status, 403);
    });

    it('notes: private notes are invisible to other users; shared notes read-only for non-authors', async () => {
        const e = api('editor');
        const a = api('admin');
        const priv = await e('POST', '/admin/notes', { title: 'Editor private', body: 'secret', is_private: true });
        const shared = await e('POST', '/admin/notes', { title: 'Shared idea', folder: 'Ideas', is_favorite: true });
        assert.equal(priv.status, 201);
        const adminView = await a('GET', '/admin/notes');
        assert.ok(!adminView.data.some(n => n.id === priv.data.id), 'admin must not see private note');
        assert.ok(adminView.data.some(n => n.id === shared.data.id));
        assert.equal((await a('PUT', `/admin/notes/${priv.data.id}`, { title: 'x' })).status, 404);
        const viewerSearch = await api('viewer')('GET', '/admin/search?q=secret');
        assert.ok(!viewerSearch.data.some(r => r.type === 'note'));
        const arch = await e('PUT', `/admin/notes/${shared.data.id}`, { archived: true });
        assert.ok(arch.data.archived_at);
    });

    it('calendar: events (incl. weekly recurrence) merge with task deadlines and follow-ups', async () => {
        const a = api('admin');
        const ev = await a('POST', '/admin/events', { title: 'Weekly sync', type: 'meeting', starts_at: '2027-02-01 10:00', recurrence: 'weekly' });
        assert.equal(ev.status, 201);
        assert.equal((await a('POST', '/admin/events', { title: 'Bad', starts_at: '2027-02-30 10:00' })).status, 400);
        await a('POST', '/admin/tasks', { title: 'Feb deadline', due_date: '2027-02-10' });
        const cal = await a('GET', '/admin/calendar?from=2027-02-01&to=2027-02-28');
        assert.equal(cal.data.filter(i => i.source === 'event' && i.title === 'Weekly sync').length, 4);
        assert.ok(cal.data.some(i => i.source === 'task' && i.title === 'Feb deadline'));
        // Editing only the title must keep the stored start (regression: Date object from the driver)
        const ren = await a('PUT', `/admin/events/${ev.data.id}`, { title: 'Weekly sync v2' });
        assert.equal(ren.status, 200, ren.error);
        const cal2 = await a('GET', '/admin/calendar?from=2027-02-01&to=2027-02-28');
        const occ = cal2.data.filter(i => i.source === 'event' && i.title === 'Weekly sync v2');
        assert.equal(occ.length, 4);
        assert.equal(String(occ[0].start).slice(0, 16), '2027-02-01T10:00');
    });

    it('dashboard returns real aggregates; notifications and read state; search; preferences', async () => {
        const a = api('admin');
        const d = await a('GET', '/admin/dashboard');
        assert.equal(d.status, 200);
        const [pc] = await db.query("SELECT COUNT(*) AS c FROM projects WHERE status = 'draft'");
        assert.equal(d.data.projects.draft, Number(pc.c));
        const [nc] = await db.query('SELECT COUNT(*) AS c FROM inquiries');
        const totalInq = Object.entries(d.data.inquiries).filter(([k]) => k !== 'new_last_7_days').reduce((s, [, v]) => s + v, 0);
        assert.equal(totalInq, Number(nc.c));
        assert.ok(d.data.finance.some(f => f.currency === 'SAR'));

        const n1 = await a('GET', '/admin/notifications');
        assert.equal(n1.status, 200);
        assert.ok(n1.data.some(n => n.type === 'follow_up'));
        await a('POST', '/admin/notifications/read', { all: true });
        assert.equal((await a('GET', '/admin/notifications')).unread, 0);

        const s = await a('GET', '/admin/search?q=Noor');
        assert.ok(s.data.some(r => r.type === 'ledger'));
        const pf = await a('PUT', '/admin/me/preferences', { theme: 'light', language: 'tr', notifications: { review: false }, widgets: ['finance', 'tasks'], bogus: 1 });
        assert.equal(pf.data.theme, 'light');
        assert.equal(pf.data.bogus, undefined);
        assert.deepEqual((await a('GET', '/admin/me/preferences')).data.widgets, ['finance', 'tasks']);
    });

    it('security: audit filters, session list/revoke, viewer blocked from writes, anonymous blocked', async () => {
        const a = api('admin');
        const auth = await a('GET', '/admin/audit-logs?category=auth&limit=5');
        assert.ok(auth.data.every(l => l.action.startsWith('AUTH_')));
        const data = await a('GET', '/admin/audit-logs?category=data&q=TASK');
        assert.ok(data.data.length > 0 && data.data.every(l => !l.action.startsWith('AUTH_')));
        assert.equal((await api('editor')('GET', '/admin/audit-logs')).status, 403);

        const second = await login('admin@test.local');
        const list = await a('GET', '/auth/sessions');
        assert.ok(list.data.length >= 2 && list.data.some(s => s.current));
        assert.ok(!('id' in list.data[0]), 'session tokens must not be exposed');
        const rv = await a('POST', '/auth/sessions/revoke-others');
        assert.ok(rv.revoked >= 1);
        const dead = await fetch(`${base}/auth/me`, { headers: { Cookie: second.cookies } });
        assert.equal(dead.status, 401);

        const v = api('viewer');
        assert.equal((await v('POST', '/admin/notes', { title: 'x' })).status, 403);
        assert.equal((await v('POST', '/admin/events', { title: 'x', starts_at: '2027-01-01' })).status, 403);
        assert.equal((await fetch(`${base}/admin/dashboard`)).status, 401);
        // CSRF still enforced on new routes
        const noCsrf = await fetch(`${base}/admin/notes`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: sessions.editor.cookies }, body: '{"title":"x"}',
        });
        assert.equal(noCsrf.status, 403);
    });
});

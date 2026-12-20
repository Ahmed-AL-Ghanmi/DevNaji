const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
const db = require('../src/database/pool');
const app = require('../src/app');
const env = require('../src/config/env');
const { assertStagingDatabase } = require('../src/utils/stagingGuard');
const { migrate } = require('../scripts/migrate-firebase');

// ============================================================================
// Mocked MySQL Pool (Used when MySQL server is unavailable locally)
// ============================================================================
function createMockStore() {
    return {
        users: [],
        sessions: [],
        projects: [],
        reviews: [],
        inquiries: [],
        clients: [],
        tasks: [],
        project_finances: [],
        quotations: [],
        audit_logs: [],
        site_settings: [
            { setting_key: 'site_name', setting_value: 'DevNaji' },
            { setting_key: 'notify_email', setting_value: 'hello@devnaji.com' },
        ],
        nextId: { users: 1, projects: 1, reviews: 1, inquiries: 1, clients: 1, tasks: 1, project_finances: 1, quotations: 1, audit_logs: 1 },
    };
}

function createMockPool(store) {
    return {
        async execute(sql, params = []) {
            const q = sql.trim().replace(/\s+/g, ' ');

            // USERS
            if (q.startsWith('SELECT id, name, email, password_hash, role, status, must_reset_password FROM users WHERE LOWER(email) = ? OR LOWER(name) = ?')) {
                const u = store.users.find(x => x.email.toLowerCase() === params[0] || x.name.toLowerCase() === params[1]);
                return [u ? [u] : []];
            }
            if (q.startsWith('SELECT id, password_hash FROM users WHERE id = ?')) {
                const u = store.users.find(x => x.id === params[0]);
                return [u ? [u] : []];
            }
            if (q.startsWith('UPDATE users SET last_login_at')) {
                return [{ affectedRows: 1 }];
            }
            if (q.startsWith('UPDATE users SET password_hash = ?, must_reset_password = 0 WHERE id = ?')) {
                const u = store.users.find(x => x.id === params[1]);
                if (u) { u.password_hash = params[0]; u.must_reset_password = 0; }
                return [{ affectedRows: u ? 1 : 0 }];
            }

            // SESSIONS
            if (q.startsWith('INSERT INTO sessions')) {
                store.sessions.push({
                    id: params[0], user_id: params[1], csrf_token: params[2],
                    ip_address: params[3], user_agent: params[4], expires_at: params[5],
                });
                return [{ affectedRows: 1 }];
            }
            if (q.includes('FROM sessions s INNER JOIN users u')) {
                const s = store.sessions.find(x => x.id === params[0] && new Date(x.expires_at) > new Date());
                if (!s) return [[]];
                const u = store.users.find(x => x.id === s.user_id);
                if (!u) return [[]];
                return [[{
                    session_id: s.id, csrf_token: s.csrf_token, expires_at: s.expires_at,
                    id: u.id, name: u.name, email: u.email, role: u.role,
                    status: u.status, must_reset_password: u.must_reset_password,
                }]];
            }
            if (q.startsWith('DELETE FROM sessions WHERE expires_at < NOW()')) {
                const before = store.sessions.length;
                store.sessions = store.sessions.filter(s => new Date(s.expires_at) >= new Date());
                return [{ affectedRows: before - store.sessions.length }];
            }
            if (q.startsWith('SELECT * FROM projects ORDER BY sort_order')) {
                return [store.projects];
            }
            if (q.startsWith('DELETE FROM sessions WHERE id = ?')) {
                store.sessions = store.sessions.filter(s => s.id !== params[0]);
                return [{ affectedRows: 1 }];
            }
            if (q.startsWith('DELETE FROM sessions WHERE user_id = ?')) {
                store.sessions = store.sessions.filter(s => !(s.user_id === params[0] && s.id !== params[1]));
                return [{ affectedRows: 1 }];
            }

            // PROJECTS
            if (q.startsWith('SELECT COUNT(*) AS cnt FROM projects')) {
                return [[{ cnt: store.projects.length }]];
            }
            if (q.startsWith('SELECT id, firebase_id, title, project_url FROM projects')) {
                const found = store.projects.find(p => p.firebase_id === params[0] || (params[1] !== '#' && p.project_url === params[1]) || p.title === params[2]);
                return [found ? [found] : []];
            }
            if (q.startsWith("SELECT * FROM projects WHERE status = 'published'")) {
                return [store.projects.filter(p => p.status === 'published')];
            }
            if (q.startsWith('SELECT * FROM projects WHERE id = ?')) {
                const p = store.projects.find(x => x.id === params[0]);
                return [p ? [p] : []];
            }
            if (q.startsWith('INSERT INTO projects (firebase_id,')) {
                const id = store.nextId.projects++;
                store.projects.push({
                    id, firebase_id: params[0], title: params[1], title_en: params[2], title_tr: params[3],
                    description_ar: params[4], description_en: params[5], description_tr: params[6],
                    image: params[7], project_url: params[8], category: params[9], type: params[10],
                    year: params[11], technologies: params[12], status: 'published', sort_order: 0,
                    created_at: params[13], updated_at: new Date(),
                });
                return [{ insertId: id }];
            }
            if (q.startsWith('INSERT INTO projects (title,')) {
                const id = store.nextId.projects++;
                store.projects.push({
                    id, firebase_id: null, title: params[0], title_en: params[1], title_tr: params[2],
                    description_ar: params[3], description_en: params[4], description_tr: params[5],
                    image: params[6], project_url: params[7], category: params[8], type: params[9],
                    year: params[10], technologies: params[11], status: params[12], sort_order: params[13],
                    created_at: new Date(), updated_at: new Date(),
                });
                return [{ insertId: id }];
            }
            if (q.startsWith('DELETE FROM projects WHERE id = ?')) {
                const before = store.projects.length;
                store.projects = store.projects.filter(x => x.id !== params[0]);
                return [{ affectedRows: before - store.projects.length }];
            }

            // REVIEWS
            if (q.startsWith('SELECT COUNT(*) AS cnt FROM reviews')) {
                return [[{ cnt: store.reviews.length }]];
            }
            if (q.includes("FROM reviews WHERE status = 'approved'")) {
                return [store.reviews.filter(r => r.status === 'approved')];
            }
            if (q.startsWith('INSERT INTO reviews (name,')) {
                const id = store.nextId.reviews++;
                store.reviews.push({ id, name: params[0], email: params[1], rating: params[2], comment: params[3], language: params[4], status: 'pending', created_at: new Date() });
                return [{ insertId: id }];
            }

            // INQUIRIES
            if (q.startsWith('INSERT INTO inquiries')) {
                const id = store.nextId.inquiries++;
                store.inquiries.push({ id, name: params[0], email: params[1], phone: params[2], company: params[3], service: params[4], budget: params[5], message: params[6], status: 'new', source: params[7] });
                return [{ insertId: id }];
            }

            // SITE SETTINGS
            if (q.startsWith('SELECT setting_key, setting_value FROM site_settings')) {
                return [store.site_settings];
            }
            if (q.startsWith("SELECT setting_value FROM site_settings WHERE setting_key = 'notify_email'")) {
                const row = store.site_settings.find(x => x.setting_key === 'notify_email');
                return [row ? [row] : []];
            }
            if (q.startsWith('INSERT INTO site_settings')) {
                const idx = store.site_settings.findIndex(x => x.setting_key === params[0]);
                if (idx >= 0) store.site_settings[idx].setting_value = params[1];
                else store.site_settings.push({ setting_key: params[0], setting_value: params[1] });
                return [{ affectedRows: 1 }];
            }

            // ACCOUNTING
            if (q.startsWith('SELECT f.*, p.title AS project_title FROM project_finances')) {
                return [store.project_finances];
            }
            if (q.startsWith('SELECT * FROM project_finances WHERE id = ?')) {
                const row = store.project_finances.find(x => x.id === params[0]);
                return [row ? [row] : []];
            }
            if (q.startsWith('INSERT INTO project_finances')) {
                const id = store.nextId.project_finances++;
                store.project_finances.push({
                    id, project_id: params[0], project_name: params[1], client_name: params[2],
                    currency: params[3], agreed_price: params[4], collected_amount: params[5],
                    expenses_amount: params[6], notes: params[7], created_at: new Date(), updated_at: new Date(),
                });
                return [{ insertId: id }];
            }
            if (q.startsWith('INSERT INTO finance_transactions')) {
                return [{ insertId: 1, affectedRows: 1 }];
            }
            if (q.startsWith('UPDATE project_finances SET')) {
                const row = store.project_finances.find(x => x.id === params[8]);
                if (row) Object.assign(row, {
                    project_id: params[0], project_name: params[1], client_name: params[2], currency: params[3],
                    agreed_price: params[4], collected_amount: params[5], expenses_amount: params[6], notes: params[7],
                });
                return [{ affectedRows: row ? 1 : 0 }];
            }
            if (q.startsWith('DELETE FROM project_finances WHERE id = ?')) {
                const before = store.project_finances.length;
                store.project_finances = store.project_finances.filter(x => x.id !== params[0]);
                return [{ affectedRows: before - store.project_finances.length }];
            }

            // QUOTATIONS
            if (q.startsWith('SELECT * FROM quotations ORDER BY')) {
                return [store.quotations];
            }
            if (q.startsWith('SELECT * FROM quotations WHERE id = ?')) {
                const row = store.quotations.find(x => x.id === params[0]);
                return [row ? [row] : []];
            }
            if (q.startsWith('INSERT INTO quotations')) {
                const id = store.nextId.quotations++;
                store.quotations.push({
                    id, quote_number: params[0], client_id: params[1], inquiry_id: params[2],
                    client_name: params[3], client_email: params[4], project_title: params[5],
                    currency: params[6], items: params[7], subtotal: params[8], discount: params[9],
                    total_amount: params[10], valid_until: params[11], status: params[12], notes: params[13],
                    created_at: new Date(),
                });
                return [{ insertId: id }];
            }

            // AUDIT LOGS
            if (q.startsWith('INSERT INTO audit_logs')) {
                const id = store.nextId.audit_logs++;
                store.audit_logs.push({ id, user_id: params[0], action: params[1], entity_type: params[2], entity_id: params[3], details: params[4], ip_address: params[5], created_at: new Date() });
                return [{ insertId: id }];
            }
            if (q.startsWith('SELECT a.*,')) {
                return [store.audit_logs];
            }

            throw new Error('Unhandled mock SQL: ' + q);
        },
        async getConnection() {
            return {
                execute: (...args) => this.execute(...args),
                async beginTransaction() {},
                async commit() {},
                async rollback() {},
                release() {},
            };
        },
        async end() {},
    };
}

describe('DEVNAJI Backend API & Migration (Mocked MySQL Pool)', () => {
    let server;
    let baseUrl;
    let store;

    before(async () => {
        store = createMockStore();
        const hash = await bcrypt.hash('StrongPass123!', 4);
        store.users.push(
            { id: 1, name: 'Admin', email: 'admin@example.com', password_hash: hash, role: 'admin', status: 'active', must_reset_password: 0 },
            { id: 2, name: 'Editor', email: 'editor@example.com', password_hash: hash, role: 'editor', status: 'active', must_reset_password: 0 },
            { id: 3, name: 'Viewer', email: 'viewer@example.com', password_hash: hash, role: 'viewer', status: 'active', must_reset_password: 0 },
            { id: 4, name: 'NewAdmin', email: 'newadmin@example.com', password_hash: hash, role: 'admin', status: 'active', must_reset_password: 1 }
        );
        db.setPoolForTesting(createMockPool(store));
        await new Promise(resolve => {
            server = app.listen(0, '127.0.0.1', () => {
                baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
                resolve();
            });
        });
    });

    after(async () => {
        await new Promise(resolve => server.close(resolve));
    });

    async function loginAs(email, password) {
        const csrfRes = await fetch(`${baseUrl}/auth/csrf`);
        const csrfData = await csrfRes.json();
        const csrfCookie = csrfRes.headers.get('set-cookie').split(';')[0];

        const loginRes = await fetch(`${baseUrl}/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Cookie': csrfCookie,
                'X-CSRF-Token': csrfData.csrfToken,
            },
            body: JSON.stringify({ email, password }),
        });
        const loginData = await loginRes.json();
        const cookies = loginRes.headers.getSetCookie
            ? loginRes.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
            : csrfCookie;
        return { res: loginRes, data: loginData, cookies, csrfToken: loginData.csrfToken };
    }

    it('GET /health returns 200 OK', async () => {
        const res = await fetch(`${baseUrl}/health`);
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.status, 'ok');
    });

    it('Unauthenticated admin/write requests are rejected with 401/403', async () => {
        const r1 = await fetch(`${baseUrl}/admin/inquiries`);
        assert.equal(r1.status, 401);

        const r2 = await fetch(`${baseUrl}/projects`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'Test', description: 'Desc' }),
        });
        assert.equal(r2.status, 401);
    });

    it('Login sets HttpOnly cookie, enforces CSRF, and enforces mustResetPassword', async () => {
        const { res, data, cookies, csrfToken } = await loginAs('newadmin@example.com', 'StrongPass123!');
        assert.equal(res.status, 200);
        assert.equal(data.user.mustResetPassword, true);

        // Blocked from /admin/audit-logs until password is reset
        const blocked = await fetch(`${baseUrl}/admin/audit-logs`, { headers: { Cookie: cookies } });
        assert.equal(blocked.status, 403);

        // Reset password succeeds with CSRF token
        const resetRes = await fetch(`${baseUrl}/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: cookies, 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({ currentPassword: 'StrongPass123!', newPassword: 'NewStrongPass999!' }),
        });
        assert.equal(resetRes.status, 200);

        // Now allowed
        const allowed = await fetch(`${baseUrl}/admin/audit-logs`, { headers: { Cookie: cookies } });
        assert.equal(allowed.status, 200);
    });

    it('Enforces RBAC across Viewer, Editor, and Admin roles + CSRF', async () => {
        const viewer = await loginAs('viewer@example.com', 'StrongPass123!');
        const vCreate = await fetch(`${baseUrl}/projects`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: viewer.cookies, 'X-CSRF-Token': viewer.csrfToken },
            body: JSON.stringify({ title: 'Viewer Proj', description: 'Test' }),
        });
        assert.equal(vCreate.status, 403);

        const editor = await loginAs('editor@example.com', 'StrongPass123!');
        // Missing CSRF rejected
        const noCsrf = await fetch(`${baseUrl}/projects`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: editor.cookies },
            body: JSON.stringify({ title: 'Editor Proj', description: 'Test' }),
        });
        assert.equal(noCsrf.status, 403);

        // Editor create succeeds
        const eCreate = await fetch(`${baseUrl}/projects`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: editor.cookies, 'X-CSRF-Token': editor.csrfToken },
            body: JSON.stringify({ title: 'Editor Proj', description: 'Test Desc', link: 'https://devnaji.com' }),
        });
        assert.equal(eCreate.status, 201);
        const created = await eCreate.json();

        // Editor delete rejected (Admin only)
        const eDelete = await fetch(`${baseUrl}/projects/${created.data.id}`, {
            method: 'DELETE',
            headers: { Cookie: editor.cookies, 'X-CSRF-Token': editor.csrfToken },
        });
        assert.equal(eDelete.status, 403);

        // Admin delete succeeds
        const admin = await loginAs('admin@example.com', 'StrongPass123!');
        const aDelete = await fetch(`${baseUrl}/projects/${created.data.id}`, {
            method: 'DELETE',
            headers: { Cookie: admin.cookies, 'X-CSRF-Token': admin.csrfToken },
        });
        assert.equal(aDelete.status, 200);
    });

    it('Public reviews force pending status and inquiries validate & persist', async () => {
        const revRes = await fetch(`${baseUrl}/reviews`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Ali', rating: 5, comment: 'Great work!', status: 'approved' }),
        });
        assert.equal(revRes.status, 201);
        const revBody = await revRes.json();
        assert.equal(revBody.data.status, 'pending');

        const inqRes = await fetch(`${baseUrl}/inquiries`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Sara', email: 'sara@example.com', service: 'web', message: 'Need a site' }),
        });
        assert.equal(inqRes.status, 201);
        assert.equal(store.inquiries.length, 1);
    });

    it('Firebase-to-MySQL migration is idempotent across re-runs', async () => {
        const snapPath = 'C:/Users/ahmme/.gemini/antigravity/brain/fa27fc9d-6666-4ca9-8fb5-1d63d6a6812c/scratch/firebase_export_snapshot.json';
        const firstRun = await migrate({ snapshotPath: snapPath, dryRun: false });
        assert.equal(firstRun.imported.projects, 8);
        assert.equal(firstRun.skipped.projects, 0);
        assert.equal(firstRun.errors.length, 0);

        const secondRun = await migrate({ snapshotPath: snapPath, dryRun: false });
        assert.equal(secondRun.imported.projects, 0);
        assert.equal(secondRun.skipped.projects, 8);
        assert.equal(secondRun.mysqlAfter.projects, 8);
    });

    it('Staging Safety Guard refuses non-staging or mismatched DB names', () => {
        const prevEnv = env.nodeEnv;
        const prevDb = env.db.database;
        const prevExpected = process.env.EXPECTED_STAGING_DB;

        try {
            env.nodeEnv = 'production';
            assert.throws(() => assertStagingDatabase(), /NODE_ENV=production/);

            env.nodeEnv = 'staging';
            env.db.database = 'u219417849_devnaji';
            process.env.EXPECTED_STAGING_DB = 'u219417849_devnaji';
            assert.throws(() => assertStagingDatabase(), /does not contain 'staging' or 'test'/);

            env.db.database = 'u219417849_devnaji_staging';
            process.env.EXPECTED_STAGING_DB = 'u219417849_other_staging';
            assert.throws(() => assertStagingDatabase(), /does not match EXPECTED_STAGING_DB/);

            process.env.EXPECTED_STAGING_DB = 'u219417849_devnaji_staging';
            const ok = assertStagingDatabase();
            assert.equal(ok.database, 'u219417849_devnaji_staging');
        } finally {
            env.nodeEnv = prevEnv;
            env.db.database = prevDb;
            if (prevExpected === undefined) delete process.env.EXPECTED_STAGING_DB;
            else process.env.EXPECTED_STAGING_DB = prevExpected;
        }
    });

    it('Admin can upload project image and update site_settings (with CSRF)', async () => {
        const fs = require('node:fs');
        const admin = await loginAs('admin@example.com', 'StrongPass123!');

        // 1. Upload 1x1 PNG
        const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
        const form = new FormData();
        form.append('image', new Blob([pngBytes], { type: 'image/png' }), 'test.png');

        const upRes = await fetch(`${baseUrl}/projects/upload-image`, {
            method: 'POST',
            headers: { Cookie: admin.cookies, 'X-CSRF-Token': admin.csrfToken },
            body: form,
        });
        assert.equal(upRes.status, 201);
        const upJson = await upRes.json();
        assert.ok(upJson.data.path.startsWith('images/uploads/'));

        // Clean up uploaded test file
        const absPath = path.resolve(__dirname, '../../', upJson.data.path);
        if (fs.existsSync(absPath)) fs.unlinkSync(absPath);

        // 2. Update site_settings & verify public /settings hides notify_email
        const putRes = await fetch(`${baseUrl}/admin/settings`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Cookie: admin.cookies, 'X-CSRF-Token': admin.csrfToken },
            body: JSON.stringify({ site_name: 'DevNaji Pro', notify_email: 'alerts@devnaji.com' }),
        });
        assert.equal(putRes.status, 200);

        const pubRes = await fetch(`${baseUrl}/settings`);
        assert.equal(pubRes.status, 200);
        const pubJson = await pubRes.json();
        assert.equal(pubJson.data.site_name, 'DevNaji Pro');
        assert.equal(pubJson.data.notify_email, undefined);
    });

    it('Accounting calculates remaining amount and net profit accurately', async () => {
        const admin = await loginAs('admin@example.com', 'StrongPass123!');
        const crRes = await fetch(`${baseUrl}/admin/accounting`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: admin.cookies, 'X-CSRF-Token': admin.csrfToken },
            body: JSON.stringify({
                project_name: 'YODT Platform',
                client_name: 'YODT',
                currency: 'USD',
                agreed_price: 2000,
                collected_amount: 1500,
                expenses_amount: 300,
            }),
        });
        assert.equal(crRes.status, 201);
        const crJson = await crRes.json();
        assert.equal(crJson.data.remaining_amount, 500);
        assert.equal(crJson.data.net_profit, 1200);

        const listRes = await fetch(`${baseUrl}/admin/accounting`, { headers: { Cookie: admin.cookies } });
        assert.equal(listRes.status, 200);
        const listJson = await listRes.json();
        assert.equal(listJson.summary.netProfit, 1200);
        assert.equal(listJson.summary.totalRemaining, 500);
    });

    it('Quotations calculates subtotal, discount, and total_amount server-side', async () => {
        const admin = await loginAs('admin@example.com', 'StrongPass123!');
        const res = await fetch(`${baseUrl}/admin/quotations`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: admin.cookies, 'X-CSRF-Token': admin.csrfToken },
            body: JSON.stringify({
                client_name: 'Acme Corp',
                project_title: 'E-Commerce App',
                currency: 'USD',
                discount: 100,
                items: [
                    { title: 'Frontend', qty: 1, unit_price: 800 },
                    { title: 'Backend + MySQL', qty: 1, unit_price: 700 },
                ],
            }),
        });
        assert.equal(res.status, 201);
        const json = await res.json();
        assert.equal(json.data.subtotal, 1500);
        assert.equal(json.data.total_amount, 1400);
    });

    // ------------------------------------------------------------------
    // Regression tests for the 2026-12-20 audit fixes
    // ------------------------------------------------------------------
    it('Admin project list includes draft projects; public list does not', async () => {
        store.projects.push(
            { id: 901, title: 'Published P', description_ar: 'x', status: 'published', sort_order: 0, technologies: '[]', created_at: new Date() },
            { id: 902, title: 'Draft P', description_ar: 'x', status: 'draft', sort_order: 0, technologies: '[]', created_at: new Date() }
        );
        const viewer = await loginAs('viewer@example.com', 'StrongPass123!');
        const adminRes = await fetch(`${baseUrl}/admin/projects`, { headers: { Cookie: viewer.cookies } });
        assert.equal(adminRes.status, 200);
        const adminIds = (await adminRes.json()).data.map(p => p.id);
        assert.ok(adminIds.includes(902), 'draft must be visible to staff');

        const publicIds = (await (await fetch(`${baseUrl}/projects`)).json()).data.map(p => p.id);
        assert.ok(!publicIds.includes(902), 'draft must not be public');

        const anon = await fetch(`${baseUrl}/admin/projects`);
        assert.equal(anon.status, 401);
    });

    it('Rejects invalid task due_date and quotation valid_until with 400 (not 500)', async () => {
        const admin = await loginAs('admin@example.com', 'StrongPass123!');
        const h = { 'Content-Type': 'application/json', Cookie: admin.cookies, 'X-CSRF-Token': admin.csrfToken };
        const t = await fetch(`${baseUrl}/admin/tasks`, { method: 'POST', headers: h, body: JSON.stringify({ project_id: 1, title: 'T', due_date: '2026-02-31' }) });
        assert.equal(t.status, 400);
        const q = await fetch(`${baseUrl}/admin/quotations`, {
            method: 'POST', headers: h,
            body: JSON.stringify({ client_name: 'A', project_title: 'B', valid_until: 'tomorrow', items: [{ title: 'x', qty: 1, unit_price: 1 }] }),
        });
        assert.equal(q.status, 400);
    });

    it('Accounting quick entries increment the stored amounts server-side', async () => {
        const admin = await loginAs('admin@example.com', 'StrongPass123!');
        const h = { 'Content-Type': 'application/json', Cookie: admin.cookies, 'X-CSRF-Token': admin.csrfToken };
        const cr = await (await fetch(`${baseUrl}/admin/accounting`, {
            method: 'POST', headers: h, body: JSON.stringify({ project_name: 'Inc', agreed_price: 1000, collected_amount: 100, expenses_amount: 10 }),
        })).json();
        const id = cr.data.id;
        await fetch(`${baseUrl}/admin/accounting/${id}`, { method: 'PUT', headers: h, body: JSON.stringify({ add_collected: 250 }) });
        const up = await (await fetch(`${baseUrl}/admin/accounting/${id}`, { method: 'PUT', headers: h, body: JSON.stringify({ add_expenses: 15.5 }) })).json();
        assert.equal(up.data.collected_amount, 350);
        assert.equal(up.data.expenses_amount, 25.5);
        assert.equal(up.data.net_profit, 324.5);
    });

    it('Malformed JSON returns 400 and internal docs/manifests are not served', async () => {
        const bad = await fetch(`${baseUrl}/inquiries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
        assert.equal(bad.status, 400);
        const root = baseUrl.replace('/api/v1', '');
        for (const p of ['/docs/PROJECT_DISCOVERY_REPORT.md', '/package.json', '/backend/.env']) {
            const r = await fetch(root + p);
            assert.equal(r.status, 404, p + ' must not be served');
        }
    });

    it('Audit log IP uses the proxy-appended hop, not the client-supplied X-Forwarded-For value', async () => {
        const csrf = await fetch(`${baseUrl}/auth/csrf`);
        const token = (await csrf.json()).csrfToken;
        const cookie = csrf.headers.get('set-cookie').split(';')[0];
        await fetch(`${baseUrl}/auth/login`, {
            method: 'POST',
            // left-most value is attacker-controlled; right-most is what the single trusted proxy appended
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token, Cookie: cookie, 'X-Forwarded-For': '6.6.6.6, 1.2.3.4' },
            body: JSON.stringify({ email: 'nobody@example.com', password: 'wrongpass' }),
        });
        const failed = store.audit_logs.filter(l => l.action === 'AUTH_LOGIN_FAILED').pop();
        assert.ok(failed, 'failed login audited');
        assert.equal(failed.ip_address, '1.2.3.4');
    });
});

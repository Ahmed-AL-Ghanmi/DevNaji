/**
 * Phase 2 workspace endpoints: dashboard aggregates, live notifications, global search,
 * notes, calendar/events, user preferences, staff list and task templates.
 * Every figure is computed from real rows — nothing here is a placeholder.
 */
const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, parseOptionalDate } = require('../utils/validators');
const { logAudit } = require('../utils/audit');

const toInt = (v) => {
    const n = parseInt(v, 10);
    return Number.isInteger(n) && n > 0 ? n : null;
};
const num = (v) => Math.round(Number(v || 0) * 100) / 100;
const likeTerm = (q) => `%${String(q).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function parseJson(val, fallback) {
    if (val === null || val === undefined) return fallback;
    if (typeof val === 'object') return val;
    try { return JSON.parse(val); } catch { return fallback; }
}

/** 'YYYY-MM-DD HH:MM[:SS]' or ISO → 'YYYY-MM-DD HH:MM:SS'; null if empty; undefined if invalid */
function parseDateTime(val) {
    if (val === null || val === undefined || val === '') return null;
    const s = String(val).trim().replace('T', ' ').slice(0, 19);
    const m = /^(\d{4}-\d{2}-\d{2})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    if (!m || parseOptionalDate(m[1]) === undefined) return undefined;
    const [hh, mm, ss] = [m[2] || '00', m[3] || '00', m[4] || '00'];
    if (+hh > 23 || +mm > 59 || +ss > 59) return undefined;
    return `${m[1]} ${hh}:${mm}:${ss}`;
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
exports.dashboard = async (req, res, next) => {
    try {
        const [projects, inquiries, clients, tasks, reviews, finances] = await Promise.all([
            db.query('SELECT status, COUNT(*) AS cnt FROM projects GROUP BY status'),
            db.query('SELECT status, COUNT(*) AS cnt FROM inquiries GROUP BY status'),
            db.query('SELECT status, COUNT(*) AS cnt FROM clients GROUP BY status'),
            db.query('SELECT status, COUNT(*) AS cnt FROM tasks WHERE archived_at IS NULL GROUP BY status'),
            db.query('SELECT status, COUNT(*) AS cnt FROM reviews GROUP BY status'),
            db.query(`SELECT currency, SUM(agreed_price) AS agreed, SUM(collected_amount) AS collected,
                             SUM(expenses_amount) AS expenses, COUNT(*) AS records
                      FROM project_finances GROUP BY currency`),
        ]);
        const byStatus = (rows) => rows.reduce((a, r) => ({ ...a, [r.status]: Number(r.cnt) }), {});

        const [overdue] = await db.query(
            `SELECT COUNT(*) AS cnt FROM tasks
             WHERE archived_at IS NULL AND status <> 'done' AND due_date IS NOT NULL AND due_date < CURDATE()`
        );
        const [newWeek] = await db.query(
            'SELECT COUNT(*) AS cnt FROM inquiries WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)'
        );

        const deadlines = await db.query(
            `SELECT * FROM (
                SELECT 'task' AS kind, t.id, t.title, t.due_date AS date, t.priority AS meta, p.title AS context
                FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
                WHERE t.archived_at IS NULL AND t.status <> 'done' AND t.due_date IS NOT NULL
                  AND t.due_date <= DATE_ADD(CURDATE(), INTERVAL 14 DAY)
                UNION ALL
                SELECT 'follow_up', i.id, i.name, i.follow_up_at, i.priority, i.service
                FROM inquiries i
                WHERE i.follow_up_at IS NOT NULL AND i.status NOT IN ('won', 'closed')
                  AND i.follow_up_at <= DATE_ADD(CURDATE(), INTERVAL 14 DAY)
                UNION ALL
                SELECT 'event', e.id, e.title, DATE(e.starts_at), e.type, NULL
                FROM events e
                WHERE e.starts_at >= CURDATE() AND e.starts_at <= DATE_ADD(CURDATE(), INTERVAL 14 DAY)
                UNION ALL
                SELECT 'quotation', q.id, q.project_title, q.valid_until, q.status, q.client_name
                FROM quotations q
                WHERE q.valid_until IS NOT NULL AND q.status IN ('draft', 'sent')
                  AND q.valid_until BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 14 DAY)
             ) d ORDER BY d.date ASC LIMIT 12`
        );

        const activity = await db.query(
            `SELECT a.id, a.action, a.entity_type, a.entity_id, a.created_at, u.name AS user_name
             FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
             WHERE a.action NOT LIKE 'AUTH_%'
             ORDER BY a.created_at DESC LIMIT 10`
        );

        // Last 6 calendar months: dated ledger transactions + new inquiries
        const monthlyFinance = await db.query(
            `SELECT DATE_FORMAT(t.occurred_on, '%Y-%m') AS month, f.currency, t.type, SUM(t.amount) AS total
             FROM finance_transactions t JOIN project_finances f ON f.id = t.finance_id
             WHERE t.occurred_on >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
             GROUP BY month, f.currency, t.type ORDER BY month`
        );
        const monthlyInquiries = await db.query(
            `SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, COUNT(*) AS cnt FROM inquiries
             WHERE created_at >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
             GROUP BY month ORDER BY month`
        );

        const finance = finances.map(f => ({
            currency: f.currency,
            records: Number(f.records),
            agreed: num(f.agreed),
            collected: num(f.collected),
            expenses: num(f.expenses),
            outstanding: num(Number(f.agreed) - Number(f.collected)),
            net_profit: num(Number(f.collected) - Number(f.expenses)),
        }));

        res.json({
            success: true,
            data: {
                projects: byStatus(projects),
                inquiries: { ...byStatus(inquiries), new_last_7_days: Number(newWeek.cnt) },
                clients: byStatus(clients),
                tasks: { ...byStatus(tasks), overdue: Number(overdue.cnt) },
                reviews: byStatus(reviews),
                finance,
                deadlines,
                activity,
                monthly: {
                    finance: monthlyFinance.map(r => ({ ...r, total: num(r.total) })),
                    inquiries: monthlyInquiries.map(r => ({ month: r.month, count: Number(r.cnt) })),
                },
            },
        });
    } catch (err) {
        next(err);
    }
};

// ---------------------------------------------------------------------------
// Notifications (derived live; read state per user)
// ---------------------------------------------------------------------------
const NOTIF_TYPES = ['inquiry', 'task_overdue', 'task_due', 'review', 'follow_up', 'event', 'quotation'];

async function loadPrefs(userId) {
    const rows = await db.query('SELECT prefs FROM user_preferences WHERE user_id = ? LIMIT 1', [userId]);
    return parseJson(rows[0]?.prefs, {});
}

async function buildNotifications(userId) {
    const prefs = await loadPrefs(userId);
    const enabled = { ...Object.fromEntries(NOTIF_TYPES.map(t => [t, true])), ...(prefs.notifications || {}) };

    const items = [];
    const push = (type, key, title, body, date, link) => {
        if (enabled[type]) items.push({ type, key, title, body, date, link });
    };

    const [inq, overdue, due, revs, follow, evts, quotes] = await Promise.all([
        db.query("SELECT id, name, service, created_at FROM inquiries WHERE status = 'new' ORDER BY created_at DESC LIMIT 20"),
        db.query(`SELECT id, title, due_date FROM tasks WHERE archived_at IS NULL AND status <> 'done'
                  AND due_date < CURDATE() ORDER BY due_date LIMIT 20`),
        db.query(`SELECT id, title, due_date FROM tasks WHERE archived_at IS NULL AND status <> 'done'
                  AND due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 2 DAY) ORDER BY due_date LIMIT 20`),
        db.query("SELECT id, name, rating, created_at FROM reviews WHERE status = 'pending' ORDER BY created_at DESC LIMIT 20"),
        db.query(`SELECT id, name, follow_up_at FROM inquiries WHERE follow_up_at IS NOT NULL
                  AND follow_up_at <= CURDATE() AND status NOT IN ('won', 'closed') ORDER BY follow_up_at LIMIT 20`),
        db.query(`SELECT id, title, starts_at FROM events WHERE starts_at BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL 1 DAY)
                  ORDER BY starts_at LIMIT 20`),
        db.query(`SELECT id, quote_number, client_name, valid_until FROM quotations WHERE status IN ('draft', 'sent')
                  AND valid_until BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 3 DAY) LIMIT 20`),
    ]);

    inq.forEach(r => push('inquiry', `inquiry:${r.id}`, r.name, r.service, r.created_at, `inquiries:${r.id}`));
    overdue.forEach(r => push('task_overdue', `task-overdue:${r.id}`, r.title, null, r.due_date, `tasks:${r.id}`));
    due.forEach(r => push('task_due', `task-due:${r.id}`, r.title, null, r.due_date, `tasks:${r.id}`));
    revs.forEach(r => push('review', `review:${r.id}`, r.name, `${r.rating}★`, r.created_at, `reviews:${r.id}`));
    follow.forEach(r => push('follow_up', `follow-up:${r.id}:${String(r.follow_up_at).slice(0, 10)}`, r.name, null, r.follow_up_at, `inquiries:${r.id}`));
    evts.forEach(r => push('event', `event:${r.id}`, r.title, null, r.starts_at, `calendar:${r.id}`));
    quotes.forEach(r => push('quotation', `quote:${r.id}`, r.quote_number, r.client_name, r.valid_until, `inquiries:q${r.id}`));

    const reads = await db.query('SELECT notif_key FROM notification_reads WHERE user_id = ?', [userId]);
    const readSet = new Set(reads.map(r => r.notif_key));
    items.forEach(it => { it.read = readSet.has(it.key); });
    items.sort((a, b) => (a.read - b.read) || (new Date(b.date) - new Date(a.date)));
    return items;
}

exports.notifications = async (req, res, next) => {
    try {
        const items = await buildNotifications(req.user.id);
        res.json({ success: true, data: items, unread: items.filter(i => !i.read).length });
    } catch (err) {
        next(err);
    }
};

exports.markNotificationsRead = async (req, res, next) => {
    try {
        let keys = Array.isArray(req.body?.keys) ? req.body.keys : [];
        if (req.body?.all === true) {
            keys = (await buildNotifications(req.user.id)).map(i => i.key);
        }
        keys = keys.map(k => cleanString(k, 80)).filter(Boolean).slice(0, 200);
        for (const key of keys) {
            await db.query(
                'INSERT INTO notification_reads (user_id, notif_key) VALUES (?, ?) ON DUPLICATE KEY UPDATE read_at = NOW()',
                [req.user.id, key]
            );
        }
        res.json({ success: true, marked: keys.length });
    } catch (err) {
        next(err);
    }
};

// ---------------------------------------------------------------------------
// Global search
// ---------------------------------------------------------------------------
exports.search = async (req, res, next) => {
    try {
        const q = cleanString(req.query.q, 100);
        if (q.length < 2) return res.json({ success: true, data: [] });
        const t = likeTerm(q);
        const uid = req.user.id;

        const [projects, clients, inquiries, tasks, notes, ledger, quotes] = await Promise.all([
            db.query(`SELECT id, title, status FROM projects WHERE title LIKE ? OR title_en LIKE ? OR category LIKE ?
                      ORDER BY updated_at DESC LIMIT 6`, [t, t, t]),
            db.query(`SELECT id, name, company FROM clients WHERE name LIKE ? OR company LIKE ? OR email LIKE ? OR phone LIKE ?
                      ORDER BY updated_at DESC LIMIT 6`, [t, t, t, t]),
            db.query(`SELECT id, name, service, status FROM inquiries WHERE name LIKE ? OR email LIKE ? OR phone LIKE ? OR message LIKE ?
                      ORDER BY created_at DESC LIMIT 6`, [t, t, t, t]),
            db.query(`SELECT id, title, status FROM tasks WHERE archived_at IS NULL AND (title LIKE ? OR description LIKE ?)
                      ORDER BY updated_at DESC LIMIT 6`, [t, t]),
            db.query(`SELECT id, title, folder FROM notes WHERE (is_private = 0 OR user_id = ?) AND archived_at IS NULL
                      AND (title LIKE ? OR body LIKE ?) ORDER BY updated_at DESC LIMIT 6`, [uid, t, t]),
            db.query(`SELECT id, project_name, client_name FROM project_finances WHERE project_name LIKE ? OR client_name LIKE ?
                      ORDER BY updated_at DESC LIMIT 6`, [t, t]),
            db.query(`SELECT id, quote_number, client_name FROM quotations WHERE quote_number LIKE ? OR client_name LIKE ? OR project_title LIKE ?
                      ORDER BY created_at DESC LIMIT 6`, [t, t, t]),
        ]);

        const out = [
            ...projects.map(r => ({ type: 'project', id: r.id, title: r.title, sub: r.status })),
            ...clients.map(r => ({ type: 'client', id: r.id, title: r.name, sub: r.company })),
            ...inquiries.map(r => ({ type: 'inquiry', id: r.id, title: r.name, sub: `${r.service} · ${r.status}` })),
            ...tasks.map(r => ({ type: 'task', id: r.id, title: r.title, sub: r.status })),
            ...notes.map(r => ({ type: 'note', id: r.id, title: r.title, sub: r.folder })),
            ...ledger.map(r => ({ type: 'ledger', id: r.id, title: r.project_name, sub: r.client_name })),
            ...quotes.map(r => ({ type: 'quotation', id: r.id, title: r.quote_number, sub: r.client_name })),
        ];
        res.json({ success: true, data: out });
    } catch (err) {
        next(err);
    }
};

// ---------------------------------------------------------------------------
// Notes (private notes are visible to their owner only)
// ---------------------------------------------------------------------------
async function getVisibleNote(id, userId) {
    const rows = await db.query('SELECT * FROM notes WHERE id = ? LIMIT 1', [id]);
    const note = rows[0];
    if (!note || (note.is_private && note.user_id !== userId)) return null;
    return note;
}

exports.listNotes = async (req, res, next) => {
    try {
        const archived = req.query.archived === '1';
        const rows = await db.query(
            `SELECT n.*, u.name AS author FROM notes n LEFT JOIN users u ON u.id = n.user_id
             WHERE (n.is_private = 0 OR n.user_id = ?) AND ${archived ? 'n.archived_at IS NOT NULL' : 'n.archived_at IS NULL'}
             ORDER BY n.is_favorite DESC, n.updated_at DESC`,
            [req.user.id]
        );
        res.json({ success: true, data: rows });
    } catch (err) {
        next(err);
    }
};

exports.createNote = async (req, res, next) => {
    try {
        const b = req.body || {};
        const title = cleanString(b.title, 200);
        if (!title) return next(new AppError('Note title is required.', 400));
        const result = await db.query(
            `INSERT INTO notes (user_id, title, body, folder, is_favorite, is_private) VALUES (?, ?, ?, ?, ?, ?)`,
            [req.user.id, title, cleanString(b.body, 60000) || null, cleanString(b.folder, 80) || null,
                b.is_favorite ? 1 : 0, b.is_private ? 1 : 0]
        );
        await logAudit({ userId: req.user.id, action: 'NOTE_CREATE', entityType: 'note', entityId: result.insertId, ipAddress: getClientIp(req) });
        const [created] = await db.query('SELECT * FROM notes WHERE id = ?', [result.insertId]);
        res.status(201).json({ success: true, data: created });
    } catch (err) {
        next(err);
    }
};

exports.updateNote = async (req, res, next) => {
    try {
        const id = toInt(req.params.id);
        if (!id) return next(new AppError('Invalid note ID.', 400));
        const note = await getVisibleNote(id, req.user.id);
        if (!note) return next(new AppError('Note not found.', 404));
        // Only the author or an admin may edit a shared note
        if (note.user_id !== req.user.id && req.user.role !== 'admin') {
            return next(new AppError('Only the author can edit this note.', 403));
        }
        const b = req.body || {};
        const archivedAt = b.archived === undefined ? note.archived_at : (b.archived ? new Date() : null);
        await db.query(
            `UPDATE notes SET title = ?, body = ?, folder = ?, is_favorite = ?, is_private = ?, archived_at = ? WHERE id = ?`,
            [
                cleanString(b.title ?? note.title, 200) || note.title,
                b.body !== undefined ? (cleanString(b.body, 60000) || null) : note.body,
                b.folder !== undefined ? (cleanString(b.folder, 80) || null) : note.folder,
                b.is_favorite !== undefined ? (b.is_favorite ? 1 : 0) : note.is_favorite,
                // privacy can only be changed by the author
                b.is_private !== undefined && note.user_id === req.user.id ? (b.is_private ? 1 : 0) : note.is_private,
                archivedAt,
                id,
            ]
        );
        const [updated] = await db.query('SELECT * FROM notes WHERE id = ?', [id]);
        res.json({ success: true, data: updated });
    } catch (err) {
        next(err);
    }
};

exports.deleteNote = async (req, res, next) => {
    try {
        const id = toInt(req.params.id);
        if (!id) return next(new AppError('Invalid note ID.', 400));
        const note = await getVisibleNote(id, req.user.id);
        if (!note) return next(new AppError('Note not found.', 404));
        if (note.user_id !== req.user.id && req.user.role !== 'admin') {
            return next(new AppError('Only the author can delete this note.', 403));
        }
        await db.query('DELETE FROM notes WHERE id = ?', [id]);
        await logAudit({ userId: req.user.id, action: 'NOTE_DELETE', entityType: 'note', entityId: id, ipAddress: getClientIp(req) });
        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

// ---------------------------------------------------------------------------
// Calendar: own events + task deadlines + inquiry follow-ups + quotation expiry
// ---------------------------------------------------------------------------
const EVENT_TYPES = ['meeting', 'appointment', 'reminder', 'deadline'];
const RECURRENCE = ['none', 'daily', 'weekly', 'monthly'];

const DAY_MS = 86400000;
const MAX_OCCURRENCES = 500; // the calendar range is capped at 400 days, so this is never the limiting factor

/** Occurrence n of a monthly event: same day-of-month as the start, clamped to short months (Jan 31 → Feb 28 → Mar 31) */
function monthlyOccurrence(start, n) {
    const y = start.getUTCFullYear();
    const m = start.getUTCMonth() + n;
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(start.getUTCDate(), lastDay),
        start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds()));
}

/** Expands a recurring event into its occurrences inside [from, to], however long ago it started */
function expandRecurring(ev, from, to) {
    const out = [];
    // mysql2 returns DATETIME as a Date (pool timezone 'Z'); plain strings are treated as UTC too
    const start = ev.starts_at instanceof Date
        ? new Date(ev.starts_at.getTime())
        : new Date(String(ev.starts_at).replace(' ', 'T') + (String(ev.starts_at).endsWith('Z') ? '' : 'Z'));
    if (Number.isNaN(start.getTime()) || start > to) return out;
    const push = (d) => out.push({ ...ev, starts_at: d.toISOString(), occurrence: true });

    if (ev.recurrence === 'monthly') {
        // jump straight to the month before `from` instead of walking from the start date
        let n = Math.max(0, (from.getUTCFullYear() - start.getUTCFullYear()) * 12 + (from.getUTCMonth() - start.getUTCMonth()) - 1);
        for (let cur = monthlyOccurrence(start, n); cur <= to && out.length < MAX_OCCURRENCES; cur = monthlyOccurrence(start, ++n)) {
            if (cur >= from) push(cur);
        }
        return out;
    }

    const stepMs = ({ daily: 1, weekly: 7 }[ev.recurrence] || 0) * DAY_MS;
    if (!stepMs) return out;
    // first occurrence on or after `from`
    const skip = start < from ? Math.ceil((from - start) / stepMs) : 0;
    for (let cur = new Date(start.getTime() + skip * stepMs); cur <= to && out.length < MAX_OCCURRENCES; cur = new Date(cur.getTime() + stepMs)) {
        push(cur);
    }
    return out;
}

exports.calendar = async (req, res, next) => {
    try {
        const from = parseOptionalDate(req.query.from);
        const to = parseOptionalDate(req.query.to);
        if (!from || !to) return next(new AppError('from and to (YYYY-MM-DD) are required.', 400));
        const fromD = new Date(`${from}T00:00:00Z`);
        const toD = new Date(`${to}T23:59:59Z`);
        if (toD < fromD || (toD - fromD) > 400 * 86400000) return next(new AppError('Invalid date range.', 400));

        const [single, recurring, tasks, follow, quotes] = await Promise.all([
            db.query(`SELECT * FROM events WHERE recurrence = 'none' AND starts_at BETWEEN ? AND ? ORDER BY starts_at`,
                [`${from} 00:00:00`, `${to} 23:59:59`]),
            db.query(`SELECT * FROM events WHERE recurrence <> 'none' AND starts_at <= ?`, [`${to} 23:59:59`]),
            db.query(`SELECT t.id, t.title, t.due_date, t.status, t.priority, p.title AS project_title
                      FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
                      WHERE t.archived_at IS NULL AND t.due_date BETWEEN ? AND ?`, [from, to]),
            db.query(`SELECT id, name, follow_up_at, status FROM inquiries WHERE follow_up_at BETWEEN ? AND ?`, [from, to]),
            db.query(`SELECT id, quote_number, client_name, valid_until FROM quotations WHERE valid_until BETWEEN ? AND ?`, [from, to]),
        ]);

        const items = [
            ...single.map(e => ({ source: 'event', id: e.id, title: e.title, type: e.type, start: e.starts_at, end: e.ends_at, all_day: Boolean(e.all_day), description: e.description, recurrence: e.recurrence, client_id: e.client_id })),
            ...recurring.flatMap(e => expandRecurring(e, fromD, toD)).map(e => ({ source: 'event', id: e.id, title: e.title, type: e.type, start: e.starts_at, end: null, all_day: Boolean(e.all_day), description: e.description, recurrence: e.recurrence, client_id: e.client_id })),
            ...tasks.map(t => ({ source: 'task', id: t.id, title: t.title, type: 'deadline', start: t.due_date, all_day: true, status: t.status, priority: t.priority, context: t.project_title })),
            ...follow.map(i => ({ source: 'follow_up', id: i.id, title: i.name, type: 'reminder', start: i.follow_up_at, all_day: true, status: i.status })),
            ...quotes.map(q => ({ source: 'quotation', id: q.id, title: q.quote_number, type: 'deadline', start: q.valid_until, all_day: true, context: q.client_name })),
        ];
        res.json({ success: true, data: items });
    } catch (err) {
        next(err);
    }
};

// mysql2 returns DATETIME columns as Date objects (pool timezone 'Z'): turn them back into wall-clock strings
const storedDateTime = (v) => (v instanceof Date ? v.toISOString().slice(0, 19).replace('T', ' ') : v);

function readEventBody(b, existing = {}) {
    const title = cleanString(b.title ?? existing.title, 200);
    if (!title) throw new AppError('Event title is required.', 400);
    const startsAt = parseDateTime(b.starts_at ?? storedDateTime(existing.starts_at));
    if (!startsAt) throw new AppError('Valid starts_at is required (YYYY-MM-DD HH:MM).', 400);
    const endsAt = b.ends_at !== undefined ? parseDateTime(b.ends_at) : (storedDateTime(existing.ends_at) ?? null);
    if (endsAt === undefined) throw new AppError('Invalid ends_at.', 400);
    if (endsAt && endsAt < startsAt) throw new AppError('ends_at must be after starts_at.', 400);
    return {
        title,
        description: b.description !== undefined ? (cleanString(b.description, 3000) || null) : (existing.description ?? null),
        type: EVENT_TYPES.includes(b.type) ? b.type : (existing.type || 'meeting'),
        starts_at: startsAt,
        ends_at: endsAt,
        all_day: b.all_day !== undefined ? (b.all_day ? 1 : 0) : (existing.all_day ?? 0),
        recurrence: RECURRENCE.includes(b.recurrence) ? b.recurrence : (existing.recurrence || 'none'),
        client_id: b.client_id !== undefined ? toInt(b.client_id) : (existing.client_id ?? null),
    };
}

exports.createEvent = async (req, res, next) => {
    try {
        const e = readEventBody(req.body || {});
        const result = await db.query(
            `INSERT INTO events (title, description, type, starts_at, ends_at, all_day, recurrence, client_id, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [e.title, e.description, e.type, e.starts_at, e.ends_at, e.all_day, e.recurrence, e.client_id, req.user.id]
        );
        await logAudit({ userId: req.user.id, action: 'EVENT_CREATE', entityType: 'event', entityId: result.insertId, ipAddress: getClientIp(req) });
        const [created] = await db.query('SELECT * FROM events WHERE id = ?', [result.insertId]);
        res.status(201).json({ success: true, data: created });
    } catch (err) {
        next(err);
    }
};

exports.updateEvent = async (req, res, next) => {
    try {
        const id = toInt(req.params.id);
        if (!id) return next(new AppError('Invalid event ID.', 400));
        const rows = await db.query('SELECT * FROM events WHERE id = ? LIMIT 1', [id]);
        if (!rows[0]) return next(new AppError('Event not found.', 404));
        const e = readEventBody(req.body || {}, rows[0]);
        await db.query(
            `UPDATE events SET title = ?, description = ?, type = ?, starts_at = ?, ends_at = ?, all_day = ?, recurrence = ?, client_id = ? WHERE id = ?`,
            [e.title, e.description, e.type, e.starts_at, e.ends_at, e.all_day, e.recurrence, e.client_id, id]
        );
        await logAudit({ userId: req.user.id, action: 'EVENT_UPDATE', entityType: 'event', entityId: id, ipAddress: getClientIp(req) });
        const [updated] = await db.query('SELECT * FROM events WHERE id = ?', [id]);
        res.json({ success: true, data: updated });
    } catch (err) {
        next(err);
    }
};

exports.deleteEvent = async (req, res, next) => {
    try {
        const id = toInt(req.params.id);
        if (!id) return next(new AppError('Invalid event ID.', 400));
        const result = await db.query('DELETE FROM events WHERE id = ?', [id]);
        if (result.affectedRows === 0) return next(new AppError('Event not found.', 404));
        await logAudit({ userId: req.user.id, action: 'EVENT_DELETE', entityType: 'event', entityId: id, ipAddress: getClientIp(req) });
        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

// ---------------------------------------------------------------------------
// Preferences (theme, language, widgets, notification types, recent items)
// ---------------------------------------------------------------------------
const PREF_KEYS = {
    theme: v => (['light', 'dark', 'system'].includes(v) ? v : undefined),
    language: v => (['ar', 'en', 'tr'].includes(v) ? v : undefined),
    sidebar_collapsed: v => Boolean(v),
    widgets: v => (Array.isArray(v) ? v.map(x => cleanString(x, 40)).filter(Boolean).slice(0, 20) : undefined),
    notifications: v => (v && typeof v === 'object'
        ? Object.fromEntries(NOTIF_TYPES.filter(t => t in v).map(t => [t, Boolean(v[t])]))
        : undefined),
    recent: v => (Array.isArray(v)
        ? v.slice(0, 12).map(r => ({ type: cleanString(r?.type, 20), id: toInt(r?.id), title: cleanString(r?.title, 120) })).filter(r => r.type && r.id)
        : undefined),
    favorites: v => (Array.isArray(v)
        ? v.slice(0, 30).map(r => ({ type: cleanString(r?.type, 20), id: toInt(r?.id), title: cleanString(r?.title, 120) })).filter(r => r.type && r.id)
        : undefined),
};

exports.getPreferences = async (req, res, next) => {
    try {
        res.json({ success: true, data: await loadPrefs(req.user.id) });
    } catch (err) {
        next(err);
    }
};

exports.updatePreferences = async (req, res, next) => {
    try {
        const current = await loadPrefs(req.user.id);
        const b = req.body || {};
        for (const [key, sanitize] of Object.entries(PREF_KEYS)) {
            if (b[key] === undefined) continue;
            const val = sanitize(b[key]);
            if (val !== undefined) current[key] = val;
        }
        await db.query(
            `INSERT INTO user_preferences (user_id, prefs) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE prefs = VALUES(prefs)`,
            [req.user.id, JSON.stringify(current)]
        );
        res.json({ success: true, data: current });
    } catch (err) {
        next(err);
    }
};

// ---------------------------------------------------------------------------
// Staff list (for task assignment)
// ---------------------------------------------------------------------------
exports.listUsers = async (_req, res, next) => {
    try {
        const rows = await db.query("SELECT id, name, role FROM users WHERE status = 'active' ORDER BY name");
        res.json({ success: true, data: rows });
    } catch (err) {
        next(err);
    }
};

// ---------------------------------------------------------------------------
// Task templates
// ---------------------------------------------------------------------------
function normalizeTemplateItems(items) {
    if (!Array.isArray(items)) return [];
    return items.slice(0, 50).map(it => ({
        title: cleanString(it?.title, 200),
        priority: ['low', 'medium', 'high', 'urgent'].includes(it?.priority) ? it.priority : 'medium',
        offset_days: Math.max(0, Math.min(365, parseInt(it?.offset_days, 10) || 0)),
    })).filter(it => it.title);
}

exports.listTemplates = async (_req, res, next) => {
    try {
        const rows = await db.query('SELECT * FROM task_templates ORDER BY name');
        res.json({ success: true, data: rows.map(r => ({ ...r, items: parseJson(r.items, []) })) });
    } catch (err) {
        next(err);
    }
};

exports.createTemplate = async (req, res, next) => {
    try {
        const name = cleanString(req.body?.name, 150);
        const items = normalizeTemplateItems(req.body?.items);
        if (!name || items.length === 0) return next(new AppError('Template name and at least one item are required.', 400));
        const result = await db.query('INSERT INTO task_templates (name, items, created_by) VALUES (?, ?, ?)',
            [name, JSON.stringify(items), req.user.id]);
        res.status(201).json({ success: true, data: { id: result.insertId, name, items } });
    } catch (err) {
        next(err);
    }
};

exports.deleteTemplate = async (req, res, next) => {
    try {
        const id = toInt(req.params.id);
        if (!id) return next(new AppError('Invalid template ID.', 400));
        const result = await db.query('DELETE FROM task_templates WHERE id = ?', [id]);
        if (result.affectedRows === 0) return next(new AppError('Template not found.', 404));
        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

exports.applyTemplate = async (req, res, next) => {
    try {
        const id = toInt(req.params.id);
        if (!id) return next(new AppError('Invalid template ID.', 400));
        const rows = await db.query('SELECT * FROM task_templates WHERE id = ? LIMIT 1', [id]);
        if (!rows[0]) return next(new AppError('Template not found.', 404));
        const projectId = req.body?.project_id ? toInt(req.body.project_id) : null;
        const start = parseOptionalDate(req.body?.start_date) || new Date().toISOString().slice(0, 10);
        const items = parseJson(rows[0].items, []);
        const created = await db.withTransaction(async conn => {
            const ids = [];
            for (const it of items) {
                const due = new Date(`${start}T00:00:00Z`);
                due.setUTCDate(due.getUTCDate() + (it.offset_days || 0));
                const [r] = await conn.execute(
                    `INSERT INTO tasks (project_id, title, status, priority, due_date) VALUES (?, ?, 'todo', ?, ?)`,
                    [projectId, it.title, it.priority || 'medium', due.toISOString().slice(0, 10)]
                );
                ids.push(r.insertId);
            }
            return ids;
        });
        await logAudit({ userId: req.user.id, action: 'TASK_TEMPLATE_APPLY', entityType: 'task_template', entityId: id, details: { count: created.length, projectId }, ipAddress: getClientIp(req) });
        res.status(201).json({ success: true, data: { created: created.length, ids: created } });
    } catch (err) {
        next(err);
    }
};

exports._internal = { parseDateTime, expandRecurring, likeTerm };

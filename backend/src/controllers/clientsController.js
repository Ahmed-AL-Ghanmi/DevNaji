const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, isValidEmail } = require('../utils/validators');
const { logAudit } = require('../utils/audit');

exports.list = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT c.*,
                (SELECT COUNT(*) FROM inquiries i WHERE i.client_id = c.id) AS inquiry_count,
                (SELECT MAX(a.occurred_at) FROM client_activities a WHERE a.client_id = c.id) AS last_contact_at
             FROM clients c ORDER BY c.created_at DESC`
        );
        res.json({ success: true, data: rows });
    } catch (err) {
        next(err);
    }
};

exports.create = async (req, res, next) => {
    try {
        const b = req.body || {};
        const name = cleanString(b.name, 150);
        if (!name) return next(new AppError('Client name is required.', 400));

        const email = b.email ? cleanString(b.email, 190) : null;
        if (email && !isValidEmail(email)) return next(new AppError('Invalid email.', 400));

        const status = ['lead', 'active', 'inactive', 'archived'].includes(b.status) ? b.status : 'lead';

        const result = await db.query(
            `INSERT INTO clients (name, company, email, phone, country, address, notes, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                name,
                cleanString(b.company, 150) || null,
                email,
                cleanString(b.phone, 50) || null,
                cleanString(b.country, 100) || null,
                cleanString(b.address, 255) || null,
                cleanString(b.notes, 5000) || null,
                status,
            ]
        );

        await logAudit({
            userId: req.user.id,
            action: 'CLIENT_CREATE',
            entityType: 'client',
            entityId: result.insertId,
            ipAddress: getClientIp(req),
        });

        const [created] = await db.query('SELECT * FROM clients WHERE id = ?', [result.insertId]);
        res.status(201).json({ success: true, data: created });
    } catch (err) {
        next(err);
    }
};

exports.update = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return next(new AppError('Invalid client ID.', 400));

        const existing = await db.query('SELECT * FROM clients WHERE id = ? LIMIT 1', [id]);
        if (!existing[0]) return next(new AppError('Client not found.', 404));

        const b = req.body || {};
        const status = ['lead', 'active', 'inactive', 'archived'].includes(b.status) ? b.status : existing[0].status;
        const email = cleanString(b.email ?? existing[0].email, 190) || null;
        if (b.email !== undefined && email && !isValidEmail(email)) return next(new AppError('Invalid email.', 400));

        await db.query(
            `UPDATE clients SET name = ?, company = ?, email = ?, phone = ?, country = ?, address = ?, notes = ?, status = ?
             WHERE id = ?`,
            [
                cleanString(b.name ?? existing[0].name, 150),
                cleanString(b.company ?? existing[0].company, 150) || null,
                email,
                cleanString(b.phone ?? existing[0].phone, 50) || null,
                cleanString(b.country ?? existing[0].country, 100) || null,
                cleanString(b.address ?? existing[0].address, 255) || null,
                cleanString(b.notes ?? existing[0].notes, 5000) || null,
                status,
                id,
            ]
        );

        await logAudit({
            userId: req.user.id,
            action: 'CLIENT_UPDATE',
            entityType: 'client',
            entityId: id,
            ipAddress: getClientIp(req),
        });

        const [updated] = await db.query('SELECT * FROM clients WHERE id = ?', [id]);
        res.json({ success: true, data: updated });
    } catch (err) {
        next(err);
    }
};

exports.remove = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return next(new AppError('Invalid client ID.', 400));

        const result = await db.query('DELETE FROM clients WHERE id = ?', [id]);
        if (result.affectedRows === 0) return next(new AppError('Client not found.', 404));

        await logAudit({
            userId: req.user.id,
            action: 'CLIENT_DELETE',
            entityType: 'client',
            entityId: id,
            ipAddress: getClientIp(req),
        });

        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

const ACTIVITY_TYPES = ['note', 'call', 'email', 'meeting', 'whatsapp'];

/** Unified client timeline: contact log + inquiries + quotations + ledger + events + audit trail */
exports.timeline = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return next(new AppError('Invalid client ID.', 400));
        const rows = await db.query('SELECT * FROM clients WHERE id = ? LIMIT 1', [id]);
        const client = rows[0];
        if (!client) return next(new AppError('Client not found.', 404));

        const [activities, inquiries, quotations, ledger, events, audits] = await Promise.all([
            db.query(`SELECT a.*, u.name AS user_name FROM client_activities a LEFT JOIN users u ON u.id = a.user_id
                      WHERE a.client_id = ? ORDER BY a.occurred_at DESC`, [id]),
            db.query('SELECT id, service, status, priority, message, created_at FROM inquiries WHERE client_id = ? ORDER BY created_at DESC', [id]),
            db.query('SELECT id, quote_number, project_title, total_amount, currency, status, created_at FROM quotations WHERE client_id = ? ORDER BY created_at DESC', [id]),
            db.query(`SELECT f.id, f.project_name, f.currency, f.agreed_price, f.collected_amount, f.expenses_amount, f.project_id, f.created_at
                      FROM project_finances f WHERE f.client_name = ? ORDER BY f.created_at DESC`, [client.name]),
            db.query('SELECT id, title, type, starts_at FROM events WHERE client_id = ? ORDER BY starts_at DESC', [id]),
            db.query(`SELECT a.action, a.created_at, u.name AS user_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
                      WHERE a.entity_type = 'client' AND a.entity_id = ? ORDER BY a.created_at DESC LIMIT 30`, [String(id)]),
        ]);

        const timeline = [
            ...activities.map(a => ({ kind: 'activity', id: a.id, type: a.type, text: a.body, user: a.user_name, date: a.occurred_at })),
            ...inquiries.map(i => ({ kind: 'inquiry', id: i.id, type: i.status, text: `${i.service}: ${String(i.message || '').slice(0, 200)}`, date: i.created_at })),
            ...quotations.map(q => ({ kind: 'quotation', id: q.id, type: q.status, text: `${q.quote_number} · ${q.project_title} · ${q.total_amount} ${q.currency}`, date: q.created_at })),
            ...events.map(e => ({ kind: 'event', id: e.id, type: e.type, text: e.title, date: e.starts_at })),
            ...audits.map(a => ({ kind: 'audit', type: a.action, text: a.action, user: a.user_name, date: a.created_at })),
        ].sort((x, y) => new Date(y.date) - new Date(x.date));

        res.json({ success: true, data: { client, timeline, ledger, projects: [...new Set(ledger.map(l => l.project_name))] } });
    } catch (err) {
        next(err);
    }
};

exports.addActivity = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return next(new AppError('Invalid client ID.', 400));
        const exists = await db.query('SELECT id FROM clients WHERE id = ? LIMIT 1', [id]);
        if (!exists[0]) return next(new AppError('Client not found.', 404));
        const b = req.body || {};
        const body = cleanString(b.body, 5000);
        if (!body) return next(new AppError('Activity text is required.', 400));
        const type = ACTIVITY_TYPES.includes(b.type) ? b.type : 'note';
        const result = await db.query(
            'INSERT INTO client_activities (client_id, user_id, type, body) VALUES (?, ?, ?, ?)',
            [id, req.user.id, type, body]
        );
        await logAudit({ userId: req.user.id, action: 'CLIENT_ACTIVITY_ADD', entityType: 'client', entityId: id, details: { type }, ipAddress: getClientIp(req) });
        res.status(201).json({ success: true, data: { id: result.insertId, client_id: id, type, body } });
    } catch (err) {
        next(err);
    }
};

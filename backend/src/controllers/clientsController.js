const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, isValidEmail } = require('../utils/validators');
const { logAudit } = require('../utils/audit');

exports.list = async (req, res, next) => {
    try {
        const rows = await db.query('SELECT * FROM clients ORDER BY created_at DESC');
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

const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, isValidEmail, parseOptionalDate } = require('../utils/validators');
const { logAudit } = require('../utils/audit');
const { sendInquiryAlert } = require('../utils/mailer');

exports.createPublic = async (req, res, next) => {
    try {
        const b = req.body || {};

        // Honeypot spam protection
        if (b.website && String(b.website).trim().length > 0) {
            return res.status(201).json({ success: true, data: { status: 'new' } });
        }

        const name = cleanString(b.name, 150);
        const email = cleanString(b.email, 190);
        const phone = cleanString(b.phone, 50) || null;
        const company = cleanString(b.company, 150) || null;
        const service = cleanString(b.service || 'other', 120);
        const budget = cleanString(b.budget, 80) || null;
        const timeline = cleanString(b.timeline, 60);
        const prefLang = cleanString(b.preferred_language, 10);
        const prefMethod = cleanString(b.preferred_method, 20);
        const rawMessage = cleanString(b.message, 4500);
        const source = ['contact_form', 'chat_widget', 'quotation_form', 'manual'].includes(b.source)
            ? b.source
            : 'contact_form';

        if (!name || !isValidEmail(email) || !rawMessage) {
            return next(new AppError('Valid name, email, and message are required.', 400));
        }

        const metaParts = [];
        if (timeline) metaParts.push(`Timeline: ${timeline}`);
        if (prefLang) metaParts.push(`Lang: ${prefLang}`);
        if (prefMethod) metaParts.push(`Via: ${prefMethod}`);
        const message = metaParts.length > 0
            ? `[${metaParts.join(' | ')}]\n${rawMessage}`
            : rawMessage;

        // A double click, a retried request or a resubmitted form must not create a second inquiry:
        // the same email + message within 10 minutes returns the inquiry that already exists.
        const duplicate = await db.query(
            `SELECT id FROM inquiries WHERE email = ? AND message = ?
             AND created_at >= (UTC_TIMESTAMP() - INTERVAL 10 MINUTE) ORDER BY id DESC LIMIT 1`,
            [email, message]
        );
        if (duplicate[0]) {
            return res.status(200).json({
                success: true,
                data: { id: duplicate[0].id, status: 'new', duplicate: true },
            });
        }

        const result = await db.query(
            `INSERT INTO inquiries (name, email, phone, company, service, budget, message, status, source)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?)`,
            [name, email, phone, company, service, budget, message, source]
        );

        // Send non-blocking email alert if SMTP is configured
        sendInquiryAlert({ name, email, phone, company, service, budget, message, source }).catch(() => {});

        res.status(201).json({
            success: true,
            data: { id: result.insertId, status: 'new' },
        });
    } catch (err) {
        next(err);
    }
};

exports.listAdmin = async (req, res, next) => {
    try {
        const rows = await db.query('SELECT * FROM inquiries ORDER BY created_at DESC');
        res.json({ success: true, data: rows });
    } catch (err) {
        next(err);
    }
};

exports.updateAdmin = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return next(new AppError('Invalid inquiry ID.', 400));
        }

        const existing = await db.query('SELECT * FROM inquiries WHERE id = ? LIMIT 1', [id]);
        if (!existing[0]) {
            return next(new AppError('Inquiry not found.', 404));
        }

        const b = req.body || {};
        const status = ['new', 'contacted', 'quoted', 'won', 'closed'].includes(b.status)
            ? b.status
            : existing[0].status;
        const clientId = b.client_id !== undefined ? (parseInt(b.client_id, 10) || null) : existing[0].client_id;
        const priority = ['low', 'medium', 'high', 'urgent'].includes(b.priority) ? b.priority : existing[0].priority;
        const internalNotes = b.internal_notes !== undefined ? (cleanString(b.internal_notes, 5000) || null) : existing[0].internal_notes;
        const followUp = b.follow_up_at !== undefined ? parseOptionalDate(b.follow_up_at) : existing[0].follow_up_at;
        if (followUp === undefined) return next(new AppError('Invalid follow_up_at (expected YYYY-MM-DD).', 400));

        await db.query(
            'UPDATE inquiries SET status = ?, client_id = ?, priority = ?, internal_notes = ?, follow_up_at = ? WHERE id = ?',
            [status, clientId, priority, internalNotes, followUp, id]
        );

        await logAudit({
            userId: req.user.id,
            action: 'INQUIRY_UPDATE',
            entityType: 'inquiry',
            entityId: id,
            details: { status, clientId, priority },
            ipAddress: getClientIp(req),
        });

        const [updated] = await db.query('SELECT * FROM inquiries WHERE id = ?', [id]);
        res.json({ success: true, data: updated });
    } catch (err) {
        next(err);
    }
};

exports.removeAdmin = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return next(new AppError('Invalid inquiry ID.', 400));
        }

        const existing = await db.query('SELECT id, name, email FROM inquiries WHERE id = ? LIMIT 1', [id]);
        if (!existing[0]) {
            return next(new AppError('Inquiry not found.', 404));
        }

        await db.query('DELETE FROM inquiries WHERE id = ?', [id]);

        await logAudit({
            userId: req.user.id,
            action: 'INQUIRY_DELETE',
            entityType: 'inquiry',
            entityId: id,
            details: { name: existing[0].name, email: existing[0].email },
            ipAddress: getClientIp(req),
        });

        res.json({ success: true, message: 'Inquiry deleted.' });
    } catch (err) {
        next(err);
    }
};

/** Bulk actions: {ids:[], action:'status'|'delete', status?} */
exports.bulkAdmin = async (req, res, next) => {
    try {
        const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [])
            .map(v => parseInt(v, 10)).filter(n => Number.isInteger(n) && n > 0).slice(0, 500);
        if (ids.length === 0) return next(new AppError('No inquiry IDs given.', 400));
        const marks = ids.map(() => '?').join(',');
        const action = req.body?.action;
        let result;
        if (action === 'status' && ['new', 'contacted', 'quoted', 'won', 'closed'].includes(req.body.status)) {
            result = await db.query(`UPDATE inquiries SET status = ? WHERE id IN (${marks})`, [req.body.status, ...ids]);
        } else if (action === 'delete') {
            if (req.user.role !== 'admin') return next(new AppError('Only admins can delete inquiries.', 403));
            result = await db.query(`DELETE FROM inquiries WHERE id IN (${marks})`, ids);
        } else {
            return next(new AppError('Unknown bulk action.', 400));
        }
        await logAudit({ userId: req.user.id, action: `INQUIRY_BULK_${String(action).toUpperCase()}`, entityType: 'inquiry', details: { ids }, ipAddress: getClientIp(req) });
        res.json({ success: true, affected: result.affectedRows });
    } catch (err) {
        next(err);
    }
};

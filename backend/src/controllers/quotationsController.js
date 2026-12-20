const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, isValidEmail, parseOptionalDate } = require('../utils/validators');
const { logAudit } = require('../utils/audit');

function toMoney(val) {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
}

function normalizeItems(rawItems) {
    if (!Array.isArray(rawItems)) return [];
    return rawItems
        .map(it => ({
            title: cleanString(it?.title, 200),
            qty: Math.max(1, parseInt(it?.qty, 10) || 1),
            unit_price: toMoney(it?.unit_price),
        }))
        .filter(it => it.title);
}

function formatQuote(row) {
    let items = [];
    if (Array.isArray(row.items)) items = row.items;
    else if (typeof row.items === 'string') {
        try { items = JSON.parse(row.items); } catch { items = []; }
    }
    return {
        ...row,
        items,
        subtotal: Number(row.subtotal || 0),
        discount: Number(row.discount || 0),
        total_amount: Number(row.total_amount || 0),
    };
}

exports.list = async (_req, res, next) => {
    try {
        const rows = await db.query('SELECT * FROM quotations ORDER BY created_at DESC');
        res.json({ success: true, data: rows.map(formatQuote) });
    } catch (err) {
        next(err);
    }
};

exports.create = async (req, res, next) => {
    try {
        const b = req.body || {};
        const clientName = cleanString(b.client_name, 150);
        const projectTitle = cleanString(b.project_title, 200);
        if (!clientName || !projectTitle) {
            return next(new AppError('Client name and project title are required.', 400));
        }

        const clientEmail = b.client_email ? cleanString(b.client_email, 190) : null;
        if (clientEmail && !isValidEmail(clientEmail)) {
            return next(new AppError('Invalid client email.', 400));
        }

        const validUntil = parseOptionalDate(b.valid_until);
        if (validUntil === undefined) return next(new AppError('Invalid valid_until (expected YYYY-MM-DD).', 400));

        const items = normalizeItems(b.items);
        if (items.length === 0) {
            return next(new AppError('At least one quotation line item is required.', 400));
        }

        const subtotal = Math.round(items.reduce((s, it) => s + it.qty * it.unit_price, 0) * 100) / 100;
        const discount = toMoney(b.discount);
        const totalAmount = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
        const currency = ['USD', 'SAR', 'TRY', 'EUR'].includes(b.currency) ? b.currency : 'USD';
        const status = ['draft', 'sent', 'accepted', 'rejected', 'expired'].includes(b.status) ? b.status : 'draft';
        const quoteNumber = cleanString(b.quote_number, 40) || `QT-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;

        const result = await db.query(
            `INSERT INTO quotations
             (quote_number, client_id, inquiry_id, client_name, client_email, project_title,
              currency, items, subtotal, discount, total_amount, valid_until, status, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                quoteNumber,
                b.client_id ? (parseInt(b.client_id, 10) || null) : null,
                b.inquiry_id ? (parseInt(b.inquiry_id, 10) || null) : null,
                clientName,
                clientEmail,
                projectTitle,
                currency,
                JSON.stringify(items),
                subtotal,
                discount,
                totalAmount,
                validUntil,
                status,
                cleanString(b.notes, 3000) || null,
            ]
        );

        await logAudit({
            userId: req.user.id,
            action: 'QUOTATION_CREATE',
            entityType: 'quotation',
            entityId: result.insertId,
            details: { quoteNumber, totalAmount, currency },
            ipAddress: getClientIp(req),
        });

        const [created] = await db.query('SELECT * FROM quotations WHERE id = ?', [result.insertId]);
        res.status(201).json({ success: true, data: formatQuote(created) });
    } catch (err) {
        next(err);
    }
};

exports.update = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return next(new AppError('Invalid quotation ID.', 400));

        const existing = await db.query('SELECT * FROM quotations WHERE id = ? LIMIT 1', [id]);
        if (!existing[0]) return next(new AppError('Quotation not found.', 404));

        const b = req.body || {};
        const status = ['draft', 'sent', 'accepted', 'rejected', 'expired'].includes(b.status)
            ? b.status
            : existing[0].status;

        await db.query('UPDATE quotations SET status = ?, notes = ? WHERE id = ?', [
            status,
            b.notes !== undefined ? (cleanString(b.notes, 3000) || null) : existing[0].notes,
            id,
        ]);

        await logAudit({
            userId: req.user.id,
            action: 'QUOTATION_UPDATE',
            entityType: 'quotation',
            entityId: id,
            details: { status },
            ipAddress: getClientIp(req),
        });

        const [updated] = await db.query('SELECT * FROM quotations WHERE id = ?', [id]);
        res.json({ success: true, data: formatQuote(updated) });
    } catch (err) {
        next(err);
    }
};

exports.remove = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return next(new AppError('Invalid quotation ID.', 400));
        const result = await db.query('DELETE FROM quotations WHERE id = ?', [id]);
        if (result.affectedRows === 0) return next(new AppError('Quotation not found.', 404));

        await logAudit({
            userId: req.user.id,
            action: 'QUOTATION_DELETE',
            entityType: 'quotation',
            entityId: id,
            ipAddress: getClientIp(req),
        });
        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

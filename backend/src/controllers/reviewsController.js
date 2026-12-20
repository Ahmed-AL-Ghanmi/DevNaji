const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, isValidEmail } = require('../utils/validators');
const { logAudit } = require('../utils/audit');

function formatReview(row) {
    return {
        id: row.id,
        name: row.name,
        name_ar: row.name_ar,
        name_en: row.name_en,
        name_tr: row.name_tr,
        rating: row.rating,
        comment: row.comment,
        comment_ar: row.comment_ar,
        comment_en: row.comment_en,
        comment_tr: row.comment_tr,
        language: row.language,
        status: row.status,
        date: row.created_at,
    };
}

exports.listApproved = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT id, name, name_ar, name_en, name_tr, rating, comment, comment_ar, comment_en, comment_tr, language, status, created_at
             FROM reviews WHERE status = 'approved' ORDER BY created_at DESC`
        );
        res.json({ success: true, data: rows.map(formatReview) });
    } catch (err) {
        next(err);
    }
};

exports.listAllAdmin = async (req, res, next) => {
    try {
        const rows = await db.query('SELECT * FROM reviews ORDER BY created_at DESC');
        res.json({ success: true, data: rows });
    } catch (err) {
        next(err);
    }
};

exports.createPublic = async (req, res, next) => {
    try {
        const b = req.body || {};
        const name = cleanString(b.name, 120);
        const comment = cleanString(b.comment, 1000);
        const rating = parseInt(b.rating, 10);
        const email = b.email ? cleanString(b.email, 190) : null;
        const language = ['ar', 'en', 'tr'].includes(b.language) ? b.language : 'ar';

        if (!name || !comment || !Number.isInteger(rating) || rating < 1 || rating > 5) {
            return next(new AppError('Valid name, rating (1-5), and comment are required.', 400));
        }
        if (email && !isValidEmail(email)) {
            return next(new AppError('Invalid email format.', 400));
        }

        // Always force pending status on public submissions
        const result = await db.query(
            `INSERT INTO reviews (name, email, rating, comment, language, status)
             VALUES (?, ?, ?, ?, ?, 'pending')`,
            [name, email, rating, comment, language]
        );

        res.status(201).json({
            success: true,
            data: { id: result.insertId, name, rating, comment, status: 'pending' },
        });
    } catch (err) {
        next(err);
    }
};

exports.updateAdmin = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return next(new AppError('Invalid review ID.', 400));
        }

        const existing = await db.query('SELECT * FROM reviews WHERE id = ? LIMIT 1', [id]);
        if (!existing[0]) {
            return next(new AppError('Review not found.', 404));
        }

        const b = req.body || {};
        const status = ['pending', 'approved', 'hidden'].includes(b.status) ? b.status : existing[0].status;

        await db.query(
            `UPDATE reviews SET
              status = ?,
              name_ar = ?, comment_ar = ?,
              name_en = ?, comment_en = ?,
              name_tr = ?, comment_tr = ?
             WHERE id = ?`,
            [
                status,
                b.name_ar !== undefined ? (cleanString(b.name_ar, 120) || null) : existing[0].name_ar,
                b.comment_ar !== undefined ? (cleanString(b.comment_ar, 1000) || null) : existing[0].comment_ar,
                b.name_en !== undefined ? (cleanString(b.name_en, 120) || null) : existing[0].name_en,
                b.comment_en !== undefined ? (cleanString(b.comment_en, 1000) || null) : existing[0].comment_en,
                b.name_tr !== undefined ? (cleanString(b.name_tr, 120) || null) : existing[0].name_tr,
                b.comment_tr !== undefined ? (cleanString(b.comment_tr, 1000) || null) : existing[0].comment_tr,
                id,
            ]
        );

        await logAudit({
            userId: req.user.id,
            action: 'REVIEW_UPDATE',
            entityType: 'review',
            entityId: id,
            details: { status },
            ipAddress: getClientIp(req),
        });

        const [updated] = await db.query('SELECT * FROM reviews WHERE id = ?', [id]);
        res.json({ success: true, data: updated });
    } catch (err) {
        next(err);
    }
};

exports.remove = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return next(new AppError('Invalid review ID.', 400));
        }

        const result = await db.query('DELETE FROM reviews WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return next(new AppError('Review not found.', 404));
        }

        await logAudit({
            userId: req.user.id,
            action: 'REVIEW_DELETE',
            entityType: 'review',
            entityId: id,
            ipAddress: getClientIp(req),
        });

        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

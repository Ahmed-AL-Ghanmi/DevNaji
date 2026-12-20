const db = require('../database/pool');

exports.list = async (req, res, next) => {
    try {
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
        const rows = await db.query(
            `SELECT a.*, u.name AS user_name, u.email AS user_email
             FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
             ORDER BY a.created_at DESC
             LIMIT ${limit}`
        ); // limit is a clamped integer; LIMIT ? via execute() fails on MySQL 8.0.22+
        res.json({ success: true, data: rows });
    } catch (err) {
        next(err);
    }
};

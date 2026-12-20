const db = require('../database/pool');
const { cleanString, parseOptionalDate } = require('../utils/validators');

const SECURITY_ACTIONS = ['AUTH_LOGIN_FAILED', 'AUTH_PASSWORD_RESET', 'AUTH_SESSIONS_REVOKED', 'SETTINGS_UPDATE'];

/**
 * GET /admin/audit-logs?limit&offset&category=auth|security|data&action&user_id&q&from&to
 */
exports.list = async (req, res, next) => {
    try {
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
        const offset = Math.min(100000, Math.max(0, parseInt(req.query.offset, 10) || 0));
        const where = [];
        const params = [];

        const category = req.query.category;
        if (category === 'auth') {
            where.push('a.action LIKE ?');
            params.push('AUTH\\_%');
        } else if (category === 'security') {
            where.push(`a.action IN (${SECURITY_ACTIONS.map(() => '?').join(',')})`);
            params.push(...SECURITY_ACTIONS);
        } else if (category === 'data') {
            where.push('a.action NOT LIKE ?');
            params.push('AUTH\\_%');
        }

        const action = cleanString(req.query.action, 100);
        if (action) { where.push('a.action = ?'); params.push(action); }
        const userId = parseInt(req.query.user_id, 10);
        if (Number.isInteger(userId) && userId > 0) { where.push('a.user_id = ?'); params.push(userId); }
        const q = cleanString(req.query.q, 100);
        if (q) {
            const t = `%${q.replace(/[\\%_]/g, c => `\\${c}`)}%`;
            where.push('(a.action LIKE ? OR a.entity_type LIKE ? OR a.ip_address LIKE ? OR u.email LIKE ? OR u.name LIKE ?)');
            params.push(t, t, t, t, t);
        }
        const from = parseOptionalDate(req.query.from);
        if (from) { where.push('a.created_at >= ?'); params.push(`${from} 00:00:00`); }
        const to = parseOptionalDate(req.query.to);
        if (to) { where.push('a.created_at <= ?'); params.push(`${to} 23:59:59`); }

        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        // limit/offset are clamped integers; LIMIT ? via execute() fails on MySQL 8.0.22+
        const rows = await db.query(
            `SELECT a.*, u.name AS user_name, u.email AS user_email
             FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
             ${whereSql}
             ORDER BY a.created_at DESC, a.id DESC
             LIMIT ${limit} OFFSET ${offset}`,
            params
        );
        res.json({ success: true, data: rows, limit, offset });
    } catch (err) {
        next(err);
    }
};

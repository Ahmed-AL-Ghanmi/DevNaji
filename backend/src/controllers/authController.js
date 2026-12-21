const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../database/pool');
const env = require('../config/env');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp, hashSessionToken } = require('../middleware/auth');
const { weakPasswordReason } = require('../utils/passwords');
const { logAudit } = require('../utils/audit');

// Compared against when the user does not exist, so response time does not reveal valid accounts.
const DUMMY_HASH = bcrypt.hashSync('devnaji-timing-equaliser', 12);

function setCookieOptions(httpOnly) {
    return {
        httpOnly,
        secure: env.session.cookieSecure,
        sameSite: 'lax',
        path: '/',
        maxAge: env.session.ttlHours * 60 * 60 * 1000,
    };
}

exports.getCsrfToken = (req, res) => {
    const token = req.session?.csrfToken || crypto.randomBytes(32).toString('hex');
    res.cookie(env.session.csrfCookieName, token, setCookieOptions(false));
    res.json({ success: true, csrfToken: token });
};

exports.login = async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        const identifier = typeof email === 'string' ? email.trim().toLowerCase() : '';
        if (!identifier || typeof password !== 'string' || !password || password.length > 200) {
            return next(new AppError('Username/email and password are required.', 400));
        }

        const rows = await db.query(
            `SELECT id, name, email, password_hash, role, status, must_reset_password
             FROM users WHERE LOWER(email) = ? OR LOWER(name) = ? LIMIT 5`,
            [identifier, identifier]
        );

        // An email always wins; a display name only counts when a single account has it
        const user = rows.find(r => String(r.email).toLowerCase() === identifier) || (rows.length === 1 ? rows[0] : undefined);
        const passwordOk = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
        if (!user || !passwordOk) {
            await logAudit({
                action: 'AUTH_LOGIN_FAILED',
                entityType: 'user',
                details: { identifier: identifier.slice(0, 190) },
                ipAddress: getClientIp(req),
            });
            return next(new AppError('Invalid email or password.', 401));
        }

        if (user.status !== 'active') {
            return next(new AppError('Account is inactive or suspended.', 403));
        }

        const sessionToken = crypto.randomBytes(48).toString('hex');
        const csrfToken = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + env.session.ttlHours * 60 * 60 * 1000);

        await db.query(
            `INSERT INTO sessions (id, user_id, csrf_token, ip_address, user_agent, expires_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                hashSessionToken(sessionToken),
                user.id,
                csrfToken,
                getClientIp(req),
                String(req.headers['user-agent'] || '').slice(0, 255),
                expiresAt,
            ]
        );

        await db.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
        // Housekeeping: expired sessions are otherwise never removed
        await db.query('DELETE FROM sessions WHERE expires_at < NOW()');

        await logAudit({
            userId: user.id,
            action: 'AUTH_LOGIN_SUCCESS',
            entityType: 'user',
            entityId: user.id,
            ipAddress: getClientIp(req),
        });

        res.cookie(env.session.cookieName, sessionToken, setCookieOptions(true));
        res.cookie(env.session.csrfCookieName, csrfToken, setCookieOptions(false));

        res.json({
            success: true,
            csrfToken,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                mustResetPassword: Boolean(user.must_reset_password),
            },
        });
    } catch (err) {
        next(err);
    }
};

exports.logout = async (req, res, next) => {
    try {
        if (req.session?.id) {
            await db.query('DELETE FROM sessions WHERE id = ?', [req.session.id]);
            await logAudit({
                userId: req.user?.id || null,
                action: 'AUTH_LOGOUT',
                entityType: 'session',
                ipAddress: getClientIp(req),
            });
        }
        res.clearCookie(env.session.cookieName, { path: '/' });
        res.clearCookie(env.session.csrfCookieName, { path: '/' });
        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

exports.me = (req, res) => {
    res.json({
        success: true,
        user: req.user,
        csrfToken: req.session.csrfToken,
    });
};

exports.resetPassword = async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body || {};
        if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 10 || newPassword.length > 200) {
            return next(new AppError('Current password and a new password (10 to 200 characters) are required.', 400));
        }

        const rows = await db.query('SELECT id, password_hash FROM users WHERE id = ? LIMIT 1', [req.user.id]);
        if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
            return next(new AppError('Current password is incorrect.', 401));
        }

        const weak = weakPasswordReason(newPassword, { current: currentPassword, email: req.user.email, name: req.user.name });
        if (weak) return next(new AppError(weak, 400));

        const newHash = await bcrypt.hash(newPassword, 12);
        await db.query(
            'UPDATE users SET password_hash = ?, must_reset_password = 0 WHERE id = ?',
            [newHash, req.user.id]
        );

        // Invalidate other sessions for this user
        await db.query('DELETE FROM sessions WHERE user_id = ? AND id != ?', [req.user.id, req.session.id]);

        await logAudit({
            userId: req.user.id,
            action: 'AUTH_PASSWORD_RESET',
            entityType: 'user',
            entityId: req.user.id,
            ipAddress: getClientIp(req),
        });

        res.json({ success: true, message: 'Password updated successfully.' });
    } catch (err) {
        next(err);
    }
};

/** Security settings: the current user's active sessions (no tokens are returned) */
exports.listSessions = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT id, ip_address, user_agent, created_at, expires_at FROM sessions
             WHERE user_id = ? AND expires_at > NOW() ORDER BY created_at DESC`,
            [req.user.id]
        );
        res.json({
            success: true,
            data: rows.map((r, i) => ({
                ref: i + 1,
                current: r.id === req.session.id,
                ip_address: r.ip_address,
                user_agent: r.user_agent,
                created_at: r.created_at,
                expires_at: r.expires_at,
            })),
        });
    } catch (err) {
        next(err);
    }
};

/** Signs out every other device of the current user */
exports.revokeOtherSessions = async (req, res, next) => {
    try {
        const result = await db.query('DELETE FROM sessions WHERE user_id = ? AND id != ?', [req.user.id, req.session.id]);
        await logAudit({
            userId: req.user.id,
            action: 'AUTH_SESSIONS_REVOKED',
            entityType: 'session',
            details: { count: result.affectedRows },
            ipAddress: getClientIp(req),
        });
        res.json({ success: true, revoked: result.affectedRows });
    } catch (err) {
        next(err);
    }
};

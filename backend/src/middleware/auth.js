const crypto = require('crypto');
const db = require('../database/pool');
const env = require('../config/env');
const { AppError } = require('./errorHandler');

function getClientIp(req) {
    // app.set('trust proxy', 1) makes req.ip the address seen by the first (Hostinger) proxy.
    // Reading X-Forwarded-For directly would let any client spoof the IP stored in audit logs.
    return String(req.ip || req.socket?.remoteAddress || '').slice(0, 45);
}

/** The database keeps only this hash, so a leaked copy of the sessions table cannot be used to sign in */
function hashSessionToken(token) {
    return crypto.createHash('sha256').update(String(token)).digest('hex');
}

async function requireAuth(req, res, next) {
    try {
        const sid = req.cookies?.[env.session.cookieName];
        if (!sid) {
            return next(new AppError('Authentication required.', 401));
        }

        const rows = await db.query(
            `SELECT s.id AS session_id, s.csrf_token, s.expires_at,
                    u.id, u.name, u.email, u.role, u.status, u.must_reset_password
             FROM sessions s
             INNER JOIN users u ON u.id = s.user_id
             WHERE s.id = ? AND s.expires_at > NOW()
             LIMIT 1`,
            [hashSessionToken(sid)]
        );

        if (!rows || rows.length === 0) {
            return next(new AppError('Invalid or expired session.', 401));
        }

        const sessionUser = rows[0];
        if (sessionUser.status !== 'active') {
            return next(new AppError('Account is disabled.', 403));
        }

        req.user = {
            id: sessionUser.id,
            name: sessionUser.name,
            email: sessionUser.email,
            role: sessionUser.role,
            mustResetPassword: Boolean(sessionUser.must_reset_password),
        };
        req.session = {
            id: sessionUser.session_id,
            csrfToken: sessionUser.csrf_token,
        };

        // Block access to non-auth endpoints if password reset is mandatory
        const isPasswordResetRoute = req.originalUrl.startsWith('/api/v1/auth/reset-password')
            || req.originalUrl.startsWith('/api/v1/auth/logout')
            || req.originalUrl.startsWith('/api/v1/auth/me')
            || req.originalUrl.startsWith('/api/v1/auth/csrf');

        if (req.user.mustResetPassword && !isPasswordResetRoute) {
            return next(new AppError('Password reset required before accessing administrative resources.', 403));
        }

        return next();
    } catch (err) {
        return next(err);
    }
}

function requireRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return next(new AppError('Authentication required.', 401));
        }
        if (!allowedRoles.includes(req.user.role)) {
            return next(new AppError('Insufficient permissions for this action.', 403));
        }
        return next();
    };
}

function csrfProtection(req, res, next) {
    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
    if (safeMethods.includes(req.method)) {
        return next();
    }

    const headerToken = req.headers['x-csrf-token'];
    const cookieToken = req.cookies?.[env.session.csrfCookieName];

    // For authenticated sessions, verify against session-bound CSRF token in DB
    if (req.session && req.session.csrfToken) {
        if (!headerToken || !safeCompare(String(headerToken), String(req.session.csrfToken))) {
            return next(new AppError('Invalid CSRF token.', 403));
        }
        return next();
    }

    // For unauthenticated state-changing requests (e.g., login), verify double-submit cookie if present
    if (cookieToken && headerToken && safeCompare(String(headerToken), String(cookieToken))) {
        return next();
    }

    return next(new AppError('CSRF token missing or invalid.', 403));
}

function safeCompare(a, b) {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = {
    getClientIp,
    hashSessionToken,
    requireAuth,
    requireRole,
    csrfProtection,
};

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isProd = process.env.NODE_ENV === 'production';

if (isProd && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.includes('CHANGE_ME'))) {
    throw new Error('FATAL: SESSION_SECRET must be set to a secure random value in production.');
}

const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:8080,http://127.0.0.1:8080')
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);

module.exports = {
    nodeEnv: process.env.NODE_ENV || 'development',
    isProd,
    port: parseInt(process.env.PORT, 10) || 3000,
    corsOrigins,
    db: {
        host: process.env.DB_HOST || '127.0.0.1',
        port: parseInt(process.env.DB_PORT, 10) || 3306,
        database: process.env.DB_NAME || 'devnaji_db',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT, 10) || 10,
        connectTimeout: parseInt(process.env.DB_CONNECT_TIMEOUT_MS, 10) || 15000,
        ssl: process.env.DB_SSL === 'true',
        sslCa: process.env.DB_SSL_CA || '', // path of the provider's CA file: turns certificate checks on
    },
    session: {
        secret: process.env.SESSION_SECRET || 'dev-only-insecure-secret-change-in-env',
        ttlHours: parseInt(process.env.SESSION_TTL_HOURS, 10) || 24,
        cookieName: 'devnaji_sid',
        csrfCookieName: 'devnaji_csrf',
        cookieSecure: process.env.COOKIE_SECURE === 'true' || isProd,
    },
    rateLimit: {
        windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
        max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 200,
        loginMax: parseInt(process.env.LOGIN_RATE_LIMIT_MAX, 10) || 10,
    },
};

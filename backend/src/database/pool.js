const fs = require('fs');
const mysql = require('mysql2/promise');
const env = require('../config/env');

let pool = null;

function getPool() {
    if (!pool) {
        const poolConfig = {
            host: env.db.host,
            port: env.db.port,
            user: env.db.user,
            password: env.db.password,
            database: env.db.database,
            waitForConnections: true,
            connectionLimit: env.db.connectionLimit,
            connectTimeout: env.db.connectTimeout,
            queueLimit: 0,
            charset: 'utf8mb4',
            timezone: 'Z',
            multipleStatements: false,
        };
        if (env.db.ssl) {
            poolConfig.ssl = env.db.sslCa
                ? { ca: fs.readFileSync(env.db.sslCa, 'utf8'), rejectUnauthorized: true }
                : { rejectUnauthorized: false };
        }
        pool = mysql.createPool(poolConfig);
        // The driver reads/writes DATETIME as UTC ('Z'); make the server session agree, so NOW(),
        // CURRENT_TIMESTAMP and CURDATE() are UTC even when the MySQL host runs in a local time zone.
        pool.pool.on('connection', (conn) => {
            conn.query("SET time_zone = '+00:00'");
        });
    }
    return pool;
}

async function query(sql, params = []) {
    const [rows] = await getPool().execute(sql, params);
    return rows;
}

async function withTransaction(fn) {
    const conn = await getPool().getConnection();
    try {
        await conn.beginTransaction();
        const result = await fn(conn);
        await conn.commit();
        return result;
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

async function closePool() {
    if (pool) {
        await pool.end();
        pool = null;
    }
}

// Allow injecting a mock pool in unit tests
function setPoolForTesting(mockPool) {
    pool = mockPool;
}

module.exports = {
    getPool,
    query,
    withTransaction,
    closePool,
    setPoolForTesting,
};

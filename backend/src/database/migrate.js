const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../config/env');

const MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

async function ensureMigrationsTable(conn) {
    await conn.execute(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            filename VARCHAR(255) NOT NULL,
            applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_schema_migrations_filename (filename)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
}

async function runMigrations() {
    // Use a dedicated connection with multipleStatements=true for SQL migration files
    const connConfig = {
        host: env.db.host,
        port: env.db.port,
        user: env.db.user,
        password: env.db.password,
        database: env.db.database,
        connectTimeout: env.db.connectTimeout,
        charset: 'utf8mb4',
        multipleStatements: true,
    };
    if (env.db.ssl) {
        connConfig.ssl = { rejectUnauthorized: false };
    }
    const conn = await mysql.createConnection(connConfig);

    try {
        await ensureMigrationsTable(conn);

        const files = fs.readdirSync(MIGRATIONS_DIR)
            .filter(f => f.endsWith('.sql'))
            .sort();

        const [appliedRows] = await conn.execute('SELECT filename FROM schema_migrations');
        const appliedSet = new Set(appliedRows.map(r => r.filename));

        const newlyApplied = [];
        for (const file of files) {
            if (appliedSet.has(file)) {
                console.log(`[SKIP] Migration already applied: ${file}`);
                continue;
            }
            const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
            console.log(`[APPLY] Running migration: ${file}`);
            await conn.beginTransaction();
            try {
                await conn.query(sql);
                await conn.execute('INSERT INTO schema_migrations (filename) VALUES (?)', [file]);
                await conn.commit();
                newlyApplied.push(file);
                console.log(`[OK] Applied: ${file}`);
            } catch (err) {
                await conn.rollback();
                throw err;
            }
        }

        return { total: files.length, newlyApplied };
    } finally {
        await conn.end();
    }
}

if (require.main === module) {
    runMigrations()
        .then(res => {
            console.log('Migrations complete:', res);
            process.exit(0);
        })
        .catch(err => {
            console.error('Migration failed:', err.message);
            process.exit(1);
        });
}

module.exports = { runMigrations };

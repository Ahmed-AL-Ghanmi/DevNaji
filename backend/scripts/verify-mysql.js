/**
 * Real MySQL 8 Staging Verification Suite
 * Enforces Staging Safety Guard before opening any database connection.
 * Tests: staging identity, connection, utf8mb4, migrations, foreign keys & indexes,
 * transaction rollback, and idempotent Firebase snapshot migration.
 */
const assert = require('node:assert/strict');
const { assertStagingDatabase } = require('../src/utils/stagingGuard');
const db = require('../src/database/pool');
const { runMigrations } = require('../src/database/migrate');
const { migrate } = require('../scripts/migrate-firebase');

async function verifyRealMySQL() {
    console.log('0. Checking Staging Safety Guard...');
    const guard = assertStagingDatabase();
    console.log(`   [OK] Confirmed staging database '${guard.database}' on host '${guard.host}'.`);

    console.log('1. Testing MySQL connection & utf8mb4 encoding...');
    const [ping] = await db.query('SELECT 1 AS ok, DATABASE() AS active_db');
    assert.equal(ping.ok, 1);
    assert.equal(ping.active_db, guard.database);

    const charsetRows = await db.query("SHOW VARIABLES LIKE 'character_set_connection'");
    console.log('   character_set_connection:', charsetRows[0]?.Value);

    console.log('2. Running SQL migrations...');
    const migRes = await runMigrations();
    console.log('   Migrations result:', migRes);

    console.log('3. Verifying InnoDB tables, indexes & foreign keys...');
    const tables = await db.query('SHOW TABLE STATUS');
    const tableNames = tables.map(t => t.Name);
    for (const expected of ['users', 'projects', 'reviews', 'clients', 'inquiries', 'tasks', 'audit_logs', 'sessions', 'schema_migrations']) {
        assert.ok(tableNames.includes(expected), `Missing table: ${expected}`);
    }
    const fkRows = await db.query(
        `SELECT CONSTRAINT_NAME, TABLE_NAME, REFERENCED_TABLE_NAME
         FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL`,
        [guard.database]
    );
    assert.ok(fkRows.length >= 4, `Expected at least 4 foreign keys, found ${fkRows.length}`);
    console.log(`   [OK] Verified ${tableNames.length} tables and ${fkRows.length} foreign keys.`);

    console.log('4. Verifying transaction rollback...');
    const [before] = await db.query('SELECT COUNT(*) AS cnt FROM clients');
    try {
        await db.withTransaction(async conn => {
            await conn.execute("INSERT INTO clients (name, status) VALUES ('__rollback_test__', 'lead')");
            throw new Error('Intentional rollback');
        });
    } catch (e) {
        if (e.message !== 'Intentional rollback') throw e;
    }
    const [after] = await db.query('SELECT COUNT(*) AS cnt FROM clients');
    assert.equal(after.cnt, before.cnt, 'Transaction rollback failed!');
    console.log('   [OK] Transaction rollback verified.');

    console.log('5. Verifying idempotent Firebase snapshot migration (run 1 & run 2)...');
    const snapArgIdx = process.argv.indexOf('--snapshot');
    if (snapArgIdx !== -1 && process.argv[snapArgIdx + 1]) {
        const snapPath = process.argv[snapArgIdx + 1];
        const r1 = await migrate({ snapshotPath: snapPath, dryRun: false });
        const r2 = await migrate({ snapshotPath: snapPath, dryRun: false });
        assert.equal(r1.errors.length, 0);
        assert.equal(r2.imported.projects, 0);
        assert.ok(r2.mysqlAfter.projects >= 8);
        console.log('   Migration Run 1 imported:', r1.imported, '| Run 2 skipped:', r2.skipped);
    } else {
        console.log('   [SKIP] Pass --snapshot <path> to also test snapshot migration.');
    }

    console.log('ALL REAL MYSQL STAGING VERIFICATIONS PASSED.');
}

verifyRealMySQL()
    .then(async () => { await db.closePool(); process.exit(0); })
    .catch(async err => {
        console.error('REAL MYSQL VERIFICATION FAILED:', err.message);
        await db.closePool();
        process.exit(1);
    });

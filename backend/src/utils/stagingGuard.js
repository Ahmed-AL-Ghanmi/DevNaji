const env = require('../config/env');

/**
 * Staging Safety Guard
 * Refuses to execute staging verification or test migrations unless:
 *  1. NODE_ENV is explicitly 'staging' (never 'production').
 *  2. EXPECTED_STAGING_DB is set and matches DB_NAME exactly.
 *  3. DB_NAME positively identifies as staging/test (contains 'staging' or 'test').
 */
function assertStagingDatabase() {
    if (env.nodeEnv === 'production') {
        throw new Error('SAFETY ABORT: Refusing to run staging verification when NODE_ENV=production.');
    }
    if (env.nodeEnv !== 'staging') {
        throw new Error(`SAFETY ABORT: NODE_ENV must be 'staging' (current: '${env.nodeEnv}').`);
    }

    const expectedDb = (process.env.EXPECTED_STAGING_DB || '').trim();
    const configuredDb = (env.db.database || '').trim();

    if (!expectedDb) {
        throw new Error('SAFETY ABORT: EXPECTED_STAGING_DB must be set in .env to positively identify the staging database.');
    }
    if (configuredDb !== expectedDb) {
        throw new Error(`SAFETY ABORT: DB_NAME ('${configuredDb}') does not match EXPECTED_STAGING_DB ('${expectedDb}').`);
    }
    if (!/(staging|test)/i.test(configuredDb)) {
        throw new Error(`SAFETY ABORT: Database name '${configuredDb}' does not contain 'staging' or 'test'. Refusing to proceed.`);
    }

    return {
        environment: env.nodeEnv,
        database: configuredDb,
        host: env.db.host,
    };
}

module.exports = { assertStagingDatabase };

const app = require('./app');
const env = require('./config/env');
const { closePool } = require('./database/pool');
const { runMigrations } = require('./database/migrate');

let server = null;

async function start() {
    try {
        // Automatically apply pending idempotent SQL migrations on startup
        // (eliminates manual phpMyAdmin SQL imports on Hostinger)
        const mig = await runMigrations();
        if (mig.newlyApplied.length > 0) {
            console.log('[STARTUP] Applied MySQL migrations:', mig.newlyApplied);
        }
    } catch (err) {
        console.error('[STARTUP_MIGRATION_WARN]', err.message);
    }

    server = app.listen(env.port, () => {
        console.log(`DEVNAJI API running on port ${env.port} (${env.nodeEnv})`);
    });
}

async function shutdown(signal) {
    console.log(`\nReceived ${signal}. Closing HTTP server and MySQL pool...`);
    if (server) {
        server.close(async () => {
            await closePool();
            process.exit(0);
        });
    } else {
        await closePool();
        process.exit(0);
    }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start();

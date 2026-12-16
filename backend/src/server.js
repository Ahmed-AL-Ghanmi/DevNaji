const app = require('./app');
const env = require('./config/env');
const { closePool } = require('./database/pool');

const server = app.listen(env.port, () => {
    console.log(`DEVNAJI API running on port ${env.port} (${env.nodeEnv})`);
});

async function shutdown(signal) {
    console.log(`\nReceived ${signal}. Closing HTTP server and MySQL pool...`);
    server.close(async () => {
        await closePool();
        process.exit(0);
    });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

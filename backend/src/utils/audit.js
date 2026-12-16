const db = require('../database/pool');

async function logAudit({ userId = null, action, entityType, entityId = null, details = null, ipAddress = null }) {
    try {
        await db.query(
            `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                userId,
                String(action).slice(0, 100),
                String(entityType).slice(0, 60),
                entityId !== null && entityId !== undefined ? String(entityId).slice(0, 64) : null,
                details ? JSON.stringify(details) : null,
                ipAddress ? String(ipAddress).slice(0, 45) : null,
            ]
        );
    } catch (err) {
        // Audit logging should not crash the main request if DB logging fails
        console.error('[AUDIT_LOG_ERROR]', err.message);
    }
}

module.exports = { logAudit };

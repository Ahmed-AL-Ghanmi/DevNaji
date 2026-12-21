const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, isValidEmail, isValidUrlOrRelative } = require('../utils/validators');
const { logAudit } = require('../utils/audit');

const ALLOWED_KEYS = [
    'site_name',
    'hero_available',
    'contact_email',
    'notify_email',
    'whatsapp_number',
    'github_url',
    'linkedin_url',
    'twitter_url',
    'instagram_url',
    'facebook_url',
    'stat_satisfaction',
    'stat_projects',
    'stat_experience',
    'admin_scratchpad',
    // Words of the first view, one per language; an empty one shows the text written in js/translations.js
    'hero_tag_ar', 'hero_tag_en', 'hero_tag_tr',
    'hero_lead_ar', 'hero_lead_en', 'hero_lead_tr',
];

exports.getPublic = async (_req, res, next) => {
    try {
        const rows = await db.query('SELECT setting_key, setting_value FROM site_settings');
        const settings = {};
        for (const r of rows) {
            if (ALLOWED_KEYS.includes(r.setting_key) && r.setting_key !== 'notify_email' && r.setting_key !== 'admin_scratchpad') {
                settings[r.setting_key] = r.setting_value;
            }
        }
        res.json({ success: true, data: settings });
    } catch (err) {
        next(err);
    }
};

exports.getAdmin = async (_req, res, next) => {
    try {
        const rows = await db.query('SELECT setting_key, setting_value FROM site_settings');
        const settings = {};
        for (const r of rows) {
            settings[r.setting_key] = r.setting_value;
        }
        res.json({ success: true, data: settings });
    } catch (err) {
        next(err);
    }
};

exports.updateAdmin = async (req, res, next) => {
    try {
        const body = req.body || {};
        const updates = [];

        for (const key of ALLOWED_KEYS) {
            if (body[key] === undefined) continue;
            const val = cleanString(body[key], 500);

            if ((key === 'contact_email' || key === 'notify_email') && val && !isValidEmail(val)) {
                return next(new AppError(`Invalid email for ${key}`, 400));
            }
            if (key.endsWith('_url') && val && !isValidUrlOrRelative(val)) {
                return next(new AppError(`Invalid URL for ${key}`, 400));
            }
            updates.push([key, val]);
        }

        if (updates.length === 0) {
            return next(new AppError('No valid settings provided.', 400));
        }

        await db.withTransaction(async conn => {
            for (const [k, v] of updates) {
                await conn.execute(
                    `INSERT INTO site_settings (setting_key, setting_value)
                     VALUES (?, ?)
                     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
                    [k, v]
                );
            }
        });

        await logAudit({
            userId: req.user.id,
            action: 'SETTINGS_UPDATE',
            entityType: 'site_settings',
            details: { keys: updates.map(u => u[0]) },
            ipAddress: getClientIp(req),
        });

        const rows = await db.query('SELECT setting_key, setting_value FROM site_settings');
        const settings = {};
        for (const r of rows) settings[r.setting_key] = r.setting_value;
        res.json({ success: true, data: settings });
    } catch (err) {
        next(err);
    }
};

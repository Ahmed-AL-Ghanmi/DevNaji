const express = require('express');
const rateLimit = require('express-rate-limit');
const assistant = require('../services/assistantService');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

const assistantLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: 'Too many messages. Please try again later.' },
});

// Public, but only says whether an AI provider is connected
router.get('/status', (_req, res) => {
    res.json({ success: true, data: { ai: assistant.isConfigured() } });
});

router.post('/messages', assistantLimiter, async (req, res, next) => {
    try {
        const { message, language } = req.body || {};
        if (typeof message !== 'string') {
            return next(new AppError('A text message is required.', 400));
        }
        // eslint-disable-next-line no-control-regex
        const text = message.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ').trim();
        if (!text || text.length > assistant.MAX_MESSAGE) {
            return next(new AppError(`A message of 1 to ${assistant.MAX_MESSAGE} characters is required.`, 400));
        }
        const lang = Object.hasOwn(assistant.LANGUAGES, language) ? language : 'en';
        res.json({ success: true, data: { reply: await assistant.reply({ message: text, language: lang }) } });
    } catch (err) {
        next(err);
    }
});

module.exports = router;

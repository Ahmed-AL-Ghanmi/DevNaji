const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const apiLimiter = rateLimit({
    windowMs: env.rateLimit.windowMs,
    max: env.rateLimit.max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: 'Too many requests, please try again later.' },
});

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.rateLimit.loginMax,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { success: false, error: 'Too many failed login attempts. Please wait 15 minutes.' },
});

// The limit above is per address; this one is per account, for guesses spread over many addresses.
// It is high on purpose: a low one would let a stranger lock the owner out.
const accountLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 50,
    standardHeaders: false,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    keyGenerator: req => `account:${typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 190) : ''}`,
    message: { success: false, error: 'Too many failed login attempts. Please wait 15 minutes.' },
});

module.exports = { apiLimiter, loginLimiter, accountLimiter };

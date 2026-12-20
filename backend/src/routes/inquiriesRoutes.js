const express = require('express');
const rateLimit = require('express-rate-limit');
const inquiriesController = require('../controllers/inquiriesController');

const router = express.Router();

const inquiryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: 'Too many inquiry submissions. Please try again later.' },
});

// Public inquiry / quotation submission (contact form, chat widget, quotation)
router.post('/', inquiryLimiter, inquiriesController.createPublic);

module.exports = router;

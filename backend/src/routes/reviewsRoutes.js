const express = require('express');
const rateLimit = require('express-rate-limit');
const reviewsController = require('../controllers/reviewsController');
const { requireAuth, requireRole, csrfProtection } = require('../middleware/auth');

const router = express.Router();

// Public routes
router.get('/', reviewsController.listApproved);
const reviewLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: 'Too many reviews submitted. Please try again later.' },
});
router.post('/', reviewLimiter, reviewsController.createPublic);

// Protected routes
router.put('/:id', requireAuth, requireRole('admin', 'editor'), csrfProtection, reviewsController.updateAdmin);
router.delete('/:id', requireAuth, requireRole('admin'), csrfProtection, reviewsController.remove);

module.exports = router;

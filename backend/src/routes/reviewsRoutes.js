const express = require('express');
const reviewsController = require('../controllers/reviewsController');
const { requireAuth, requireRole, csrfProtection } = require('../middleware/auth');

const router = express.Router();

// Public routes
router.get('/', reviewsController.listApproved);
router.post('/', reviewsController.createPublic);

// Protected routes
router.put('/:id', requireAuth, requireRole('admin', 'editor'), csrfProtection, reviewsController.updateAdmin);
router.delete('/:id', requireAuth, requireRole('admin'), csrfProtection, reviewsController.remove);

module.exports = router;

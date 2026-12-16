const express = require('express');
const projectsController = require('../controllers/projectsController');
const { requireAuth, requireRole, csrfProtection } = require('../middleware/auth');

const router = express.Router();

// Public routes
router.get('/', projectsController.listPublic);
router.get('/:id', projectsController.getById);

// Protected routes (Admin & Editor can create/update; Admin-only delete)
router.post('/', requireAuth, requireRole('admin', 'editor'), csrfProtection, projectsController.create);
router.put('/:id', requireAuth, requireRole('admin', 'editor'), csrfProtection, projectsController.update);
router.delete('/:id', requireAuth, requireRole('admin'), csrfProtection, projectsController.remove);

module.exports = router;

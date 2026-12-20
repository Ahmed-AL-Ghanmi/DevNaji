const express = require('express');
const reviewsController = require('../controllers/reviewsController');
const inquiriesController = require('../controllers/inquiriesController');
const clientsController = require('../controllers/clientsController');
const tasksController = require('../controllers/tasksController');
const auditController = require('../controllers/auditController');
const settingsController = require('../controllers/settingsController');
const accountingController = require('../controllers/accountingController');
const quotationsController = require('../controllers/quotationsController');
const projectsController = require('../controllers/projectsController');
const { requireAuth, requireRole, csrfProtection } = require('../middleware/auth');

const router = express.Router();

// All /api/v1/admin/* routes require authentication
router.use(requireAuth);

// All projects incl. draft/archived (public /projects returns published only)
router.get('/projects', requireRole('admin', 'editor', 'viewer'), projectsController.listAdmin);

// Reviews moderation list (Admin, Editor, Viewer)
router.get('/reviews', requireRole('admin', 'editor', 'viewer'), reviewsController.listAllAdmin);

// Inquiries management
router.get('/inquiries', requireRole('admin', 'editor', 'viewer'), inquiriesController.listAdmin);
router.put('/inquiries/:id', requireRole('admin', 'editor'), csrfProtection, inquiriesController.updateAdmin);
router.delete('/inquiries/:id', requireRole('admin'), csrfProtection, inquiriesController.removeAdmin);

// Clients CRM
router.get('/clients', requireRole('admin', 'editor', 'viewer'), clientsController.list);
router.post('/clients', requireRole('admin', 'editor'), csrfProtection, clientsController.create);
router.put('/clients/:id', requireRole('admin', 'editor'), csrfProtection, clientsController.update);
router.delete('/clients/:id', requireRole('admin'), csrfProtection, clientsController.remove);

// Tasks & Project Tracking
router.get('/tasks', requireRole('admin', 'editor', 'viewer'), tasksController.list);
router.post('/tasks', requireRole('admin', 'editor'), csrfProtection, tasksController.create);
router.put('/tasks/:id', requireRole('admin', 'editor'), csrfProtection, tasksController.update);
router.delete('/tasks/:id', requireRole('admin'), csrfProtection, tasksController.remove);

// Audit Logs (Admin only)
router.get('/audit-logs', requireRole('admin'), auditController.list);

// Site Settings (Admin only)
router.get('/settings', requireRole('admin', 'editor', 'viewer'), settingsController.getAdmin);
router.put('/settings', requireRole('admin'), csrfProtection, settingsController.updateAdmin);

// Project Accounting & Profit Tracking
router.get('/accounting', requireRole('admin', 'editor', 'viewer'), accountingController.list);
router.post('/accounting', requireRole('admin', 'editor'), csrfProtection, accountingController.create);
router.put('/accounting/:id', requireRole('admin', 'editor'), csrfProtection, accountingController.update);
router.delete('/accounting/:id', requireRole('admin'), csrfProtection, accountingController.remove);

// Quotations & Proposals
router.get('/quotations', requireRole('admin', 'editor', 'viewer'), quotationsController.list);
router.post('/quotations', requireRole('admin', 'editor'), csrfProtection, quotationsController.create);
router.put('/quotations/:id', requireRole('admin', 'editor'), csrfProtection, quotationsController.update);
router.delete('/quotations/:id', requireRole('admin'), csrfProtection, quotationsController.remove);

module.exports = router;

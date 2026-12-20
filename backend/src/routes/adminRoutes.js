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
const ws = require('../controllers/workspaceController');
const { requireAuth, requireRole, csrfProtection } = require('../middleware/auth');

const router = express.Router();

const READ = requireRole('admin', 'editor', 'viewer');
const WRITE = [requireRole('admin', 'editor'), csrfProtection];
const ADMIN = [requireRole('admin'), csrfProtection];

// All /api/v1/admin/* routes require authentication
router.use(requireAuth);

// Workspace: dashboard, notifications, search, preferences, staff list
router.get('/dashboard', READ, ws.dashboard);
router.get('/notifications', READ, ws.notifications);
// marking read is per-user state, so viewers may do it too (still CSRF-protected)
router.post('/notifications/read', READ, csrfProtection, ws.markNotificationsRead);
router.get('/search', READ, ws.search);
router.get('/me/preferences', READ, ws.getPreferences);
router.put('/me/preferences', READ, csrfProtection, ws.updatePreferences);
router.get('/users', READ, ws.listUsers);

// All projects incl. draft/archived (public /projects returns published only)
router.get('/projects', READ, projectsController.listAdmin);

// Reviews moderation list (Admin, Editor, Viewer)
router.get('/reviews', READ, reviewsController.listAllAdmin);

// Inquiries management
router.get('/inquiries', READ, inquiriesController.listAdmin);
router.post('/inquiries/bulk', ...WRITE, inquiriesController.bulkAdmin);
router.put('/inquiries/:id', ...WRITE, inquiriesController.updateAdmin);
router.delete('/inquiries/:id', ...ADMIN, inquiriesController.removeAdmin);

// Clients CRM
router.get('/clients', READ, clientsController.list);
router.post('/clients', ...WRITE, clientsController.create);
router.get('/clients/:id/timeline', READ, clientsController.timeline);
router.post('/clients/:id/activities', ...WRITE, clientsController.addActivity);
router.put('/clients/:id', ...WRITE, clientsController.update);
router.delete('/clients/:id', ...ADMIN, clientsController.remove);

// Tasks & Project Tracking
router.get('/tasks', READ, tasksController.list);
router.post('/tasks', ...WRITE, tasksController.create);
router.post('/tasks/reorder', ...WRITE, tasksController.reorder);
router.post('/tasks/bulk', ...WRITE, tasksController.bulk);
router.put('/tasks/:id', ...WRITE, tasksController.update);
router.delete('/tasks/:id', ...ADMIN, tasksController.remove);

// Task templates
router.get('/task-templates', READ, ws.listTemplates);
router.post('/task-templates', ...WRITE, ws.createTemplate);
router.post('/task-templates/:id/apply', ...WRITE, ws.applyTemplate);
router.delete('/task-templates/:id', ...ADMIN, ws.deleteTemplate);

// Notes (private notes: owner only — enforced in controller)
router.get('/notes', READ, ws.listNotes);
router.post('/notes', ...WRITE, ws.createNote);
router.put('/notes/:id', ...WRITE, ws.updateNote);
router.delete('/notes/:id', ...WRITE, ws.deleteNote);

// Calendar & events
router.get('/calendar', READ, ws.calendar);
router.post('/events', ...WRITE, ws.createEvent);
router.put('/events/:id', ...WRITE, ws.updateEvent);
router.delete('/events/:id', ...WRITE, ws.deleteEvent);

// Audit Logs (Admin only)
router.get('/audit-logs', requireRole('admin'), auditController.list);

// Site Settings (Admin only)
router.get('/settings', READ, settingsController.getAdmin);
router.put('/settings', ...ADMIN, settingsController.updateAdmin);

// Project Accounting & Profit Tracking
router.get('/accounting', READ, accountingController.list);
router.get('/accounting/report', READ, accountingController.report);
router.post('/accounting', ...WRITE, accountingController.create);
router.get('/accounting/:id/transactions', READ, accountingController.listTransactions);
router.post('/accounting/:id/transactions', ...WRITE, accountingController.addTransaction);
router.delete('/accounting/:id/transactions/:txId', ...ADMIN, accountingController.deleteTransaction);
router.put('/accounting/:id', ...WRITE, accountingController.update);
router.delete('/accounting/:id', ...ADMIN, accountingController.remove);

// Quotations & Proposals
router.get('/quotations', READ, quotationsController.list);
router.post('/quotations', ...WRITE, quotationsController.create);
router.put('/quotations/:id', ...WRITE, quotationsController.update);
router.delete('/quotations/:id', ...ADMIN, quotationsController.remove);

module.exports = router;

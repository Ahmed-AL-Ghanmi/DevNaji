const express = require('express');
const authController = require('../controllers/authController');
const { requireAuth, csrfProtection } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.get('/csrf', authController.getCsrfToken);
router.post('/login', loginLimiter, csrfProtection, authController.login);
router.post('/logout', requireAuth, csrfProtection, authController.logout);
router.get('/me', requireAuth, authController.me);
router.post('/reset-password', requireAuth, csrfProtection, authController.resetPassword);
router.get('/sessions', requireAuth, authController.listSessions);
router.post('/sessions/revoke-others', requireAuth, csrfProtection, authController.revokeOtherSessions);

module.exports = router;

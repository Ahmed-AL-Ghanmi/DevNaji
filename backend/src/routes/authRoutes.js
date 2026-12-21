const express = require('express');
const authController = require('../controllers/authController');
const { requireAuth, csrfProtection } = require('../middleware/auth');
const { loginLimiter, accountLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.get('/csrf', authController.getCsrfToken);
router.post('/login', loginLimiter, accountLimiter, csrfProtection, authController.login);
router.post('/logout', requireAuth, csrfProtection, authController.logout);
router.get('/me', requireAuth, authController.me);
// Same limit as the login: a stolen session must not allow guessing the current password
router.post('/reset-password', loginLimiter, requireAuth, csrfProtection, authController.resetPassword);
router.get('/sessions', requireAuth, authController.listSessions);
router.post('/sessions/revoke-others', requireAuth, csrfProtection, authController.revokeOtherSessions);

module.exports = router;

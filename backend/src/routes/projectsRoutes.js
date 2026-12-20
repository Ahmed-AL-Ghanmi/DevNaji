const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const projectsController = require('../controllers/projectsController');
const { requireAuth, requireRole, csrfProtection } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

const uploadDir = path.resolve(__dirname, '../../../images/uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_MIMES = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'image/gif': '.gif',
};

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
        const ext = ALLOWED_MIMES[file.mimetype] || '.png';
        const rand = crypto.randomBytes(8).toString('hex');
        cb(null, `proj_${Date.now()}_${rand}${ext}`);
    },
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        if (ALLOWED_MIMES[file.mimetype]) {
            cb(null, true);
        } else {
            cb(new AppError('Invalid image format. Allowed: PNG, JPG, WEBP, GIF.', 400));
        }
    },
});

// Public routes
router.get('/', projectsController.listPublic);
router.get('/:id', projectsController.getById);

// Protected image upload (Admin & Editor)
router.post(
    '/upload-image',
    requireAuth,
    requireRole('admin', 'editor'),
    csrfProtection,
    upload.single('image'),
    projectsController.uploadImage
);

// Protected CRUD routes (Admin & Editor can create/update; Admin-only delete)
router.post('/', requireAuth, requireRole('admin', 'editor'), csrfProtection, projectsController.create);
router.put('/:id', requireAuth, requireRole('admin', 'editor'), csrfProtection, projectsController.update);
router.delete('/:id', requireAuth, requireRole('admin'), csrfProtection, projectsController.remove);

module.exports = router;

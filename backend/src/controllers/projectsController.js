const fs = require('fs/promises');
const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, isValidUrlOrRelative, parseTechnologies } = require('../utils/validators');
const { logAudit } = require('../utils/audit');
const { detectImageFile } = require('../utils/imageType');

function formatProject(row) {
    let technologies = [];
    if (Array.isArray(row.technologies)) {
        technologies = row.technologies;
    } else if (typeof row.technologies === 'string') {
        try {
            technologies = JSON.parse(row.technologies);
        } catch {
            technologies = [];
        }
    }
    return {
        id: row.id,
        firebase_id: row.firebase_id,
        title: row.title,
        title_en: row.title_en,
        title_tr: row.title_tr,
        description: row.description_ar,
        description_ar: row.description_ar,
        description_en: row.description_en,
        description_tr: row.description_tr,
        image: row.image,
        link: row.project_url,
        project_url: row.project_url,
        category: row.category,
        type: row.type,
        year: row.year,
        technologies,
        status: row.status,
        sort_order: row.sort_order,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

/** Public view: without internal fields */
function formatPublicProject(row) {
    const { firebase_id, status, sort_order, createdAt, updatedAt, ...rest } = formatProject(row);
    return rest;
}

exports.listPublic = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT * FROM projects WHERE status = 'published' ORDER BY sort_order ASC, created_at DESC`
        );
        res.json({ success: true, data: rows.map(formatPublicProject) });
    } catch (err) {
        next(err);
    }
};

exports.listAdmin = async (req, res, next) => {
    try {
        const rows = await db.query('SELECT * FROM projects ORDER BY sort_order ASC, created_at DESC');
        res.json({ success: true, data: rows.map(formatProject) });
    } catch (err) {
        next(err);
    }
};

exports.getById = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return next(new AppError('Invalid project ID.', 400));
        }
        const rows = await db.query('SELECT * FROM projects WHERE id = ? LIMIT 1', [id]);
        if (!rows[0] || rows[0].status !== 'published') {
            return next(new AppError('Project not found.', 404));
        }
        res.json({ success: true, data: formatPublicProject(rows[0]) });
    } catch (err) {
        next(err);
    }
};

exports.create = async (req, res, next) => {
    try {
        const b = req.body || {};
        const title = cleanString(b.title, 200);
        const descriptionAr = cleanString(b.description_ar || b.description, 5000);
        if (!title || !descriptionAr) {
            return next(new AppError('Arabic title and description are required.', 400));
        }

        const link = b.project_url || b.link || '#';
        const image = b.image || 'images/logo.png';
        if (!isValidUrlOrRelative(link) || !isValidUrlOrRelative(image)) {
            return next(new AppError('Invalid project URL or image path.', 400));
        }

        const technologies = parseTechnologies(b.technologies);
        const status = ['published', 'draft', 'archived'].includes(b.status) ? b.status : 'published';

        const result = await db.query(
            `INSERT INTO projects
             (title, title_en, title_tr, description_ar, description_en, description_tr,
              image, project_url, category, type, year, technologies, status, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                title,
                cleanString(b.title_en, 200) || null,
                cleanString(b.title_tr, 200) || null,
                descriptionAr,
                cleanString(b.description_en, 5000) || null,
                cleanString(b.description_tr, 5000) || null,
                cleanString(image, 500),
                cleanString(link, 500),
                cleanString(b.category || 'web', 100),
                cleanString(b.type, 120) || null,
                cleanString(b.year, 20) || null,
                JSON.stringify(technologies),
                status,
                parseInt(b.sort_order, 10) || 0,
            ]
        );

        await logAudit({
            userId: req.user.id,
            action: 'PROJECT_CREATE',
            entityType: 'project',
            entityId: result.insertId,
            details: { title },
            ipAddress: getClientIp(req),
        });

        const [created] = await db.query('SELECT * FROM projects WHERE id = ?', [result.insertId]);
        res.status(201).json({ success: true, data: formatProject(created) });
    } catch (err) {
        next(err);
    }
};

exports.update = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return next(new AppError('Invalid project ID.', 400));
        }

        const existing = await db.query('SELECT * FROM projects WHERE id = ? LIMIT 1', [id]);
        if (!existing[0]) {
            return next(new AppError('Project not found.', 404));
        }

        const b = req.body || {};
        const link = b.project_url ?? b.link ?? existing[0].project_url;
        const image = b.image ?? existing[0].image;
        if (!isValidUrlOrRelative(link) || !isValidUrlOrRelative(image)) {
            return next(new AppError('Invalid project URL or image path.', 400));
        }

        const technologies = b.technologies !== undefined
            ? parseTechnologies(b.technologies)
            : formatProject(existing[0]).technologies;
        const status = ['published', 'draft', 'archived'].includes(b.status) ? b.status : existing[0].status;

        await db.query(
            `UPDATE projects SET
              title = ?, title_en = ?, title_tr = ?,
              description_ar = ?, description_en = ?, description_tr = ?,
              image = ?, project_url = ?, category = ?, type = ?, year = ?,
              technologies = ?, status = ?, sort_order = ?
             WHERE id = ?`,
            [
                cleanString(b.title ?? existing[0].title, 200),
                cleanString(b.title_en ?? existing[0].title_en, 200) || null,
                cleanString(b.title_tr ?? existing[0].title_tr, 200) || null,
                cleanString(b.description_ar ?? b.description ?? existing[0].description_ar, 5000),
                cleanString(b.description_en ?? existing[0].description_en, 5000) || null,
                cleanString(b.description_tr ?? existing[0].description_tr, 5000) || null,
                cleanString(image, 500),
                cleanString(link, 500),
                cleanString(b.category ?? existing[0].category, 100),
                cleanString(b.type ?? existing[0].type, 120) || null,
                cleanString(b.year ?? existing[0].year, 20) || null,
                JSON.stringify(technologies),
                status,
                b.sort_order !== undefined ? (parseInt(b.sort_order, 10) || 0) : existing[0].sort_order,
                id,
            ]
        );

        await logAudit({
            userId: req.user.id,
            action: 'PROJECT_UPDATE',
            entityType: 'project',
            entityId: id,
            ipAddress: getClientIp(req),
        });

        const [updated] = await db.query('SELECT * FROM projects WHERE id = ?', [id]);
        res.json({ success: true, data: formatProject(updated) });
    } catch (err) {
        next(err);
    }
};

exports.uploadImage = async (req, res, next) => {
    try {
        if (!req.file) {
            return next(new AppError('Please select an image file to upload.', 400));
        }
        // The declared type comes from the client: check the content, and drop the file if it is no image
        if ((await detectImageFile(req.file.path)) !== req.file.mimetype) {
            await fs.unlink(req.file.path).catch(() => {});
            return next(new AppError('The file content is not a valid PNG, JPG, WEBP or GIF image.', 400));
        }
        const relativePath = `images/uploads/${req.file.filename}`;
        await logAudit({
            userId: req.user.id,
            action: 'PROJECT_IMAGE_UPLOAD',
            entityType: 'project',
            details: { path: relativePath, size: req.file.size },
            ipAddress: getClientIp(req),
        });
        res.status(201).json({ success: true, data: { path: relativePath } });
    } catch (err) {
        next(err);
    }
};

exports.remove = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return next(new AppError('Invalid project ID.', 400));
        }

        const result = await db.query('DELETE FROM projects WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return next(new AppError('Project not found.', 404));
        }

        await logAudit({
            userId: req.user.id,
            action: 'PROJECT_DELETE',
            entityType: 'project',
            entityId: id,
            ipAddress: getClientIp(req),
        });

        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, parseOptionalDate } = require('../utils/validators');
const { logAudit } = require('../utils/audit');

exports.list = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT t.*, p.title AS project_title
             FROM tasks t
             LEFT JOIN projects p ON p.id = t.project_id
             ORDER BY t.created_at DESC`
        );
        res.json({ success: true, data: rows });
    } catch (err) {
        next(err);
    }
};

exports.create = async (req, res, next) => {
    try {
        const b = req.body || {};
        const projectId = parseInt(b.project_id, 10);
        const title = cleanString(b.title, 200);
        if (!Number.isInteger(projectId) || projectId <= 0 || !title) {
            return next(new AppError('Valid project_id and title are required.', 400));
        }

        const status = ['todo', 'in_progress', 'review', 'done'].includes(b.status) ? b.status : 'todo';
        const priority = ['low', 'medium', 'high', 'urgent'].includes(b.priority) ? b.priority : 'medium';
        const dueDate = parseOptionalDate(b.due_date);
        if (dueDate === undefined) return next(new AppError('Invalid due_date (expected YYYY-MM-DD).', 400));

        const result = await db.query(
            `INSERT INTO tasks (project_id, title, description, status, priority, due_date)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [projectId, title, cleanString(b.description, 5000) || null, status, priority, dueDate]
        );

        await logAudit({
            userId: req.user.id,
            action: 'TASK_CREATE',
            entityType: 'task',
            entityId: result.insertId,
            ipAddress: getClientIp(req),
        });

        const [created] = await db.query('SELECT * FROM tasks WHERE id = ?', [result.insertId]);
        res.status(201).json({ success: true, data: created });
    } catch (err) {
        next(err);
    }
};

exports.update = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return next(new AppError('Invalid task ID.', 400));

        const existing = await db.query('SELECT * FROM tasks WHERE id = ? LIMIT 1', [id]);
        if (!existing[0]) return next(new AppError('Task not found.', 404));

        const b = req.body || {};
        const status = ['todo', 'in_progress', 'review', 'done'].includes(b.status) ? b.status : existing[0].status;
        const priority = ['low', 'medium', 'high', 'urgent'].includes(b.priority) ? b.priority : existing[0].priority;
        const dueDate = b.due_date !== undefined ? parseOptionalDate(b.due_date) : existing[0].due_date;
        if (dueDate === undefined) return next(new AppError('Invalid due_date (expected YYYY-MM-DD).', 400));

        await db.query(
            `UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ? WHERE id = ?`,
            [
                cleanString(b.title ?? existing[0].title, 200),
                cleanString(b.description ?? existing[0].description, 5000) || null,
                status,
                priority,
                dueDate,
                id,
            ]
        );

        await logAudit({
            userId: req.user.id,
            action: 'TASK_UPDATE',
            entityType: 'task',
            entityId: id,
            ipAddress: getClientIp(req),
        });

        const [updated] = await db.query('SELECT * FROM tasks WHERE id = ?', [id]);
        res.json({ success: true, data: updated });
    } catch (err) {
        next(err);
    }
};

exports.remove = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return next(new AppError('Invalid task ID.', 400));

        const result = await db.query('DELETE FROM tasks WHERE id = ?', [id]);
        if (result.affectedRows === 0) return next(new AppError('Task not found.', 404));

        await logAudit({
            userId: req.user.id,
            action: 'TASK_DELETE',
            entityType: 'task',
            entityId: id,
            ipAddress: getClientIp(req),
        });

        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

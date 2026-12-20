const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, parseOptionalDate } = require('../utils/validators');
const { logAudit } = require('../utils/audit');

const STATUSES = ['todo', 'in_progress', 'review', 'done'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const optId = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = parseInt(v, 10);
    return Number.isInteger(n) && n > 0 ? n : undefined;
};
const clampProgress = (v, fallback) => {
    if (v === undefined) return fallback;
    const n = parseInt(v, 10);
    return Number.isInteger(n) ? Math.max(0, Math.min(100, n)) : fallback;
};

const TASK_SELECT = `SELECT t.*, p.title AS project_title, u.name AS assignee_name
             FROM tasks t
             LEFT JOIN projects p ON p.id = t.project_id
             LEFT JOIN users u ON u.id = t.assignee_id`;

exports.list = async (req, res, next) => {
    try {
        const archived = req.query.archived === '1';
        const rows = await db.query(
            `${TASK_SELECT}
             WHERE ${archived ? 't.archived_at IS NOT NULL' : 't.archived_at IS NULL'}
             ORDER BY t.sort_order ASC, t.created_at DESC`
        );
        res.json({ success: true, data: rows });
    } catch (err) {
        next(err);
    }
};

exports.create = async (req, res, next) => {
    try {
        const b = req.body || {};
        // project is optional since migration 005 (general business tasks)
        const projectId = optId(b.project_id);
        const assigneeId = optId(b.assignee_id);
        const title = cleanString(b.title, 200);
        if (projectId === undefined || assigneeId === undefined || !title) {
            return next(new AppError('A task title is required; project_id / assignee_id must be valid IDs when given.', 400));
        }

        const status = STATUSES.includes(b.status) ? b.status : 'todo';
        const priority = PRIORITIES.includes(b.priority) ? b.priority : 'medium';
        const dueDate = parseOptionalDate(b.due_date);
        if (dueDate === undefined) return next(new AppError('Invalid due_date (expected YYYY-MM-DD).', 400));
        const progress = status === 'done' ? 100 : clampProgress(b.progress, 0);

        const result = await db.query(
            `INSERT INTO tasks (project_id, assignee_id, title, description, status, priority, progress, due_date)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [projectId, assigneeId, title, cleanString(b.description, 5000) || null, status, priority, progress, dueDate]
        );

        await logAudit({
            userId: req.user.id,
            action: 'TASK_CREATE',
            entityType: 'task',
            entityId: result.insertId,
            ipAddress: getClientIp(req),
        });

        const [created] = await db.query(`${TASK_SELECT} WHERE t.id = ?`, [result.insertId]);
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
        const cur = existing[0];

        const b = req.body || {};
        const status = STATUSES.includes(b.status) ? b.status : cur.status;
        const priority = PRIORITIES.includes(b.priority) ? b.priority : cur.priority;
        const dueDate = b.due_date !== undefined ? parseOptionalDate(b.due_date) : cur.due_date;
        if (dueDate === undefined) return next(new AppError('Invalid due_date (expected YYYY-MM-DD).', 400));
        const projectId = b.project_id !== undefined ? optId(b.project_id) : cur.project_id;
        const assigneeId = b.assignee_id !== undefined ? optId(b.assignee_id) : cur.assignee_id;
        if (projectId === undefined || assigneeId === undefined) return next(new AppError('Invalid project_id or assignee_id.', 400));
        let progress = clampProgress(b.progress, cur.progress);
        if (status === 'done' && b.progress === undefined) progress = 100;
        let archivedAt = cur.archived_at;
        if (b.archived !== undefined) archivedAt = b.archived ? new Date() : null;

        await db.query(
            `UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ?,
                project_id = ?, assignee_id = ?, progress = ?, archived_at = ?
             WHERE id = ?`,
            [
                cleanString(b.title ?? cur.title, 200) || cur.title,
                cleanString(b.description ?? cur.description, 5000) || null,
                status,
                priority,
                dueDate,
                projectId,
                assigneeId,
                progress,
                archivedAt,
                id,
            ]
        );

        await logAudit({
            userId: req.user.id,
            action: 'TASK_UPDATE',
            entityType: 'task',
            entityId: id,
            details: b.status && b.status !== cur.status ? { status } : null,
            ipAddress: getClientIp(req),
        });

        const [updated] = await db.query(`${TASK_SELECT} WHERE t.id = ?`, [id]);
        res.json({ success: true, data: updated });
    } catch (err) {
        next(err);
    }
};

/** Board drag & drop: [{id, status, sort_order}] applied in one transaction */
exports.reorder = async (req, res, next) => {
    try {
        const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 500) : [];
        const clean = items.map(it => ({
            id: parseInt(it?.id, 10),
            status: STATUSES.includes(it?.status) ? it.status : null,
            sort: parseInt(it?.sort_order, 10) || 0,
        })).filter(it => Number.isInteger(it.id) && it.id > 0 && it.status);
        if (clean.length === 0) return next(new AppError('No valid items to reorder.', 400));

        await db.withTransaction(async conn => {
            for (const it of clean) {
                await conn.execute(
                    `UPDATE tasks SET status = ?, sort_order = ?,
                        progress = CASE WHEN ? = 'done' THEN 100 ELSE progress END
                     WHERE id = ?`,
                    [it.status, it.sort, it.status, it.id]
                );
            }
        });
        await logAudit({ userId: req.user.id, action: 'TASK_REORDER', entityType: 'task', details: { count: clean.length }, ipAddress: getClientIp(req) });
        res.json({ success: true, updated: clean.length });
    } catch (err) {
        next(err);
    }
};

/** Bulk actions: {ids:[], action:'status'|'archive'|'unarchive'|'delete', status?} */
exports.bulk = async (req, res, next) => {
    try {
        const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [])
            .map(v => parseInt(v, 10)).filter(n => Number.isInteger(n) && n > 0).slice(0, 500);
        const action = req.body?.action;
        if (ids.length === 0) return next(new AppError('No task IDs given.', 400));
        const marks = ids.map(() => '?').join(',');

        let result;
        if (action === 'status' && STATUSES.includes(req.body.status)) {
            result = await db.query(
                `UPDATE tasks SET status = ?, progress = CASE WHEN ? = 'done' THEN 100 ELSE progress END WHERE id IN (${marks})`,
                [req.body.status, req.body.status, ...ids]
            );
        } else if (action === 'archive') {
            result = await db.query(`UPDATE tasks SET archived_at = NOW() WHERE id IN (${marks})`, ids);
        } else if (action === 'unarchive') {
            result = await db.query(`UPDATE tasks SET archived_at = NULL WHERE id IN (${marks})`, ids);
        } else if (action === 'delete') {
            if (req.user.role !== 'admin') return next(new AppError('Only admins can delete tasks.', 403));
            result = await db.query(`DELETE FROM tasks WHERE id IN (${marks})`, ids);
        } else {
            return next(new AppError('Unknown bulk action.', 400));
        }
        await logAudit({ userId: req.user.id, action: `TASK_BULK_${String(action).toUpperCase()}`, entityType: 'task', details: { ids }, ipAddress: getClientIp(req) });
        res.json({ success: true, affected: result.affectedRows });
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

const db = require('../database/pool');
const { AppError } = require('../middleware/errorHandler');
const { getClientIp } = require('../middleware/auth');
const { cleanString, parseOptionalDate } = require('../utils/validators');
const { logAudit } = require('../utils/audit');

function toMoney(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.round(num * 100) / 100;
}

function formatRecord(row) {
    const agreed = Number(row.agreed_price || 0);
    const collected = Number(row.collected_amount || 0);
    const expenses = Number(row.expenses_amount || 0);
    return {
        id: row.id,
        project_id: row.project_id,
        project_name: row.project_title || row.project_name,
        client_name: row.client_name,
        currency: row.currency || 'USD',
        agreed_price: agreed,
        collected_amount: collected,
        expenses_amount: expenses,
        remaining_amount: Math.round((agreed - collected) * 100) / 100,
        net_profit: Math.round((collected - expenses) * 100) / 100,
        notes: row.notes,
        created_at: row.created_at,
        updated_at: row.updated_at,
    };
}

exports.list = async (_req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT f.*, p.title AS project_title
             FROM project_finances f
             LEFT JOIN projects p ON p.id = f.project_id
             ORDER BY f.created_at DESC`
        );
        const records = rows.map(formatRecord);
        const summary = records.reduce(
            (acc, r) => {
                acc.totalAgreed += r.agreed_price;
                acc.totalCollected += r.collected_amount;
                acc.totalExpenses += r.expenses_amount;
                acc.totalRemaining += r.remaining_amount;
                acc.netProfit += r.net_profit;
                return acc;
            },
            { totalAgreed: 0, totalCollected: 0, totalExpenses: 0, totalRemaining: 0, netProfit: 0 }
        );
        res.json({ success: true, data: records, summary });
    } catch (err) {
        next(err);
    }
};

exports.create = async (req, res, next) => {
    try {
        const b = req.body || {};
        const projectName = cleanString(b.project_name, 200);
        if (!projectName) {
            return next(new AppError('Project or website name is required.', 400));
        }

        const projectId = b.project_id ? parseInt(b.project_id, 10) : null;
        const currency = ['USD', 'SAR', 'TRY', 'EUR'].includes(b.currency) ? b.currency : 'USD';
        const agreedPrice = toMoney(b.agreed_price);
        const collectedAmount = toMoney(b.collected_amount);
        const expensesAmount = toMoney(b.expenses_amount);

        const result = await db.withTransaction(async conn => {
          const [ins] = await conn.execute(
            `INSERT INTO project_finances
             (project_id, project_name, client_name, currency, agreed_price, collected_amount, expenses_amount, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                Number.isInteger(projectId) && projectId > 0 ? projectId : null,
                projectName,
                cleanString(b.client_name, 150) || null,
                currency,
                agreedPrice,
                collectedAmount,
                expensesAmount,
                cleanString(b.notes, 2000) || null,
            ]
          );
          // Opening amounts become dated transactions so monthly reports include them
          const today = new Date().toISOString().slice(0, 10);
          if (collectedAmount > 0) {
              await conn.execute(`INSERT INTO finance_transactions (finance_id, type, amount, note, occurred_on, created_by)
                                  VALUES (?, 'payment', ?, 'opening', ?, ?)`, [ins.insertId, collectedAmount, today, req.user.id]);
          }
          if (expensesAmount > 0) {
              await conn.execute(`INSERT INTO finance_transactions (finance_id, type, amount, note, occurred_on, created_by)
                                  VALUES (?, 'expense', ?, 'opening', ?, ?)`, [ins.insertId, expensesAmount, today, req.user.id]);
          }
          return ins;
        });

        await logAudit({
            userId: req.user.id,
            action: 'ACCOUNTING_CREATE',
            entityType: 'project_finance',
            entityId: result.insertId,
            details: { projectName, agreedPrice, collectedAmount, expensesAmount },
            ipAddress: getClientIp(req),
        });

        const [created] = await db.query('SELECT * FROM project_finances WHERE id = ?', [result.insertId]);
        res.status(201).json({ success: true, data: formatRecord(created) });
    } catch (err) {
        next(err);
    }
};

exports.update = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return next(new AppError('Invalid record ID.', 400));
        }

        const existing = await db.query('SELECT * FROM project_finances WHERE id = ? LIMIT 1', [id]);
        if (!existing[0]) {
            return next(new AppError('Record not found.', 404));
        }

        const b = req.body || {};
        const currency = ['USD', 'SAR', 'TRY', 'EUR'].includes(b.currency) ? b.currency : existing[0].currency;

        let projectId = existing[0].project_id;
        if (b.project_id !== undefined) {
            const parsed = parseInt(b.project_id, 10);
            projectId = Number.isInteger(parsed) && parsed > 0 ? parsed : null;
        }

        // add_collected / add_expenses: incremental quick entries applied to the stored value,
        // so a stale browser tab cannot overwrite payments recorded elsewhere.
        const collected = b.add_collected !== undefined
            ? Math.round((Number(existing[0].collected_amount) + toMoney(b.add_collected)) * 100) / 100
            : (b.collected_amount !== undefined ? toMoney(b.collected_amount) : existing[0].collected_amount);
        const expenses = b.add_expenses !== undefined
            ? Math.round((Number(existing[0].expenses_amount) + toMoney(b.add_expenses)) * 100) / 100
            : (b.expenses_amount !== undefined ? toMoney(b.expenses_amount) : existing[0].expenses_amount);

        await db.query(
            `UPDATE project_finances SET
              project_id = ?, project_name = ?, client_name = ?, currency = ?,
              agreed_price = ?, collected_amount = ?, expenses_amount = ?, notes = ?
             WHERE id = ?`,
            [
                projectId,
                cleanString(b.project_name ?? existing[0].project_name, 200),
                cleanString(b.client_name ?? existing[0].client_name, 150) || null,
                currency,
                b.agreed_price !== undefined ? toMoney(b.agreed_price) : existing[0].agreed_price,
                collected,
                expenses,
                b.notes !== undefined ? (cleanString(b.notes, 2000) || null) : existing[0].notes,
                id,
            ]
        );

        await logAudit({
            userId: req.user.id,
            action: 'ACCOUNTING_UPDATE',
            entityType: 'project_finance',
            entityId: id,
            ipAddress: getClientIp(req),
        });

        const [updated] = await db.query('SELECT * FROM project_finances WHERE id = ?', [id]);
        res.json({ success: true, data: formatRecord(updated) });
    } catch (err) {
        next(err);
    }
};

exports.remove = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return next(new AppError('Invalid record ID.', 400));
        }
        const result = await db.query('DELETE FROM project_finances WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return next(new AppError('Record not found.', 404));
        }
        await logAudit({
            userId: req.user.id,
            action: 'ACCOUNTING_DELETE',
            entityType: 'project_finance',
            entityId: id,
            ipAddress: getClientIp(req),
        });
        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

/** Dated payment / expense entry: inserts the transaction and increments the record atomically */
exports.addTransaction = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return next(new AppError('Invalid record ID.', 400));
        const b = req.body || {};
        const type = ['payment', 'expense'].includes(b.type) ? b.type : null;
        const amount = toMoney(b.amount);
        if (!type || amount <= 0) return next(new AppError('type (payment|expense) and a positive amount are required.', 400));
        const occurredOn = b.occurred_on ? parseOptionalDate(b.occurred_on) : new Date().toISOString().slice(0, 10);
        if (!occurredOn) return next(new AppError('Invalid occurred_on (expected YYYY-MM-DD).', 400));

        const exists = await db.query('SELECT id FROM project_finances WHERE id = ? LIMIT 1', [id]);
        if (!exists[0]) return next(new AppError('Record not found.', 404));

        const column = type === 'payment' ? 'collected_amount' : 'expenses_amount';
        await db.withTransaction(async conn => {
            await conn.execute(
                'INSERT INTO finance_transactions (finance_id, type, amount, note, occurred_on, created_by) VALUES (?, ?, ?, ?, ?, ?)',
                [id, type, amount, cleanString(b.note, 255) || null, occurredOn, req.user.id]
            );
            await conn.execute(`UPDATE project_finances SET ${column} = ${column} + ? WHERE id = ?`, [amount, id]);
        });
        await logAudit({
            userId: req.user.id, action: 'ACCOUNTING_TX_ADD', entityType: 'project_finance', entityId: id,
            details: { type, amount, occurredOn }, ipAddress: getClientIp(req),
        });
        const [updated] = await db.query('SELECT * FROM project_finances WHERE id = ?', [id]);
        res.status(201).json({ success: true, data: formatRecord(updated) });
    } catch (err) {
        next(err);
    }
};

exports.listTransactions = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return next(new AppError('Invalid record ID.', 400));
        const rows = await db.query(
            `SELECT t.*, u.name AS user_name FROM finance_transactions t LEFT JOIN users u ON u.id = t.created_by
             WHERE t.finance_id = ? ORDER BY t.occurred_on DESC, t.id DESC`,
            [id]
        );
        res.json({ success: true, data: rows.map(r => ({ ...r, amount: Number(r.amount) })) });
    } catch (err) {
        next(err);
    }
};

/** Reverses a transaction (admin): deletes it and subtracts it from the record, never below 0 */
exports.deleteTransaction = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        const txId = parseInt(req.params.txId, 10);
        if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(txId) || txId <= 0) {
            return next(new AppError('Invalid ID.', 400));
        }
        const rows = await db.query('SELECT * FROM finance_transactions WHERE id = ? AND finance_id = ? LIMIT 1', [txId, id]);
        const tx = rows[0];
        if (!tx) return next(new AppError('Transaction not found.', 404));
        const column = tx.type === 'payment' ? 'collected_amount' : 'expenses_amount';
        await db.withTransaction(async conn => {
            await conn.execute(`UPDATE project_finances SET ${column} = GREATEST(0, ${column} - ?) WHERE id = ?`, [tx.amount, id]);
            await conn.execute('DELETE FROM finance_transactions WHERE id = ?', [txId]);
        });
        await logAudit({
            userId: req.user.id, action: 'ACCOUNTING_TX_DELETE', entityType: 'project_finance', entityId: id,
            details: { txId, type: tx.type, amount: Number(tx.amount) }, ipAddress: getClientIp(req),
        });
        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};

/** Monthly report for one year, per currency, built from dated transactions */
exports.report = async (req, res, next) => {
    try {
        const year = parseInt(req.query.year, 10) || new Date().getUTCFullYear();
        if (year < 2000 || year > 2100) return next(new AppError('Invalid year.', 400));
        const rows = await db.query(
            `SELECT MONTH(t.occurred_on) AS month, f.currency, t.type, SUM(t.amount) AS total
             FROM finance_transactions t JOIN project_finances f ON f.id = t.finance_id
             WHERE t.occurred_on BETWEEN ? AND ?
             GROUP BY MONTH(t.occurred_on), f.currency, t.type
             ORDER BY month`,
            [`${year}-01-01`, `${year}-12-31`]
        );
        const currencies = {};
        for (const r of rows) {
            if (!currencies[r.currency]) {
                currencies[r.currency] = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, income: 0, expenses: 0, net: 0 }));
            }
            const m = currencies[r.currency][Number(r.month) - 1];
            if (r.type === 'payment') m.income = Math.round((m.income + Number(r.total)) * 100) / 100;
            else m.expenses = Math.round((m.expenses + Number(r.total)) * 100) / 100;
            m.net = Math.round((m.income - m.expenses) * 100) / 100;
        }
        // Records created before dated transactions existed (their totals have no month)
        const [untracked] = await db.query(
            `SELECT COUNT(*) AS cnt FROM project_finances f
             WHERE (f.collected_amount > 0 OR f.expenses_amount > 0)
               AND NOT EXISTS (SELECT 1 FROM finance_transactions t WHERE t.finance_id = f.id)`
        );
        res.json({ success: true, data: { year, currencies, untracked_records: Number(untracked.cnt) } });
    } catch (err) {
        next(err);
    }
};

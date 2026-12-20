class AppError extends Error {
    constructor(message, statusCode = 500) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;
    }
}

function notFoundHandler(req, res, next) {
    next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

function resolveStatus(err) {
    if (err.statusCode) return err.statusCode;
    if (err.name === 'MulterError') return err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    if (err.type === 'entity.parse.failed') return 400;
    if (err.type === 'entity.too.large') return 413;
    if (err.message === 'CORS origin not allowed') return 403;
    return 500;
}

function errorHandler(err, req, res, _next) {
    const statusCode = resolveStatus(err);
    const isServerError = statusCode >= 500;
    // Only local development and the test suite see raw 5xx messages (SQL errors etc.);
    // staging and production get a generic message.
    const exposeDetails = ['development', 'test'].includes(process.env.NODE_ENV || 'development');

    if (isServerError) {
        console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
    }

    res.status(statusCode).json({
        success: false,
        error: isServerError && !exposeDetails
            ? 'Internal server error'
            : (err.message || 'Unexpected error'),
    });
}

module.exports = { AppError, notFoundHandler, errorHandler };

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

function errorHandler(err, req, res, _next) {
    const statusCode = err.statusCode || 500;
    const isServerError = statusCode >= 500;

    if (isServerError) {
        console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
    }

    res.status(statusCode).json({
        success: false,
        error: isServerError && process.env.NODE_ENV === 'production'
            ? 'Internal server error'
            : (err.message || 'Unexpected error'),
    });
}

module.exports = { AppError, notFoundHandler, errorHandler };

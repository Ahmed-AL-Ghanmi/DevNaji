const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const projectsRoutes = require('./routes/projectsRoutes');
const reviewsRoutes = require('./routes/reviewsRoutes');
const inquiriesRoutes = require('./routes/inquiriesRoutes');
const adminRoutes = require('./routes/adminRoutes');
const settingsRoutes = require('./routes/settingsRoutes');

const app = express();

app.set('trust proxy', 1);

app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'", 'https:'],
            scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com', 'https://cdn.jsdelivr.net'],
            scriptSrcAttr: ["'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com'],
            imgSrc: ["'self'", 'data:', 'https:'],
            connectSrc: ["'self'", 'https://api.web3forms.com', 'https://wa.me'],
        },
    },
}));

app.use('/api', cors({
    origin: (origin, callback) => {
        const isLocalDev = !env.isProd && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin || '');
        if (!origin || env.corsOrigins.includes(origin) || isLocalDev) {
            return callback(null, true);
        }
        return callback(new Error('CORS origin not allowed'));
    },
    credentials: true,
}));

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api', apiLimiter);

// Prevent search engines from indexing non-production (staging/dev) environments
app.use((_req, res, next) => {
    if (!env.isProd) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
});

// Request logger
app.use((req, _res, next) => {
    if (env.nodeEnv !== 'test') {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
    }
    next();
});

// Health Check
app.get('/api/v1/health', (_req, res) => {
    res.json({ success: true, status: 'ok', version: '1.0.0' });
});

// API v1 Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/projects', projectsRoutes);
app.use('/api/v1/reviews', reviewsRoutes);
app.use('/api/v1/inquiries', inquiriesRoutes);
app.use('/api/v1/settings', settingsRoutes);
app.use('/api/v1/admin', adminRoutes);

// Block sensitive paths before static serving
app.use((req, res, next) => {
    if (/^\/(\.git|backend|\.env|node_modules)/i.test(req.path)) {
        return res.status(404).json({ success: false, error: 'Not found' });
    }
    return next();
});

// Serve frontend static assets on same origin
const publicRoot = path.resolve(__dirname, '../..');
app.use(express.static(publicRoot, {
    dotfiles: 'deny',
    index: ['index.html'],
}));

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

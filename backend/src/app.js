const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { createLocalizedPage } = require('./utils/localizePage');
const { isPublicPath } = require('./utils/publicFiles');

const authRoutes = require('./routes/authRoutes');
const projectsRoutes = require('./routes/projectsRoutes');
const reviewsRoutes = require('./routes/reviewsRoutes');
const inquiriesRoutes = require('./routes/inquiriesRoutes');
const adminRoutes = require('./routes/adminRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const assistantRoutes = require('./routes/assistantRoutes');

const { compressedStatic, sendPage } = require('./utils/compressedStatic');

const app = express();

app.set('trust proxy', 1);

app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"], // only our own files: no inline scripts, no other hosts
            scriptSrcAttr: ["'none'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com'],
            fontSrc: ["'self'", 'https://cdnjs.cloudflare.com'],
            imgSrc: ["'self'", 'data:', 'https:'],
            connectSrc: ["'self'", 'https://api.web3forms.com'],
        },
    },
}));

// Browser features this site never uses stay off, also for anything that might be injected
app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()');
    next();
});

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

app.use('/api', apiLimiter); // before the body is read, so blocked clients cost nothing
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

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
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl.split('?')[0]}`); // search terms stay out of the logs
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
app.use('/api/v1/assistant', assistantRoutes);
app.use('/api/v1/admin', adminRoutes);

// Only listed files and folders are public (the project root is also the web root)
app.use((req, res, next) => {
    if (!req.path.startsWith('/api/') && !isPublicPath(req.path)) {
        return res.status(404).json({ success: false, error: 'Not found' });
    }
    return next();
});

const publicRoot = path.resolve(__dirname, '../..');
const renderHomepage = createLocalizedPage(path.join(publicRoot, 'index.html'));

// Serve .well-known (e.g. MCP Server Card SEP-1649) explicitly before dotfiles:'deny'
app.use('/.well-known', express.static(path.join(publicRoot, '.well-known')));

// Serve Markdown directly at /index.md
app.get('/index.md', (_req, res) => {
    res.type('text/markdown; charset=utf-8').sendFile(path.join(publicRoot, 'index.md'));
});

// Homepage RFC 8288 Link headers + Accept: text/markdown content negotiation
app.get(['/', '/index.html'], async (req, res, next) => {
    res.setHeader(
        'Link',
        '</llms.txt>; rel="alternate"; type="text/plain"; title="LLMs.txt", </index.md>; rel="alternate"; type="text/markdown"'
    );
    const accept = String(req.headers.accept || '');
    if (accept.includes('text/markdown')) {
        return res.type('text/markdown; charset=utf-8').sendFile(path.join(publicRoot, 'index.md'));
    }
    // Language, direction, text and (for ?lang=) metadata are set in the HTML itself
    const lang = typeof req.query.lang === 'string' ? req.query.lang.toLowerCase() : '';
    try {
        const html = renderHomepage(lang, req.headers['accept-language']);
        res.vary('Accept-Language');
        res.vary('Accept');
        return await sendPage(req, res, html);
    } catch (err) {
        // The static page still works on its own (the browser fills in the language)
        console.error('[HOMEPAGE_RENDER]', err.message);
        return next();
    }
});

// Serve images with 7-day cache, and CSS/JS with strict ETag revalidation so deploys apply immediately
const revalidateStatic = {
    dotfiles: 'deny',
    maxAge: 0,
    etag: true,
    setHeaders: (res) => { res.setHeader('Cache-Control', 'no-cache, must-revalidate'); },
};
app.use('/images', express.static(path.join(publicRoot, 'images'), { dotfiles: 'deny', maxAge: '7d', etag: true }));
app.use('/cv', (req, res, next) => {
    res.locals.cvInline = req.query && req.query.view === '1';
    next();
}, express.static(path.join(publicRoot, 'cv'), {
    dotfiles: 'deny',
    maxAge: '1d',
    etag: true,
    setHeaders: (res, filePath) => {
        if (filePath.toLowerCase().endsWith('.pdf')) {
            const disp = res.locals.cvInline ? 'inline' : 'attachment';
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `${disp}; filename="${path.basename(filePath)}"`);
        }
    },
}));
app.use(compressedStatic(publicRoot)); // CSS, JS and HTML; the handlers below take whatever is left
app.use('/css', express.static(path.join(publicRoot, 'css'), revalidateStatic));
app.use('/js', express.static(path.join(publicRoot, 'js'), revalidateStatic));

// Serve frontend static assets on same origin
app.use(express.static(publicRoot, {
    dotfiles: 'deny',
    index: ['index.html'],
}));

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

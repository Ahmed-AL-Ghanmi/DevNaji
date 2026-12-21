// Sends the site's own text files (HTML, CSS, JS) compressed. Each file is compressed once and kept in memory until it
// changes on disk. API answers are deliberately left alone: they can mix secrets with visitor input.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { promisify } = require('util');

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8' };
const MAX_PAGES = 24;

const encodingFor = (req) => req.acceptsEncodings(['br', 'gzip', 'identity']) || 'identity';

async function encode(raw, encoding, quality) {
    if (encoding === 'br') {
        return brotli(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: quality, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
    }
    return encoding === 'gzip' ? gzip(raw, { level: 7 }) : raw;
}

function send(req, res, { type, body, encoding, etag }) {
    res.vary('Accept-Encoding');
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'no-cache, must-revalidate'); // a new version shows at once; unchanged files answer 304
    res.setHeader('ETag', `"${etag}-${encoding}"`);
    if (req.fresh) return res.status(304).end();
    if (encoding !== 'identity') res.setHeader('Content-Encoding', encoding);
    res.setHeader('Content-Length', body.length);
    return req.method === 'HEAD' ? res.end() : res.end(body);
}

const hash = (raw) => crypto.createHash('sha256').update(raw).digest('base64url').slice(0, 22);

// Express middleware for files below root; everything it does not know goes on to the next handler
function compressedStatic(root) {
    const cache = new Map();
    const base = path.resolve(root) + path.sep;
    return async (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        let name;
        try { name = decodeURIComponent(req.path); } catch { return next(); }
        const type = TYPES[path.extname(name)];
        const file = path.resolve(base, `.${path.sep}${name}`);
        if (!type || name.includes('\0') || !file.startsWith(base) || /(^|[\\/])\./.test(file.slice(base.length))) return next();
        try {
            const stat = await fs.promises.stat(file);
            if (!stat.isFile()) return next();
            const stamp = `${stat.mtimeMs}:${stat.size}`;
            let entry = cache.get(file);
            if (!entry || entry.stamp !== stamp) {
                const raw = await fs.promises.readFile(file);
                entry = { stamp, raw, etag: hash(raw), bodies: {} };
                cache.set(file, entry);
            }
            const encoding = encodingFor(req);
            entry.bodies[encoding] = entry.bodies[encoding] || encode(entry.raw, encoding, 10);
            return send(req, res, { type, body: await entry.bodies[encoding], encoding, etag: entry.etag });
        } catch (err) {
            if (err.code !== 'ENOENT') console.error('[STATIC]', err.message);
            return next();
        }
    };
}

// For HTML that is built per language
const pages = new Map();
async function sendPage(req, res, html) {
    const raw = Buffer.from(html);
    const etag = hash(raw);
    const encoding = encodingFor(req);
    const key = `${etag}-${encoding}`;
    if (!pages.has(key)) {
        if (pages.size >= MAX_PAGES) pages.delete(pages.keys().next().value);
        pages.set(key, encode(raw, encoding, 6));
    }
    return send(req, res, { type: TYPES['.html'], body: await pages.get(key), encoding, etag });
}

module.exports = { compressedStatic, sendPage };

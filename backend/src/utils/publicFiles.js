const path = require('path');

/**
 * The project root doubles as the web root, so the backend, docs and manifests sit next to the pages.
 * Only what is listed here may be served; anything new is private until it is added.
 *
 * The check runs on the decoded, normalised path. Checking the raw URL is not enough: the static
 * file server decodes it afterwards, so "/%62ackend/…", "//backend/…" or "/./backend/…" would pass.
 */
const PUBLIC_DIRS = new Set(['images', 'css', 'js', 'cv', '.well-known']);
// Pages and well-known root files (robots.txt, sitemap.xml, favicon.ico, search engine verification pages…)
const PUBLIC_ROOT_FILE = /^[a-z0-9_-]+\.(html|txt|xml|ico|webmanifest)$/i;
const PUBLIC_ROOT_NAMES = new Set(['index.md', 'projects.js']);

function isPublicPath(rawPath) {
    let decoded;
    try {
        decoded = decodeURIComponent(String(rawPath));
    } catch {
        return false;
    }
    if (decoded.includes('\0')) return false;
    const parts = path.posix.normalize(`/${decoded.replace(/\\/g, '/')}`).split('/').filter(Boolean);
    if (parts.length === 0) return true; // homepage
    if (parts.length === 1) return PUBLIC_ROOT_FILE.test(parts[0]) || PUBLIC_ROOT_NAMES.has(parts[0].toLowerCase());
    // dotfiles are never public, except the .well-known folder itself
    return PUBLIC_DIRS.has(parts[0].toLowerCase()) && !parts.slice(1).some(p => p.startsWith('.'));
}

module.exports = { isPublicPath };

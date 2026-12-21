function isValidEmail(email) {
    if (typeof email !== 'string') return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 190;
}

function isValidUrlOrRelative(url) {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (trimmed === '#' || trimmed.startsWith('images/') || trimmed.startsWith('/')) {
        return true;
    }
    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

function cleanString(val, maxLen = 500) {
    // Objects and arrays are malformed input, not text (they would be stored as "[object Object]")
    if (val === null || val === undefined || typeof val === 'object') return '';
    return String(val).trim().slice(0, maxLen);
}

function parseTechnologies(tech) {
    if (Array.isArray(tech)) {
        return tech.map(t => cleanString(t, 60)).filter(Boolean);
    }
    if (typeof tech === 'string') {
        return tech.split(',').map(t => cleanString(t, 60)).filter(Boolean);
    }
    return [];
}

/**
 * Normalises an optional date input to 'YYYY-MM-DD'.
 * Returns null for empty input, undefined for an invalid date (caller should reject).
 */
function parseOptionalDate(val) {
    if (val === null || val === undefined || val === '') return null;
    const s = String(val).trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
    const d = new Date(`${s}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return undefined;
    return s;
}

module.exports = {
    parseOptionalDate,
    isValidEmail,
    isValidUrlOrRelative,
    cleanString,
    parseTechnologies,
};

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
    if (val === null || val === undefined) return '';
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

module.exports = {
    isValidEmail,
    isValidUrlOrRelative,
    cleanString,
    parseTechnologies,
};

// Words and rows that turn up in nearly every list of leaked passwords
const COMMON = ['password', 'passw0rd', 'qwerty', 'azerty', 'asdfgh', 'zxcvbn', 'letmein', 'welcome', 'admin', 'iloveyou', 'abc123', 'monkey', 'dragon', 'devnaji', '123456', '654321', '111111', '000000'];

/** Why a new password is too easy to guess, or '' when it is fine. The length is checked by the caller. */
function weakPasswordReason(password, { current = '', email = '', name = '' } = {}) {
    if (password === current) return 'The new password must be different from the current one.';
    if (new Set(password).size < 6) return 'The new password repeats too few characters.';
    const low = password.toLowerCase();
    const own = [email.split('@')[0], ...String(name).split(/\s+/)].map(s => s.toLowerCase()).filter(s => s.length >= 4);
    // What is left after the guessable parts must still be long enough on its own
    const rest = [...COMMON, ...own].reduce((s, w) => s.split(w).join(''), low);
    return rest.length < 8 ? 'The new password is too easy to guess. Avoid common words, number rows and your own name.' : '';
}

module.exports = { weakPasswordReason };

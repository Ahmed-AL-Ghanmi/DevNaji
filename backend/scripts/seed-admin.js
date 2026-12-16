const readline = require('readline');
const bcrypt = require('bcryptjs');
const db = require('../src/database/pool');
const { isValidEmail } = require('../src/utils/validators');

function parseArgs(argv) {
    const args = {};
    for (let i = 0; i < argv.length; i++) {
        if (argv[i].startsWith('--') && argv[i + 1]) {
            args[argv[i].slice(2)] = argv[i + 1];
            i++;
        }
    }
    return args;
}

function promptQuestion(rl, question) {
    return new Promise(resolve => rl.question(question, answer => resolve(answer.trim())));
}

async function seedAdmin() {
    const args = parseArgs(process.argv.slice(2));
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

    try {
        const name = args.name || await promptQuestion(rl, 'Admin Name: ');
        const email = (args.email || await promptQuestion(rl, 'Admin Email: ')).toLowerCase();
        const password = args.password || await promptQuestion(rl, 'Temporary Initial Password (min 10 chars): ');

        if (!name || !isValidEmail(email) || !password || password.length < 10) {
            throw new Error('Invalid input: name, valid email, and password (min 10 characters) are required.');
        }

        const existing = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
        if (existing.length > 0) {
            console.log(`[SKIP] User with email ${email} already exists (id=${existing[0].id}).`);
            return;
        }

        const passwordHash = await bcrypt.hash(password, 12);
        const result = await db.query(
            `INSERT INTO users (name, email, password_hash, role, status, must_reset_password)
             VALUES (?, ?, ?, 'admin', 'active', 1)`,
            [name, email, passwordHash]
        );

        console.log(`[OK] Admin account created (id=${result.insertId}, email=${email}).`);
        console.log('[IMPORTANT] must_reset_password=1 is set; password reset is required on first login.');
    } finally {
        rl.close();
        await db.closePool();
    }
}

if (require.main === module) {
    seedAdmin()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('Seed admin failed:', err.message);
            process.exit(1);
        });
}

module.exports = { seedAdmin };

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const db = require('../src/database/pool');
const env = require('../src/config/env');

function unwrapFirestoreValue(val) {
    if (!val || typeof val !== 'object') return null;
    if ('stringValue' in val) return val.stringValue;
    if ('integerValue' in val) return parseInt(val.integerValue, 10);
    if ('doubleValue' in val) return Number(val.doubleValue);
    if ('booleanValue' in val) return Boolean(val.booleanValue);
    if ('timestampValue' in val) return val.timestampValue;
    if ('arrayValue' in val) {
        return (val.arrayValue.values || []).map(unwrapFirestoreValue);
    }
    if ('mapValue' in val) {
        const obj = {};
        for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
            obj[k] = unwrapFirestoreValue(v);
        }
        return obj;
    }
    return null;
}

function mapFirestoreDoc(doc) {
    const id = doc.name ? doc.name.split('/').pop() : null;
    const obj = { firebase_id: id };
    for (const [k, v] of Object.entries(doc.fields || {})) {
        obj[k] = unwrapFirestoreValue(v);
    }
    return obj;
}

function toMysqlDateTime(isoStr) {
    if (!isoStr) return new Date();
    const d = new Date(isoStr);
    return Number.isNaN(d.getTime()) ? new Date() : d;
}

function loadLocalProjectsJs() {
    const filePath = path.resolve(__dirname, '../../projects.js');
    if (!fs.existsSync(filePath)) return [];
    const code = fs.readFileSync(filePath, 'utf8');
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    return Array.isArray(sandbox.window.portfolioProjects) ? sandbox.window.portfolioProjects : [];
}

async function fetchFirestoreCollection(collectionName, projectId = 'devnaji-6cbc3') {
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}`;
    const res = await fetch(url);
    if (!res.ok) {
        throw new Error(`Failed to fetch Firestore ${collectionName}: HTTP ${res.status}`);
    }
    const json = await res.json();
    return (json.documents || []).map(mapFirestoreDoc);
}

async function migrate({ snapshotPath = null, dryRun = false } = {}) {
    let firestoreProjects = [];
    let firestoreReviews = [];

    if (snapshotPath) {
        const snap = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
        firestoreProjects = (snap.projects || []).map(mapFirestoreDoc);
        firestoreReviews = (snap.reviews || []).map(mapFirestoreDoc);
    } else {
        firestoreProjects = await fetchFirestoreCollection('projects');
        firestoreReviews = await fetchFirestoreCollection('reviews');
    }

    const localProjects = loadLocalProjectsJs();
    const allProjects = [...firestoreProjects];

    // Merge local projects not present in Firestore (e.g., 8th project istanbul-yodt.com)
    for (const lp of localProjects) {
        const exists = allProjects.some(fp =>
            (fp.link && lp.link && lp.link !== '#' && fp.link === lp.link) ||
            (fp.title && lp.title && fp.title.trim() === lp.title.trim())
        );
        if (!exists) {
            allProjects.push({
                firebase_id: `local_${lp.id}`,
                title: lp.title,
                title_en: lp.title_en || null,
                title_tr: lp.title_tr || null,
                description: lp.description || '',
                description_en: lp.description_en || null,
                description_tr: lp.description_tr || null,
                image: lp.image || 'images/logo.png',
                link: lp.link || '#',
                category: lp.category || 'web',
                type: lp.type || null,
                year: lp.year || null,
                technologies: Array.isArray(lp.technologies) ? lp.technologies : [],
                createdAt: new Date().toISOString(),
            });
        }
    }

    const report = {
        startedAt: new Date().toISOString(),
        dryRun,
        sourceCounts: {
            firestoreProjects: firestoreProjects.length,
            localProjectsMerged: allProjects.length - firestoreProjects.length,
            totalProjectsToProcess: allProjects.length,
            firestoreReviews: firestoreReviews.length,
        },
        mysqlBefore: { projects: 0, reviews: 0 },
        imported: { projects: 0, reviews: 0 },
        skipped: { projects: 0, reviews: 0 },
        conflicts: [],
        errors: [],
        mysqlAfter: { projects: 0, reviews: 0 },
    };

    if (!dryRun) {
        const [pBefore] = await db.query('SELECT COUNT(*) AS cnt FROM projects');
        const [rBefore] = await db.query('SELECT COUNT(*) AS cnt FROM reviews');
        report.mysqlBefore = { projects: pBefore.cnt, reviews: rBefore.cnt };
    }

    // 1. Migrate Projects Idempotently
    for (const p of allProjects) {
        try {
            if (!p.title || !p.description) {
                report.errors.push({ entity: 'project', firebase_id: p.firebase_id, error: 'Missing title or description' });
                continue;
            }
            if (dryRun) {
                report.imported.projects++;
                continue;
            }

            const existing = await db.query(
                `SELECT id, firebase_id, title, project_url FROM projects
                 WHERE firebase_id = ? OR (project_url != '#' AND project_url = ?) OR title = ? LIMIT 1`,
                [p.firebase_id, p.link || '#', p.title]
            );
            if (existing.length > 0) {
                const match = existing[0];
                if (match.firebase_id && p.firebase_id && match.firebase_id !== p.firebase_id) {
                    report.conflicts.push({
                        entity: 'project',
                        incoming_firebase_id: p.firebase_id,
                        existing_id: match.id,
                        existing_firebase_id: match.firebase_id,
                        title: p.title,
                    });
                }
                report.skipped.projects++;
                continue;
            }

            await db.query(
                `INSERT INTO projects
                 (firebase_id, title, title_en, title_tr, description_ar, description_en, description_tr,
                  image, project_url, category, type, year, technologies, status, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`,
                [
                    p.firebase_id,
                    String(p.title).slice(0, 200),
                    p.title_en ? String(p.title_en).slice(0, 200) : null,
                    p.title_tr ? String(p.title_tr).slice(0, 200) : null,
                    String(p.description),
                    p.description_en || null,
                    p.description_tr || null,
                    p.image || 'images/logo.png',
                    p.link || '#',
                    p.category || 'web',
                    p.type || null,
                    p.year ? String(p.year).slice(0, 20) : null,
                    JSON.stringify(Array.isArray(p.technologies) ? p.technologies : []),
                    toMysqlDateTime(p.createdAt),
                ]
            );
            report.imported.projects++;
        } catch (err) {
            report.errors.push({ entity: 'project', firebase_id: p.firebase_id, error: err.message });
        }
    }

    // 2. Migrate Reviews Idempotently
    for (const r of firestoreReviews) {
        try {
            const rating = parseInt(r.rating, 10);
            if (!r.name || !r.comment || !Number.isInteger(rating) || rating < 1 || rating > 5) {
                report.errors.push({ entity: 'review', firebase_id: r.firebase_id, error: 'Invalid review data' });
                continue;
            }
            if (dryRun) {
                report.imported.reviews++;
                continue;
            }

            const existing = await db.query(
                'SELECT id FROM reviews WHERE firebase_id = ? LIMIT 1',
                [r.firebase_id]
            );
            if (existing.length > 0) {
                report.skipped.reviews++;
                continue;
            }

            const status = ['pending', 'approved', 'hidden'].includes(r.status) ? r.status : 'pending';
            await db.query(
                `INSERT INTO reviews
                 (firebase_id, name, name_ar, name_en, name_tr, rating, comment, comment_ar, comment_en, comment_tr, status, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    r.firebase_id,
                    String(r.name).slice(0, 120),
                    r.name_ar || null,
                    r.name_en || null,
                    r.name_tr || null,
                    rating,
                    String(r.comment),
                    r.comment_ar || null,
                    r.comment_en || null,
                    r.comment_tr || null,
                    status,
                    toMysqlDateTime(r.date),
                ]
            );
            report.imported.reviews++;
        } catch (err) {
            report.errors.push({ entity: 'review', firebase_id: r.firebase_id, error: err.message });
        }
    }

    if (!dryRun) {
        const [pAfter] = await db.query('SELECT COUNT(*) AS cnt FROM projects');
        const [rAfter] = await db.query('SELECT COUNT(*) AS cnt FROM reviews');
        report.mysqlAfter = { projects: pAfter.cnt, reviews: rAfter.cnt };
    }

    report.finishedAt = new Date().toISOString();
    return report;
}

if (require.main === module) {
    const args = process.argv.slice(2);
    const dryRun = args.includes('--dry-run');
    const snapIdx = args.indexOf('--snapshot');
    const snapshotPath = snapIdx !== -1 ? args[snapIdx + 1] : null;

    migrate({ snapshotPath, dryRun })
        .then(async report => {
            const reportPath = path.resolve(__dirname, '../migration-report.json');
            fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
            console.log(JSON.stringify(report, null, 2));
            await db.closePool();
            process.exit(report.errors.length > 0 ? 1 : 0);
        })
        .catch(async err => {
            console.error('Migration failed:', err.message);
            await db.closePool();
            process.exit(1);
        });
}

module.exports = { migrate, unwrapFirestoreValue, mapFirestoreDoc, loadLocalProjectsJs };

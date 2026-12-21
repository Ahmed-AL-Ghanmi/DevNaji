// Server-side language for the public homepage.
// /?lang=ar|en|tr gets the right <html lang/dir>, title, description, canonical and social tags in the
// HTML itself, so crawlers and visitors without JavaScript see the page in the requested language.
// The page text is filled in from the same js/translations.js the browser uses, so there is one source
// of wording. Requests without ?lang= get the text in the browser's preferred language (Accept-Language)
// and keep the neutral canonical address.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SITE = 'https://devnaji.com';

const PAGE_META = {
    en: {
        dir: 'ltr',
        locale: 'en_US',
        title: 'Ahmed Al-Ghanmi (DevNaji) — Software Engineer, Web & Mobile Developer',
        description: 'Portfolio of Ahmed Al-Ghanmi (DevNaji), a software engineer in Istanbul who builds web applications, mobile apps and business systems. See live projects, skills and contact details.',
    },
    ar: {
        dir: 'rtl',
        locale: 'ar_AR',
        title: 'أحمد الغانمي (DevNaji) — مهندس برمجيات ومطوّر ويب وجوال',
        description: 'معرض أعمال أحمد الغانمي (DevNaji)، مهندس برمجيات في إسطنبول يبني تطبيقات الويب والجوال وأنظمة إدارة الأعمال. شاهد المشاريع المنشورة والمهارات وطرق التواصل.',
    },
    tr: {
        dir: 'ltr',
        locale: 'tr_TR',
        title: 'Ahmed Al-Ghanmi (DevNaji) — Yazılım Mühendisi, Web ve Mobil Geliştirici',
        description: 'İstanbul’da web uygulamaları, mobil uygulamalar ve iş sistemleri geliştiren yazılım mühendisi Ahmed Al-Ghanmi’nin (DevNaji) portföyü. Yayındaki projeler, beceriler ve iletişim.',
    },
};

const LANGS = Object.keys(PAGE_META);

const escapeAttr = (s) => String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const escapeText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function localizeHtml(html, lang) {
    const m = PAGE_META[lang];
    if (!m) return html;
    const url = `${SITE}/?lang=${lang}`;
    const title = escapeAttr(m.title);
    const desc = escapeAttr(m.description);
    return html
        .replace(/<html\b[^>]*>/i, `<html lang="${lang}" dir="${m.dir}">`)
        .replace(/<title>[^<]*<\/title>/i, `<title>${title}</title>`)
        .replace(/(<meta name="description" content=")[^"]*(")/i, `$1${desc}$2`)
        .replace(/(<link rel="canonical" href=")[^"]*(")/i, `$1${url}$2`)
        .replace(/(<meta property="og:url" content=")[^"]*(")/i, `$1${url}$2`)
        .replace(/(<meta property="og:title" content=")[^"]*(")/i, `$1${title}$2`)
        .replace(/(<meta property="og:description" content=")[^"]*(")/i, `$1${desc}$2`)
        .replace(/(<meta property="og:locale" content=")[^"]*(")/i, `$1${m.locale}$2`)
        .replace(/(<meta name="twitter:title" content=")[^"]*(")/i, `$1${title}$2`)
        .replace(/(<meta name="twitter:description" content=")[^"]*(")/i, `$1${desc}$2`);
}

// Fills data-i18n* elements the same way js/site.js does in the browser
function translateBody(html, lang, dictionary) {
    const words = dictionary && dictionary[lang];
    if (!words) return html;
    const has = (key) => typeof words[key] === 'string' && words[key] !== '';
    return html
        .replace(/<html\b[^>]*>/i, `<html lang="${lang}" dir="${PAGE_META[lang].dir}">`)
        .replace(/(<[^<>]*\bdata-i18n="(\w+)"[^<>]*>)[^<]*(?=<\/)/g, (all, tag, key) => (has(key) ? tag + escapeText(words[key]) : all))
        .replace(/<(\w+)\b([^<>]*\bdata-i18n-html="(\w+)"[^<>]*)>[\s\S]*?<\/\1>/g,
            (all, name, attrs, key) => (has(key) ? `<${name}${attrs}>${words[key]}</${name}>` : all))
        .replace(/<[^<>]*\bdata-i18n-(?:aria|placeholder)="[^<>]*>/g, (tag) => {
            const aria = /\bdata-i18n-aria="(\w+)"/.exec(tag);
            const hint = /\bdata-i18n-placeholder="(\w+)"/.exec(tag);
            let out = tag;
            if (aria && has(aria[1])) out = out.replace(/ aria-label="[^"]*"/, () => ` aria-label="${escapeAttr(words[aria[1]])}"`);
            if (hint && has(hint[1])) out = out.replace(/ placeholder="[^"]*"/, () => ` placeholder="${escapeAttr(words[hint[1]])}"`);
            return out;
        });
}

// js/translations.js is our own file; it only assigns window.translations
function loadDictionary(file) {
    const context = { window: {} };
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: file, timeout: 1000 });
    return context.window.translations;
}

function preferredLang(acceptLanguage) {
    const first = String(acceptLanguage || '').split(',')[0].trim().toLowerCase().slice(0, 2);
    return LANGS.includes(first) ? first : 'en';
}

// Re-reads the files only when they change on disk, so a deploy is picked up without a restart.
function createLocalizedPage(filePath, dictionaryPath = path.join(path.dirname(filePath), 'js', 'translations.js')) {
    let cache = { stamp: '', pages: {} };
    // lang: value of ?lang= (may be empty or unknown); acceptLanguage: request header, used only without a valid lang
    return function render(lang, acceptLanguage) {
        const explicit = LANGS.includes(lang);
        const use = explicit ? lang : preferredLang(acceptLanguage);
        const stamp = [filePath, dictionaryPath].map((f) => fs.statSync(f).mtimeMs).join('|');
        if (stamp !== cache.stamp) cache = { stamp, pages: {} };
        const key = `${use}:${explicit}`;
        if (!cache.pages[key]) {
            const body = translateBody(fs.readFileSync(filePath, 'utf8'), use, loadDictionary(dictionaryPath));
            cache.pages[key] = explicit ? localizeHtml(body, use) : body;
        }
        return cache.pages[key];
    };
}

module.exports = { PAGE_META, LANGS, localizeHtml, translateBody, preferredLang, createLocalizedPage };

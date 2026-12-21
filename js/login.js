import { observeAuth, loginAdmin, resetPassword } from './api-client.js?v=44.0';

const TEXT = {
    ar: { title: 'لوحة التحكم', sub: 'سجّل الدخول لإدارة موقعك', user: 'البريد الإلكتروني أو اسم المستخدم', pass: 'كلمة المرور', go: 'تسجيل الدخول', back: 'العودة إلى الموقع', first: 'هذا أول دخول لك. اختر كلمة مرور جديدة للمتابعة.', next: 'كلمة المرور الجديدة', rules: '10 أحرف على الأقل، بدون كلمات شائعة أو اسمك.', save: 'حفظ ومتابعة', wait: 'لحظة…', show: 'إظهار كلمة المرور', e_empty: 'اكتب البريد وكلمة المرور.', e_401: 'البريد أو كلمة المرور غير صحيحة.', e_403: 'هذا الحساب موقوف، أو انتهت صلاحية الصفحة. حدّث الصفحة وحاول مرة أخرى.', e_429: 'محاولات كثيرة. انتظر 15 دقيقة ثم حاول مرة أخرى.', e_weak: 'كلمة المرور الجديدة سهلة التخمين أو قصيرة. اختر أخرى.', e_net: 'تعذّر الاتصال بالخادم. حاول بعد قليل.' },
    en: { title: 'Dashboard', sub: 'Sign in to manage your website', user: 'Email or username', pass: 'Password', go: 'Sign in', back: 'Back to the website', first: 'This is your first sign-in. Choose a new password to continue.', next: 'New password', rules: 'At least 10 characters, without common words or your name.', save: 'Save and continue', wait: 'One moment…', show: 'Show password', e_empty: 'Enter your email and password.', e_401: 'The email or password is incorrect.', e_403: 'This account is disabled, or the page has expired. Refresh and try again.', e_429: 'Too many attempts. Wait 15 minutes and try again.', e_weak: 'The new password is too short or too easy to guess. Choose another one.', e_net: 'The server cannot be reached. Try again shortly.' },
    tr: { title: 'Yönetim paneli', sub: 'Sitenizi yönetmek için giriş yapın', user: 'E-posta veya kullanıcı adı', pass: 'Şifre', go: 'Giriş yap', back: 'Siteye dön', first: 'Bu ilk girişiniz. Devam etmek için yeni bir şifre seçin.', next: 'Yeni şifre', rules: 'En az 10 karakter; yaygın sözcükler veya adınız olmasın.', save: 'Kaydet ve devam et', wait: 'Bir saniye…', show: 'Şifreyi göster', e_empty: 'E-postanızı ve şifrenizi yazın.', e_401: 'E-posta veya şifre yanlış.', e_403: 'Bu hesap devre dışı ya da sayfanın süresi doldu. Yenileyip tekrar deneyin.', e_429: 'Çok fazla deneme. 15 dakika bekleyip tekrar deneyin.', e_weak: 'Yeni şifre çok kısa veya kolay tahmin edilir. Başka bir şifre seçin.', e_net: 'Sunucuya ulaşılamıyor. Birazdan tekrar deneyin.' },
};
const stored = key => { try { return localStorage.getItem(key); } catch { return null; } };
const lang = [stored('dn_admin_lang'), ...(navigator.languages || []).map(l => l.slice(0, 2))].find(l => TEXT[l]) || 'ar';
const t = key => TEXT[lang][key];

document.documentElement.lang = lang;
document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
document.querySelectorAll('[data-show]').forEach(b => {
    b.setAttribute('aria-label', t('show'));
    b.addEventListener('click', () => {
        const input = document.getElementById(b.dataset.show);
        const shown = input.type === 'text';
        input.type = shown ? 'password' : 'text';
        b.setAttribute('aria-pressed', String(!shown));
        b.firstElementChild.className = `fa-regular ${shown ? 'fa-eye' : 'fa-eye-slash'}`;
    });
});

const open = () => window.location.replace('admin.html');
let wantsNewPassword = false;
observeAuth(signedIn => { if (signedIn && !wantsNewPassword) open(); });

// One submit at a time; messages follow the status, never the server's internal text
function handle(form, box, work, texts) {
    form.addEventListener('submit', async e => {
        e.preventDefault();
        const btn = form.querySelector('[type=submit]');
        const label = btn.firstElementChild;
        const idle = label.textContent;
        const say = text => { box.textContent = text; box.hidden = !text; };
        say('');
        btn.disabled = true;
        label.textContent = t('wait');
        try {
            await work();
        } catch (err) {
            say(err.text || t(texts[err.status] || (err.status ? 'e_403' : 'e_net')));
        } finally {
            btn.disabled = false;
            label.textContent = idle;
        }
    });
}
const $ = id => document.getElementById(id);
const problem = key => Object.assign(new Error(key), { text: t(key) });

handle($('loginForm'), $('loginError'), async () => {
    const email = $('adminEmail').value.trim(), password = $('adminPassword').value;
    if (!email || !password) throw problem('e_empty');
    wantsNewPassword = true; // hold the automatic redirect until we know
    let user;
    try { user = await loginAdmin(email, password); } catch (err) { wantsNewPassword = false; throw err; }
    if (!user?.mustResetPassword) return open();
    $('loginForm').hidden = true;
    $('newPassForm').hidden = false;
    $('newPassword').focus();
}, { 400: 'e_empty', 401: 'e_401', 429: 'e_429' });

handle($('newPassForm'), $('newPassError'), async () => {
    const next = $('newPassword').value;
    if (next.length < 10) throw problem('e_weak');
    await resetPassword($('adminPassword').value, next);
    open();
}, { 400: 'e_weak', 401: 'e_401', 429: 'e_429' });

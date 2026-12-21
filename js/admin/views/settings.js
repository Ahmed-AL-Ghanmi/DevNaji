// Settings: website (admin), appearance & language (per user), notifications (per user), security.
import { api } from '../api.js';
import { t, LANGS, getLang } from '../i18n.js';
import { state, can, setPref } from '../state.js';
import { esc, $, $$, skeleton, errorBox, toast, field, withBusy, validateForm, formValues, relTime, fmtStamp } from '../ui.js';

const TABS = ['website', 'appearance', 'notifications', 'security'];
const NOTIF = ['inquiry', 'task_overdue', 'task_due', 'review', 'follow_up', 'event', 'quotation'];

export default {
    async render(root, { param, refreshLive, setTheme, changeLanguage }) {
        let tab = TABS.includes(param) ? param : 'website';
        root.innerHTML = `
            <div class="page-head"><div><h1>${esc(t('m_settings'))}</h1><p>${esc(t('s_sub'))}</p></div></div>
            <div class="toolbar"><div class="seg">${TABS.map(x => `<button data-t="${x}">${esc(t('s_' + x))}</button>`).join('')}</div></div>
            <div id="body"></div>`;
        const body = $('#body', root);

        const draw = async () => {
            $$('[data-t]', root).forEach(b => b.classList.toggle('active', b.dataset.t === tab));
            body.innerHTML = skeleton(4);
            try {
                if (tab === 'website') await website();
                else if (tab === 'appearance') appearance();
                else if (tab === 'notifications') notifications();
                else await security();
            } catch (err) { errorBox(body, err, draw); }
        };

        async function website() {
            const s = await api.settings();
            const ro = !can.admin();
            const dis = ro ? 'disabled' : '';
            body.innerHTML = `<form class="stack" id="siteForm" novalidate>
                ${ro ? `<div class="bulkbar"><i class="fa-solid fa-lock"></i> ${esc(t('s_admin_only'))}</div>` : ''}
                <section class="card"><div class="card-head"><h3><i class="fa-solid fa-globe"></i>${esc(t('s_general'))}</h3></div><div class="card-body form-grid">
                    ${field({ name: 'hero_available', label: t('s_hero'), type: 'select', value: s.hero_available || 'true', options: [['true', t('s_hero_true')], ['limited', t('s_hero_limited')], ['false', t('s_hero_false')]], attrs: dis })}
                    ${field({ name: 'contact_email', label: t('s_contact_email'), type: 'email', value: s.contact_email || '', attrs: `dir="ltr" ${dis}` })}
                    ${field({ name: 'notify_email', label: t('s_notify_email'), type: 'email', value: s.notify_email || '', attrs: `dir="ltr" ${dis}` })}
                    ${field({ name: 'whatsapp_number', label: t('s_whatsapp'), value: s.whatsapp_number || '', attrs: `dir="ltr" inputmode="numeric" pattern="[0-9]*" maxlength="20" ${dis}` })}
                </div></section>
                <section class="card"><div class="card-head"><h3><i class="fa-solid fa-pen-nib"></i>${esc(t('s_hero_text'))}</h3><a class="btn btn-sm btn-ghost" href="index.html" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i>${esc(t('s_open_site'))}</a></div><div class="card-body form-grid">
                    <p class="t-sub" style="grid-column:1/-1;margin:0">${esc(t('s_hero_text_hint'))}</p>
                    ${LANGS.map(l => field({ name: `hero_tag_${l.code}`, label: `${t('s_hero_tag')} (${l.label})`, value: s[`hero_tag_${l.code}`] || '', attrs: `dir="auto" maxlength="120" ${dis}` })).join('')}
                    ${LANGS.map(l => field({ name: `hero_lead_${l.code}`, label: `${t('s_hero_lead')} (${l.label})`, type: 'textarea', value: s[`hero_lead_${l.code}`] || '', attrs: `dir="auto" maxlength="400" ${dis}` })).join('')}
                </div></section>
                <section class="card"><div class="card-head"><h3><i class="fa-solid fa-share-nodes"></i>${esc(t('s_social'))}</h3></div><div class="card-body form-grid">
                    ${[['github_url', 'fa-github', 'GitHub'], ['linkedin_url', 'fa-linkedin', 'LinkedIn'], ['twitter_url', 'fa-x-twitter', 'X / Twitter'], ['instagram_url', 'fa-instagram', 'Instagram'], ['facebook_url', 'fa-facebook', 'Facebook']]
                        .map(([k, , l]) => field({ name: k, label: l, type: 'url', value: s[k] || '', attrs: `dir="ltr" placeholder="https://" ${dis}` })).join('')}
                </div></section>
                <section class="card"><div class="card-head"><h3><i class="fa-solid fa-chart-simple"></i>${esc(t('s_stats'))}</h3></div><div class="card-body form-grid">
                    ${field({ name: 'stat_experience', label: t('s_stat_experience'), type: 'number', value: s.stat_experience || '5', attrs: `min="0" max="80" ${dis}` })}
                </div></section>
                ${ro ? '' : `<div><button class="btn btn-primary" type="submit"><i class="fa-solid fa-floppy-disk"></i>${esc(t('save'))}</button></div>`}
            </form>`;
            $('#siteForm', body).addEventListener('submit', async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                if (!validateForm(f)) return;
                const v = formValues(f);
                v.stat_experience = v.stat_experience == null ? '' : String(v.stat_experience);
                await withBusy(f.querySelector('[type=submit]'), () => api.saveSettings(v), { success: t('saved') }).catch(() => {});
            });
        }

        function appearance() {
            const cur = state.prefs.theme || 'system';
            body.innerHTML = `<section class="card"><div class="card-body stack">
                <div><h4 style="margin:0 0 4px">${esc(t('theme'))}</h4><p class="t-sub" style="margin:0 0 10px">${esc(t('s_theme_hint'))}</p>
                    <div class="seg">${['light', 'dark', 'system'].map(m => `<button data-theme="${m}" class="${cur === m ? 'active' : ''}"><i class="fa-solid ${{ light: 'fa-sun', dark: 'fa-moon', system: 'fa-desktop' }[m]}"></i> ${esc(t('theme_' + m))}</button>`).join('')}</div></div>
                <div><h4 style="margin:0 0 10px">${esc(t('language'))}</h4>
                    <div class="seg">${LANGS.map(l => `<button data-lang="${l.code}" class="${getLang() === l.code ? 'active' : ''}">${esc(l.label)}</button>`).join('')}</div></div>
                <div><label class="check"><input type="checkbox" id="coll" ${state.prefs.sidebar_collapsed ? 'checked' : ''}> ${esc(t('collapse'))}</label></div>
            </div></section>`;
            $$('[data-theme]', body).forEach(b => b.addEventListener('click', () => { setTheme(b.dataset.theme); appearance(); toast(t('saved'), 'success'); }));
            $$('[data-lang]', body).forEach(b => b.addEventListener('click', () => { changeLanguage(b.dataset.lang); }));
            $('#coll', body).addEventListener('change', (e) => { setPref('sidebar_collapsed', e.target.checked); $('#shell').classList.toggle('collapsed', e.target.checked); });
        }

        function notifications() {
            const n = state.prefs.notifications || {};
            body.innerHTML = `<section class="card"><div class="card-head"><h3><i class="fa-regular fa-bell"></i>${esc(t('s_notifications'))}</h3></div><div class="card-body stack" style="gap:12px">
                <p class="t-sub" style="margin:0">${esc(t('s_notif_hint'))}</p>
                ${NOTIF.map(k => `<label class="check" style="justify-content:space-between;padding:10px 12px;border:1px solid var(--border);border-radius:10px"><span>${esc(t('nt_' + k))}</span><input type="checkbox" data-n="${k}" ${n[k] === false ? '' : 'checked'}></label>`).join('')}
            </div></section>`;
            $$('[data-n]', body).forEach(cb => cb.addEventListener('change', () => {
                const next = { ...(state.prefs.notifications || {}) };
                next[cb.dataset.n] = cb.checked;
                setPref('notifications', next);
                toast(t('saved'), 'success');
                setTimeout(refreshLive, 900);
            }));
        }

        async function security() {
            const sessions = await api.sessions();
            body.innerHTML = `<div class="grid grid-2">
                <form class="card" id="pwForm" novalidate><div class="card-head"><h3><i class="fa-solid fa-key"></i>${esc(t('s_change_password'))}</h3></div><div class="card-body stack">
                    ${field({ name: 'current', label: t('s_current_password'), type: 'password', required: true, attrs: 'autocomplete="current-password"' })}
                    ${field({ name: 'next', label: t('s_new_password'), type: 'password', required: true, hint: t('s_password_rules'), attrs: 'autocomplete="new-password" minlength="10"' })}
                    ${field({ name: 'confirm', label: t('s_confirm_password'), type: 'password', required: true, attrs: 'autocomplete="new-password"' })}
                    <div><button class="btn btn-primary" type="submit"><i class="fa-solid fa-floppy-disk"></i>${esc(t('save'))}</button></div></div></form>
                <section class="card"><div class="card-head"><h3><i class="fa-solid fa-laptop"></i>${esc(t('s_sessions'))}</h3>
                    ${sessions.length > 1 ? `<button class="btn btn-sm btn-danger" id="revoke"><i class="fa-solid fa-right-from-bracket"></i>${esc(t('s_revoke_others'))}</button>` : ''}</div>
                    <div class="card-body"><ul class="list">${sessions.map(s => `<li class="list-item"><span class="li-icon"><i class="fa-solid ${/mobile|android|iphone/i.test(s.user_agent || '') ? 'fa-mobile-screen' : 'fa-desktop'}"></i></span>
                        <div class="li-main"><div class="li-title">${esc(shortAgent(s.user_agent))} ${s.current ? `<span class="badge success">${esc(t('s_this_device'))}</span>` : ''}</div>
                        <div class="li-sub"><span class="ltr">${esc(s.ip_address || '')}</span> · ${esc(relTime(s.created_at))} · ${esc(t('s_expires'))} ${esc(fmtStamp(s.expires_at))}</div></div></li>`).join('')}</ul></div></section>
            </div>`;
            $('#pwForm', body).addEventListener('submit', async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                if (!validateForm(f)) return;
                const v = formValues(f);
                if (v.next.length < 10) { f.next.classList.add('invalid'); toast(t('s_password_rules'), 'error'); return; }
                if (v.next !== v.confirm) { f.confirm.classList.add('invalid'); toast(t('s_password_mismatch'), 'error'); return; }
                try {
                    await withBusy(f.querySelector('[type=submit]'), () => api.resetPassword(v.current, v.next));
                    toast(t('s_password_changed'), 'success');
                    f.reset();
                    security();
                } catch { /* shown */ }
            });
            $('#revoke', body)?.addEventListener('click', async (e) => {
                try {
                    const r = await withBusy(e.currentTarget, () => api.revokeOtherSessions());
                    toast(t('s_revoked', { n: r.revoked }), 'success');
                    security();
                } catch { /* shown */ }
            });
        }

        $$('[data-t]', root).forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; history.replaceState(null, '', `#/settings/${tab}`); draw(); }));
        await draw();
    },
};

function shortAgent(ua = '') {
    const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
    return [browser, os].filter(Boolean).join(' · ');
}

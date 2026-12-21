/**
 * DevNaji — guided contact chat
 * Loaded on demand by site.js the first time a visitor opens the panel.
 *
 * It collects a request the way a conversation would: what is needed, name, email, details, then the
 * visitor checks a summary and chooses email or WhatsApp. "Sent" is shown only after the server has
 * confirmed that the request was saved.
 *
 * Every line is fixed text from translations.js. It is NOT an AI model and the interface says so.
 * A server-side integration point for a future provider exists at /api/v1/assistant.
 */

const KINDS = { web: 'web', app: 'app', sys: 'custom', write: 'other' }; // option → "service" of the request
const START = ['web', 'app', 'sys', 'ask', 'direct'];
const ANSWERS = {
    ask: { say: 'as_a_ask', more: ['time', 'quote', 'support', 'projects', 'write'] },
    direct: { say: 'as_a_direct', more: ['write', 'whatsapp', 'email', 'form'] },
    time: { say: 'faq_a2', more: ['write', 'ask', 'restart'] },
    quote: { say: 'as_a_quote', more: ['web', 'app', 'sys', 'restart'] },
    support: { say: 'faq_a3', more: ['write', 'ask', 'restart'] },
};
const ICONS = {
    web: 'monitor', app: 'phone', sys: 'layers', ask: 'chat', direct: 'mail', write: 'pen', form: 'briefcase',
    whatsapp: 'whatsapp', email: 'mail', projects: 'grid', restart: 'refresh', send_email: 'mail', send_whatsapp: 'whatsapp',
    edit: 'pen', edit_name: 'users', edit_email: 'mail', edit_details: 'chat', keep: 'check', again: 'plus', done: 'check', retry: 'refresh',
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const FIELDS = {
    name: { ask: 'as_q_name', hint: 'as_ph_name', bad: v => v.length < 2, error: 'err_name', max: 150 },
    email: { ask: 'as_q_email', hint: 'as_ph_email', bad: v => !EMAIL_RE.test(v), error: 'err_email', max: 190 },
    details: { ask: 'as_q_details', hint: 'as_ph_details', bad: v => v.length < 10, error: 'as_err_details', max: 3500 },
};

/** @param ctx elements, helpers and actions provided by site.js */
export function createAssistant({ log, options, composer, h, icon, t, actions, calm }) {
    const line = composer.querySelector('input.input');
    const area = composer.querySelector('textarea');
    let draft = {};          // kind, name, email, details
    let waiting = null;      // the field the next typed message belongs to
    let editing = false;     // back to the summary after a single correction
    let busy = false;
    let turn = 0;            // a newer step cancels a delayed answer from an older one
    let show = () => {};     // asks the current question again (after a language change)

    const add = el => { log.append(el); log.scrollTop = log.scrollHeight; return el; };
    const bubble = (who, ...content) => add(h('div', { class: `as-msg as-msg--${who}` },
        h('span', { class: 'visually-hidden', text: `${t(who === 'user' ? 'as_you' : 'as_name')}: ` }),
        ...content.map(c => (typeof c === 'string' ? h('p', { text: c, dir: 'auto' }) : c))));

    // Shows "typing" briefly, then the answer and what can be done next
    function reply(content, next) {
        const mine = ++turn;
        options.replaceChildren(); composer.hidden = true; waiting = null;
        const dots = calm ? null : add(h('div', { class: 'as-msg as-msg--bot as-typing', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
        setTimeout(() => {
            dots?.remove();
            if (mine !== turn) return;
            [].concat(content).forEach(c => bubble('bot', c));
            next?.();
            log.scrollTop = log.scrollHeight;
        }, calm ? 0 : 520);
    }
    function offer(keys, focus = true) {
        composer.hidden = true; waiting = null;
        options.replaceChildren(...keys.map(k => h('button', { type: 'button', class: `as-option${k.startsWith('send_') ? ' as-option--main' : ''}`, 'data-as': k, onclick: () => choose(k) },
            icon(ICONS[k] || 'chat'), h('span', { text: t(`as_o_${k}`) }))));
        if (focus) options.querySelector('button')?.focus({ preventScroll: true });
        log.scrollTop = log.scrollHeight;
    }
    function ask(field) {
        show = () => ask(field);
        reply(t(FIELDS[field].ask, { name: draft.name || '' }), () => {
            waiting = field;
            const long = field === 'details';
            const el = long ? area : line;
            line.hidden = long; area.hidden = !long;
            el.value = editing ? draft[field] || '' : '';
            el.maxLength = FIELDS[field].max;
            el.placeholder = t(FIELDS[field].hint);
            el.setAttribute('aria-label', t(FIELDS[field].hint));
            if (!long) { line.type = field === 'email' ? 'email' : 'text'; line.autocomplete = field; line.dir = field === 'email' ? 'ltr' : 'auto'; }
            composer.hidden = false;
            el.focus({ preventScroll: true });
            log.scrollTop = log.scrollHeight;
        });
    }
    function nextStep() {
        const missing = ['name', 'email', 'details'].find(f => !draft[f]);
        if (missing) ask(missing); else summary();
    }
    const rows = () => [['as_l_kind', t(`as_k_${draft.kind}`)], ['as_l_name', draft.name], ['as_l_email', draft.email], ['as_l_details', draft.details]];
    function summary() {
        editing = false;
        show = summary;
        reply([t('as_q_check'),
            h('dl', { class: 'as-summary' }, ...rows().map(([k, v]) => h('div', {}, h('dt', { text: t(k) }), h('dd', { text: v, dir: 'auto' })))),
            h('p', { class: 'as-small' }, `${t('as_privacy')} `, h('a', { href: 'privacy.html', target: '_blank', rel: 'noopener', text: t('footer_privacy') }))],
        () => offer(['send_email', 'send_whatsapp', 'edit', 'restart']));
    }
    const whatsappLink = () => actions.whatsappUrl(`${t('as_wa_hello')}\n${rows().map(([k, v]) => `${t(k)}: ${v}`).join('\n')}`);

    async function send(method) {
        if (busy) return;
        busy = true;
        bubble('user', t(`as_o_send_${method}`));
        const link = method === 'whatsapp' ? whatsappLink() : '';
        if (link) window.open(link, '_blank', 'noopener'); // now, while the click still allows a new window
        const mine = ++turn;
        options.replaceChildren();
        const wait = add(h('div', { class: 'as-msg as-msg--bot', role: 'status' }, h('p', { text: t('f_sending') })));
        const res = await actions.send({
            name: draft.name, email: draft.email, message: draft.details, service: KINDS[draft.kind],
            preferred_method: method, source: 'chat_widget', website: composer.website.value,
        });
        busy = false;
        wait.remove();
        if (mine !== turn) return;
        const openWa = link && h('a', { class: 'btn btn-sm btn-primary', href: link, target: '_blank', rel: 'noopener noreferrer' }, icon('whatsapp'), t('as_open_wa'));
        if (!res.ok) {
            show = () => offer(['retry', 'whatsapp', 'email', 'restart']);
            bubble('error', h('strong', { text: t('fail_title') }), res.limited ? t('fail_rate') : t('fail_desc'), ...(openWa ? [openWa] : []));
            draft.method = method;
            offer(['retry', 'whatsapp', 'email', 'restart']);
            return;
        }
        bubble('done', h('strong', {}, icon('check'), t('as_sent')),
            method === 'whatsapp' ? t('as_sent_wa') : t('as_sent_email', { email: draft.email }), ...(openWa ? [openWa] : []));
        draft = { name: draft.name, email: draft.email };
        show = more;
        more();
    }
    const more = () => reply(t('as_q_more'), () => offer(['again', 'done']));

    function choose(key) {
        if (busy) return;
        if (key === 'send_email') { send('email'); return; }
        if (key === 'send_whatsapp') { send('whatsapp'); return; }
        if (key === 'retry') { send(draft.method); return; }
        if (key === 'restart') { restart(true); return; }
        const say = () => bubble('user', t(`as_o_${key}`));
        if (key === 'again') { say(); menu(t('as_q_again')); return; }
        if (key === 'done') { say(); show = () => offer(['again']); reply(t('as_bye'), show); return; }
        if (key === 'edit') { say(); show = () => offer(['edit_name', 'edit_email', 'edit_details']); reply(t('as_q_edit'), show); return; }
        if (key.startsWith('edit_')) { say(); editing = true; ask(key.slice(5)); return; }
        if (key === 'keep') { say(); nextStep(); return; }
        if (KINDS[key]) {
            say();
            draft.kind = key;
            // A second request in the same visit can reuse the name and email already given
            if (draft.name && draft.email) {
                show = () => offer(['keep', 'edit_name', 'edit_email']);
                reply(t('as_q_same', { name: draft.name, email: draft.email }), show);
            } else nextStep();
            return;
        }
        const node = ANSWERS[key];
        if (!node) { actions[key]?.(); return; } // leaves the conversation: WhatsApp, email, form, projects
        say();
        show = () => offer(node.more);
        reply(t(node.say), show);
    }

    function submit() {
        if (!waiting) return;
        const field = waiting;
        const el = field === 'details' ? area : line;
        const value = el.value.trim();
        if (FIELDS[field].bad(value)) {
            el.setAttribute('aria-invalid', 'true');
            composer.querySelector('.field-error').textContent = t(FIELDS[field].error);
            el.focus();
            return;
        }
        draft[field] = value;
        bubble('user', value);
        el.value = ''; area.style.height = '';
        if (editing && draft.details) { summary(); return; }
        editing = false;
        nextStep();
    }
    composer.addEventListener('submit', e => { e.preventDefault(); submit(); });
    composer.addEventListener('input', e => {
        e.target.removeAttribute('aria-invalid');
        composer.querySelector('.field-error').textContent = '';
        if (e.target === area) { area.style.height = 'auto'; area.style.height = `${Math.min(area.scrollHeight + 2, 150)}px`; }
    });
    area.addEventListener('keydown', e => { // Enter sends with a keyboard; on a phone it starts a new line
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(hover: hover)').matches) { e.preventDefault(); submit(); }
    });

    function menu(text, focus = true) {
        show = () => offer(START);
        reply(text, () => offer(START, focus));
    }
    function restart(focus = false) {
        draft = {}; editing = false;
        log.replaceChildren();
        menu(t('as_welcome'), focus);
    }
    restart();
    return {
        restart,
        // After a language change: keep what was typed and continue in the new language
        relabel() { if (busy) return; if (draft.kind || draft.name) show(); else restart(); },
        focus() { if (waiting) (waiting === 'details' ? area : line).focus({ preventScroll: true }); },
    };
}

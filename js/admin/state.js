// Session-wide state: signed-in user, saved preferences, staff list, permission helpers.
import { api } from './api.js';
import { debounce, toast } from './ui.js';
import { t } from './i18n.js';

export const state = {
    user: null,
    prefs: {},
    users: [],
    counts: {}, // badge counts from the dashboard endpoint
};

export const can = {
    write: () => ['admin', 'editor'].includes(state.user?.role),
    admin: () => state.user?.role === 'admin',
};

let prefsDirty = false;
const persist = debounce(async () => {
    prefsDirty = false;
    try { await api.savePrefs(state.prefs); } catch (err) { toast(`${t('error')}: ${err.message}`, 'error'); }
}, 600);

// A change made just before a reload/close would otherwise be lost inside the debounce window.
window.addEventListener('pagehide', () => {
    if (!prefsDirty) return;
    prefsDirty = false;
    api.savePrefs(state.prefs, { keepalive: true }).catch(() => {});
});

export function setPref(key, value) {
    state.prefs = { ...state.prefs, [key]: value };
    prefsDirty = true;
    persist();
}

/** Recently viewed records (most recent first, max 8). */
export function trackRecent(item) {
    const list = (state.prefs.recent || []).filter(r => !(r.type === item.type && String(r.id) === String(item.id)));
    list.unshift({ type: item.type, id: item.id, title: String(item.title || '').slice(0, 120) });
    setPref('recent', list.slice(0, 8));
}

export function isFavorite(type, id) {
    return (state.prefs.favorites || []).some(f => f.type === type && String(f.id) === String(id));
}
export function toggleFavorite(item) {
    const favs = state.prefs.favorites || [];
    const exists = isFavorite(item.type, item.id);
    setPref('favorites', exists
        ? favs.filter(f => !(f.type === item.type && String(f.id) === String(item.id)))
        : [{ type: item.type, id: item.id, title: String(item.title || '').slice(0, 120) }, ...favs].slice(0, 30));
    return !exists;
}

export function userName(id) {
    return state.users.find(u => String(u.id) === String(id))?.name || '';
}

/** Quick actions open a "new record" form inside the target view. */
export const QUICK_ACTIONS = [
    { id: 'project', icon: 'fa-briefcase', label: 'qa_project', route: 'projects/new' },
    { id: 'task', icon: 'fa-list-check', label: 'qa_task', route: 'tasks/new' },
    { id: 'client', icon: 'fa-user-plus', label: 'qa_client', route: 'clients/new' },
    { id: 'event', icon: 'fa-calendar-plus', label: 'qa_event', route: 'calendar/new' },
    { id: 'note', icon: 'fa-note-sticky', label: 'qa_note', route: 'notes/new' },
    { id: 'ledger', icon: 'fa-sack-dollar', label: 'qa_ledger', route: 'ledger/new' },
];

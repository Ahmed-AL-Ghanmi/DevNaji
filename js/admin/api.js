// Thin admin API layer on top of the shared, CSRF-aware request helper.
import { apiRequest, uploadProjectImage, logoutAdmin, resetPassword, observeAuth } from '../api-client.js?v=44.0';

const enc = encodeURIComponent;
const json = (method, body) => ({ method, body: JSON.stringify(body ?? {}) });
const qs = (params = {}) => {
    const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
    return p.length ? '?' + p.map(([k, v]) => `${enc(k)}=${enc(v)}`).join('&') : '';
};
const data = async (promise) => (await promise).data;

export const api = {
    // observeAuth also stores the session-bound CSRF token that every write request needs
    me: () => new Promise((resolve, reject) => observeAuth((ok, user) => (ok ? resolve({ user }) : reject(new Error('Unauthorized'))))),
    logout: logoutAdmin,
    resetPassword,
    sessions: () => data(apiRequest('/auth/sessions')),
    revokeOtherSessions: () => apiRequest('/auth/sessions/revoke-others', json('POST')),

    dashboard: () => data(apiRequest('/admin/dashboard')),
    notifications: () => apiRequest('/admin/notifications'),
    markRead: (payload) => apiRequest('/admin/notifications/read', json('POST', payload)),
    search: (q) => data(apiRequest('/admin/search' + qs({ q }))),
    prefs: () => data(apiRequest('/admin/me/preferences')),
    savePrefs: (p, opts = {}) => data(apiRequest('/admin/me/preferences', { ...json('PUT', p), ...opts })),
    users: () => data(apiRequest('/admin/users')),

    projects: () => data(apiRequest('/admin/projects')),
    createProject: (p) => data(apiRequest('/projects', json('POST', p))),
    updateProject: (id, p) => data(apiRequest(`/projects/${enc(id)}`, json('PUT', p))),
    deleteProject: (id) => apiRequest(`/projects/${enc(id)}`, { method: 'DELETE' }),
    uploadImage: uploadProjectImage,

    reviews: () => data(apiRequest('/admin/reviews')),
    updateReview: (id, p) => apiRequest(`/reviews/${enc(id)}`, json('PUT', p)),
    deleteReview: (id) => apiRequest(`/reviews/${enc(id)}`, { method: 'DELETE' }),

    inquiries: () => data(apiRequest('/admin/inquiries')),
    updateInquiry: (id, p) => data(apiRequest(`/admin/inquiries/${enc(id)}`, json('PUT', p))),
    bulkInquiries: (p) => apiRequest('/admin/inquiries/bulk', json('POST', p)),
    deleteInquiry: (id) => apiRequest(`/admin/inquiries/${enc(id)}`, { method: 'DELETE' }),

    clients: () => data(apiRequest('/admin/clients')),
    createClient: (p) => data(apiRequest('/admin/clients', json('POST', p))),
    updateClient: (id, p) => data(apiRequest(`/admin/clients/${enc(id)}`, json('PUT', p))),
    deleteClient: (id) => apiRequest(`/admin/clients/${enc(id)}`, { method: 'DELETE' }),
    clientTimeline: (id) => data(apiRequest(`/admin/clients/${enc(id)}/timeline`)),
    addClientActivity: (id, p) => data(apiRequest(`/admin/clients/${enc(id)}/activities`, json('POST', p))),

    tasks: (archived) => data(apiRequest('/admin/tasks' + qs({ archived: archived ? 1 : undefined }))),
    createTask: (p) => data(apiRequest('/admin/tasks', json('POST', p))),
    updateTask: (id, p) => data(apiRequest(`/admin/tasks/${enc(id)}`, json('PUT', p))),
    deleteTask: (id) => apiRequest(`/admin/tasks/${enc(id)}`, { method: 'DELETE' }),
    reorderTasks: (items) => apiRequest('/admin/tasks/reorder', json('POST', { items })),
    bulkTasks: (p) => apiRequest('/admin/tasks/bulk', json('POST', p)),
    templates: () => data(apiRequest('/admin/task-templates')),
    createTemplate: (p) => data(apiRequest('/admin/task-templates', json('POST', p))),
    applyTemplate: (id, p) => data(apiRequest(`/admin/task-templates/${enc(id)}/apply`, json('POST', p))),
    deleteTemplate: (id) => apiRequest(`/admin/task-templates/${enc(id)}`, { method: 'DELETE' }),

    notes: (params) => data(apiRequest('/admin/notes' + qs(params))),
    createNote: (p) => data(apiRequest('/admin/notes', json('POST', p))),
    updateNote: (id, p) => data(apiRequest(`/admin/notes/${enc(id)}`, json('PUT', p))),
    deleteNote: (id) => apiRequest(`/admin/notes/${enc(id)}`, { method: 'DELETE' }),

    calendar: (from, to) => data(apiRequest('/admin/calendar' + qs({ from, to }))),
    createEvent: (p) => data(apiRequest('/admin/events', json('POST', p))),
    updateEvent: (id, p) => data(apiRequest(`/admin/events/${enc(id)}`, json('PUT', p))),
    deleteEvent: (id) => apiRequest(`/admin/events/${enc(id)}`, { method: 'DELETE' }),

    ledger: () => apiRequest('/admin/accounting'),
    createLedger: (p) => data(apiRequest('/admin/accounting', json('POST', p))),
    updateLedger: (id, p) => data(apiRequest(`/admin/accounting/${enc(id)}`, json('PUT', p))),
    deleteLedger: (id) => apiRequest(`/admin/accounting/${enc(id)}`, { method: 'DELETE' }),
    transactions: (id) => data(apiRequest(`/admin/accounting/${enc(id)}/transactions`)),
    addTransaction: (id, p) => data(apiRequest(`/admin/accounting/${enc(id)}/transactions`, json('POST', p))),
    deleteTransaction: (id, txId) => apiRequest(`/admin/accounting/${enc(id)}/transactions/${enc(txId)}`, { method: 'DELETE' }),
    report: (year) => data(apiRequest('/admin/accounting/report' + qs({ year }))),

    quotations: () => data(apiRequest('/admin/quotations')),
    createQuotation: (p) => data(apiRequest('/admin/quotations', json('POST', p))),
    updateQuotation: (id, p) => data(apiRequest(`/admin/quotations/${enc(id)}`, json('PUT', p))),
    deleteQuotation: (id) => apiRequest(`/admin/quotations/${enc(id)}`, { method: 'DELETE' }),

    settings: () => data(apiRequest('/admin/settings')),
    saveSettings: (p) => apiRequest('/admin/settings', json('PUT', p)),
    audit: (params) => apiRequest('/admin/audit-logs' + qs(params)),
};

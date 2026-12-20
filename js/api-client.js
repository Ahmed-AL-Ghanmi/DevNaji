// ============================================================================
// DEVNAJI REST API Client
// Communicates with Node.js + Express + MySQL Backend (/api/v1)
// Uses HttpOnly session cookies + X-CSRF-Token protection
// ============================================================================

const API_BASE = (typeof window !== 'undefined' && window.DEVNAJI_API_BASE) || '/api/v1';
let cachedCsrfToken = null;

// ==============================
// Security & Sanitization Helpers
// ==============================
export const escapeHTML = (str) => {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

export const sanitizeURL = (url, fallback = '#') => {
    if (!url || typeof url !== 'string') return fallback;
    const trimmed = url.trim();
    if (trimmed === '#' || trimmed.startsWith('/') || trimmed.startsWith('images/')) {
        return trimmed;
    }
    try {
        const parsed = new URL(trimmed, window.location.origin);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return trimmed;
        }
    } catch {
        return fallback;
    }
    return fallback;
};

async function ensureCsrfToken() {
    if (cachedCsrfToken) return cachedCsrfToken;
    const res = await fetch(`${API_BASE}/auth/csrf`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
    });
    if (res.ok) {
        const data = await res.json();
        cachedCsrfToken = data.csrfToken || null;
    }
    return cachedCsrfToken;
}

export async function apiRequest(path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = { ...(options.headers || {}) };

    if (options.body && !(options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
    }

    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        const csrf = await ensureCsrfToken();
        if (csrf) headers['X-CSRF-Token'] = csrf;
    }

    const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        method,
        headers,
        credentials: 'include',
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
        const err = new Error(data.error || `HTTP ${res.status}`);
        err.status = res.status;
        throw err;
    }
    return data;
}

// ==============================
// Reviews Management
// ==============================
export const addReview = async (name, rating, comment) => {
    const lang = document.documentElement.lang || 'ar';
    const res = await apiRequest('/reviews', {
        method: 'POST',
        body: JSON.stringify({ name, rating, comment, language: lang }),
    });
    return res.data;
};

export const getApprovedReviews = async () => {
    const res = await apiRequest('/reviews');
    return res.data || [];
};

export const getAllReviews = async () => {
    const res = await apiRequest('/admin/reviews');
    return res.data || [];
};

export const updateReviewStatus = async (id, newStatus) => {
    await apiRequest(`/reviews/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
    });
};

export const deleteReview = async (id) => {
    await apiRequest(`/reviews/${encodeURIComponent(id)}`, {
        method: 'DELETE',
    });
};

export const updateReviewTranslations = async (id, translations) => {
    await apiRequest(`/reviews/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(translations),
    });
};

// ==============================
// Server-Side Session Authentication
// ==============================
export const loginAdmin = async (email, password) => {
    await ensureCsrfToken();
    const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
    });
    if (res.csrfToken) cachedCsrfToken = res.csrfToken;
    return res.user;
};

export const logoutAdmin = async () => {
    try {
        await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
        // Proceed to login page even if session already expired
    }
    cachedCsrfToken = null;
    window.location.href = 'login.html';
};

export const resetPassword = async (currentPassword, newPassword) => {
    return apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
    });
};

export const observeAuth = async (callback) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
        const res = await apiRequest('/auth/me', {
            cache: 'no-store',
            ...(controller ? { signal: controller.signal } : {}),
        });
        if (res.csrfToken) cachedCsrfToken = res.csrfToken;
        callback(true, res.user);
    } catch {
        callback(false, null);
    } finally {
        if (timer) clearTimeout(timer);
    }
};

// ==============================
// Projects Management
// ==============================
export const getProjects = async () => {
    const res = await apiRequest('/projects');
    return res.data || [];
};

export const getAdminProjects = async () => {
    const res = await apiRequest('/admin/projects');
    return res.data || [];
};

export const addProject = async (projectData) => {
    const res = await apiRequest('/projects', {
        method: 'POST',
        body: JSON.stringify(projectData),
    });
    return res.data;
};

export const updateProject = async (id, projectData) => {
    const res = await apiRequest(`/projects/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(projectData),
    });
    return res.data;
};

export const deleteProject = async (id) => {
    await apiRequest(`/projects/${encodeURIComponent(id)}`, {
        method: 'DELETE',
    });
};

export const uploadProjectImage = async (file) => {
    const formData = new FormData();
    formData.append('image', file);
    const res = await apiRequest('/projects/upload-image', {
        method: 'POST',
        body: formData,
    });
    return res.data?.path;
};

// ==============================
// Site Settings (Full Site Control)
// ==============================
export const getPublicSettings = async () => {
    const res = await apiRequest('/settings');
    return res.data || {};
};

export const getAdminSettings = async () => {
    const res = await apiRequest('/admin/settings');
    return res.data || {};
};

export const updateAdminSettings = async (settings) => {
    const res = await apiRequest('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
    });
    return res.data || {};
};

// ==============================
// Clients CRM & Audit Logs
// ==============================
export const getAdminClients = async () => {
    const res = await apiRequest('/admin/clients');
    return res.data || [];
};

export const createAdminClient = async (payload) => {
    const res = await apiRequest('/admin/clients', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    return res.data;
};

export const deleteAdminClient = async (id) => {
    await apiRequest(`/admin/clients/${encodeURIComponent(id)}`, { method: 'DELETE' });
};

export const getAdminAuditLogs = async (limit = 30) => {
    const res = await apiRequest(`/admin/audit-logs?limit=${limit}`);
    return res.data || [];
};

// ==============================
// Project Tasks Management
// ==============================
export const getAdminTasks = async () => {
    const res = await apiRequest('/admin/tasks');
    return res.data || [];
};

export const createAdminTask = async (payload) => {
    const res = await apiRequest('/admin/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    return res.data;
};

export const updateAdminTask = async (id, payload) => {
    const res = await apiRequest(`/admin/tasks/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
    });
    return res.data;
};

export const deleteAdminTask = async (id) => {
    await apiRequest(`/admin/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
};

// ==============================
// Project Accounting & Profit
// ==============================
export const getAdminAccounting = async () => {
    const res = await apiRequest('/admin/accounting');
    return { records: res.data || [], summary: res.summary || {} };
};

export const createAccountingRecord = async (payload) => {
    const res = await apiRequest('/admin/accounting', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    return res.data;
};

export const updateAccountingRecord = async (id, payload) => {
    const res = await apiRequest(`/admin/accounting/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
    });
    return res.data;
};

export const deleteAccountingRecord = async (id) => {
    await apiRequest(`/admin/accounting/${encodeURIComponent(id)}`, { method: 'DELETE' });
};

// ==============================
// Quotations & Proposals
// ==============================
export const getAdminQuotations = async () => {
    const res = await apiRequest('/admin/quotations');
    return res.data || [];
};

export const createAdminQuotation = async (payload) => {
    const res = await apiRequest('/admin/quotations', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    return res.data;
};

export const updateAdminQuotation = async (id, payload) => {
    const res = await apiRequest(`/admin/quotations/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
    });
    return res.data;
};

export const deleteAdminQuotation = async (id) => {
    await apiRequest(`/admin/quotations/${encodeURIComponent(id)}`, { method: 'DELETE' });
};

// ==============================
// Inquiries Management
// ==============================
export const submitInquiry = async (payload) => {
    const res = await apiRequest('/inquiries', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    return res.data;
};

export const getAdminInquiries = async () => {
    const res = await apiRequest('/admin/inquiries');
    return res.data || [];
};

export const updateInquiryStatus = async (id, status) => {
    const res = await apiRequest(`/admin/inquiries/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
    });
    return res.data;
};

export const deleteAdminInquiry = async (id) => {
    return apiRequest(`/admin/inquiries/${encodeURIComponent(id)}`, {
        method: 'DELETE',
    });
};

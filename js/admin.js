import {
    observeAuth,
    logoutAdmin,
    getAllReviews,
    updateReviewStatus,
    deleteReview,
    updateReviewTranslations,
    getProjects,
    addProject,
    updateProject,
    deleteProject,
    uploadProjectImage,
    getAdminInquiries,
    updateInquiryStatus,
    getAdminClients,
    createAdminClient,
    deleteAdminClient,
    getAdminSettings,
    updateAdminSettings,
    getAdminAuditLogs,
    getAdminTasks,
    createAdminTask,
    updateAdminTask,
    deleteAdminTask,
    getAdminAccounting,
    createAccountingRecord,
    updateAccountingRecord,
    deleteAccountingRecord,
    getAdminQuotations,
    createAdminQuotation,
    updateAdminQuotation,
    deleteAdminQuotation,
    resetPassword,
    escapeHTML,
    sanitizeURL
} from './api-client.js';

document.addEventListener('DOMContentLoaded', () => {
    const authOverlay = document.getElementById('authOverlay');
    const logoutBtn = document.getElementById('logoutBtn');

    // Mobile Sidebar Drawer
    const sidebar = document.getElementById('adminSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');

    const closeDrawer = () => {
        sidebar?.classList.remove('open');
        backdrop?.classList.remove('open');
    };
    mobileMenuBtn?.addEventListener('click', () => {
        sidebar?.classList.add('open');
        backdrop?.classList.add('open');
    });
    sidebarCloseBtn?.addEventListener('click', closeDrawer);
    backdrop?.addEventListener('click', closeDrawer);

    // Navigation Tabs (Desktop Sidebar + Native Mobile Bottom Bar)
    const navItems = document.querySelectorAll('.nav-item[data-target]');
    const mobTabBtns = document.querySelectorAll('.mob-tab-btn[data-target]');
    const tabContents = document.querySelectorAll('.tab-content');
    const mobilePageTitle = document.getElementById('mobilePageTitle');

    function switchTab(targetId) {
        navItems.forEach(n => n.classList.toggle('active', n.getAttribute('data-target') === targetId));
        mobTabBtns.forEach(b => b.classList.toggle('active', b.getAttribute('data-target') === targetId));
        tabContents.forEach(t => t.classList.toggle('active', t.id === targetId));

        const activeTab = document.getElementById(targetId);
        const h1 = activeTab?.querySelector('.page-title');
        if (mobilePageTitle && h1) mobilePageTitle.textContent = h1.textContent;
        window.scrollTo({ top: 0, behavior: 'smooth' });
        closeDrawer();
    }

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            switchTab(e.currentTarget.getAttribute('data-target'));
        });
    });

    mobTabBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            switchTab(e.currentTarget.getAttribute('data-target'));
        });
    });

    document.getElementById('mobMoreBtn')?.addEventListener('click', () => {
        sidebar?.classList.add('open');
        backdrop?.classList.add('open');
    });

    // Toast Notification Helper
    function showToast(message, isError = false) {
        const container = document.getElementById('toastContainer');
        if (!container) return;
        const toast = document.createElement('div');
        toast.style.cssText = `
            background: ${isError ? '#7f1d1d' : '#0f172a'};
            color: #fff;
            border: 1px solid ${isError ? '#ef4444' : 'var(--primary,#06c4ce)'};
            padding: 12px 18px; border-radius: 12px; font-weight: 700; font-size: 0.9rem;
            box-shadow: 0 10px 25px rgba(0,0,0,0.4); transition: opacity 0.3s;
        `;
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3200);
    }

    // State
    let allReviews = [];
    let currentReviewFilter = 'all';
    let allProjects = [];
    let allInquiries = [];
    let allTasks = [];
    let projectSearchQuery = '';

    // Auth Check
    observeAuth((isAuthenticated) => {
        if (isAuthenticated) {
            authOverlay.style.display = 'none';
            initDashboard();
        } else {
            window.location.href = 'login.html';
        }
    });

    logoutBtn?.addEventListener('click', () => logoutAdmin());

    function initDashboard() {
        loadProjects();
        loadReviews();
        loadInquiries();
        loadClients();
        loadTasks();
        loadAccounting();
        loadQuotations();
        loadSiteSettings();
        loadAuditLogs();
    }

    function renderBreakdownBar(label, count, total, color = 'var(--primary,#06c4ce)') {
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return `
            <div>
                <div style="display:flex; justify-content:space-between; font-size:0.85rem; margin-bottom:4px;">
                    <span>${escapeHTML(label)}</span>
                    <span style="color:var(--text-muted);">${count} (${pct}%)</span>
                </div>
                <div style="height:8px; background:rgba(255,255,255,0.06); border-radius:999px; overflow:hidden;">
                    <div style="width:${pct}%; height:100%; background:${color}; border-radius:999px;"></div>
                </div>
            </div>
        `;
    }

    function updateDashboardStats() {
        document.getElementById('statTotalProjects').textContent = allProjects.length;
        document.getElementById('statTotalInquiries').textContent = allInquiries.length;

        const pendingReviews = allReviews.filter(r => r.status === 'pending').length;
        const approvedReviews = allReviews.filter(r => r.status === 'approved').length;
        document.getElementById('statPendingReviews').textContent = pendingReviews;
        document.getElementById('statApprovedReviews').textContent = approvedReviews;

        const badgeInq = document.getElementById('badgeInquiries');
        if (badgeInq) badgeInq.textContent = allInquiries.filter(i => i.status === 'new').length;
        const badgeRev = document.getElementById('badgePendingReviews');
        if (badgeRev) badgeRev.textContent = pendingReviews;
        const badgeTasks = document.getElementById('badgeTasks');
        if (badgeTasks) badgeTasks.textContent = allTasks.filter(t => t.status !== 'done').length;

        const inqBox = document.getElementById('inquiriesBreakdown');
        if (inqBox) {
            const totalI = allInquiries.length;
            inqBox.innerHTML = totalI === 0
                ? '<p style="color:var(--text-muted); margin:0;">لا توجد طلبات بعد.</p>'
                : [
                    renderBreakdownBar('جديد (New)', allInquiries.filter(i => i.status === 'new').length, totalI, '#38bdf8'),
                    renderBreakdownBar('تم التواصل / عرض سعر', allInquiries.filter(i => i.status === 'contacted' || i.status === 'quoted').length, totalI, '#fbbf24'),
                    renderBreakdownBar('مقبول / مكتمل (Won)', allInquiries.filter(i => i.status === 'won').length, totalI, '#4ade80'),
                ].join('');
        }

        const projBox = document.getElementById('projectsBreakdown');
        if (projBox) {
            const totalP = allProjects.length;
            projBox.innerHTML = [
                renderBreakdownBar('منصات الويب (Web)', allProjects.filter(p => (p.category || '').includes('web')).length, totalP, '#06c4ce'),
                renderBreakdownBar('تطبيقات الجوال (App)', allProjects.filter(p => (p.category || '').includes('app')).length, totalP, '#a855f7'),
                renderBreakdownBar('أنظمة متكاملة (Sys)', allProjects.filter(p => (p.category || '').includes('sys')).length, totalP, '#22c55e'),
            ].join('');
        }
    }

    // ==========================================
    // REVIEWS MANAGEMENT
    // ==========================================
    const reviewsContainer = document.getElementById('reviewsContainer');
    const filterBtns = document.querySelectorAll('.filter-btn');

    async function loadReviews() {
        try {
            allReviews = await getAllReviews();
            allReviews.sort((a, b) => new Date(b.date || b.created_at) - new Date(a.date || a.created_at));
            renderReviews();
            updateDashboardStats();
        } catch {
            reviewsContainer.innerHTML = `<p style="text-align:center; color:#ff5f56;">خطأ في جلب بيانات التقييمات.</p>`;
        }
    }

    const statusMap = {
        pending: { label: 'قيد المراجعة', class: 'status-pending' },
        approved: { label: 'معتمد', class: 'status-approved' },
        hidden: { label: 'مخفي', class: 'status-hidden' }
    };

    function renderReviews() {
        reviewsContainer.innerHTML = '';
        const filtered = allReviews.filter(r => currentReviewFilter === 'all' ? true : r.status === currentReviewFilter);
        if (filtered.length === 0) {
            reviewsContainer.innerHTML = `<p style="text-align: center; color: var(--text-muted); padding: 40px;">لا توجد تقييمات.</p>`;
            return;
        }

        filtered.forEach(review => {
            const rawDate = review.date || review.created_at;
            const dateStr = rawDate ? new Date(rawDate).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
            const safeRating = Math.min(5, Math.max(0, parseInt(review.rating, 10) || 0));
            const starsHtml = '★'.repeat(safeRating) + '☆'.repeat(5 - safeRating);
            const statusInfo = statusMap[review.status] || statusMap.pending;
            const safeId = escapeHTML(String(review.id));

            const card = document.createElement('div');
            card.className = 'review-card';
            card.innerHTML = `
                <div style="flex:1;">
                    <span class="status-badge ${statusInfo.class}">${statusInfo.label}</span>
                    <h3 style="color:#fff; margin:0 0 5px;">${escapeHTML(review.name)}</h3>
                    <div style="color:#FFD700; margin-bottom:8px;">${starsHtml}</div>
                    <p style="color:var(--text-muted); font-size:0.95rem; line-height:1.5; margin:0;">${escapeHTML(review.comment)}</p>
                    <span style="display:block; font-size:0.8rem; color:#888; margin-top:8px;">${escapeHTML(dateStr)}</span>
                </div>
                <div style="display:flex; flex-direction:column; gap:8px; min-width:125px;">
                    ${review.status !== 'approved' ? `<button class="btn-sm btn-approve" data-id="${safeId}" data-action="approve"><i class="fa-solid fa-check"></i> اعتماد</button>` : ''}
                    ${review.status !== 'hidden' ? `<button class="btn-sm" style="background:#6c757d;" data-id="${safeId}" data-action="hide"><i class="fa-solid fa-eye-slash"></i> إخفاء</button>` : ''}
                    <button class="btn-sm" style="background:#0891b2;" data-id="${safeId}" data-action="translate"><i class="fa-solid fa-language"></i> ترجمة</button>
                    <button class="btn-sm btn-delete" data-id="${safeId}" data-action="delete"><i class="fa-solid fa-trash"></i> حذف</button>
                </div>
            `;
            reviewsContainer.appendChild(card);
        });

        reviewsContainer.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                const action = e.currentTarget.getAttribute('data-action');
                const originalHtml = e.currentTarget.innerHTML;
                try {
                    if (action === 'translate') {
                        const rev = allReviews.find(r => String(r.id) === String(id));
                        if (rev) openTranslateModal(rev);
                        return;
                    }
                    e.currentTarget.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
                    if (action === 'approve') await updateReviewStatus(id, 'approved');
                    else if (action === 'hide') await updateReviewStatus(id, 'hidden');
                    else if (action === 'delete') {
                        if (!confirm('هل أنت متأكد من الحذف؟')) { e.currentTarget.innerHTML = originalHtml; return; }
                        await deleteReview(id);
                    }
                    await loadReviews();
                } catch (err) {
                    alert('حدث خطأ: ' + err.message);
                    e.currentTarget.innerHTML = originalHtml;
                }
            });
        });
    }

    filterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            filterBtns.forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
            currentReviewFilter = e.currentTarget.getAttribute('data-filter');
            renderReviews();
        });
    });

    const reviewTranslateModal = document.getElementById('reviewTranslateModal');
    const closeReviewTranslateModalBtn = document.getElementById('closeReviewTranslateModal');
    const reviewTranslateForm = document.getElementById('reviewTranslateForm');

    function openTranslateModal(review) {
        document.getElementById('translateReviewId').value = review.id;
        document.getElementById('originalReviewName').textContent = review.name;
        document.getElementById('originalReviewComment').textContent = `"${review.comment}"`;
        document.getElementById('translateNameAr').value = review.name_ar || '';
        document.getElementById('translateCommentAr').value = review.comment_ar || '';
        document.getElementById('translateNameEn').value = review.name_en || '';
        document.getElementById('translateCommentEn').value = review.comment_en || '';
        document.getElementById('translateNameTr').value = review.name_tr || '';
        document.getElementById('translateCommentTr').value = review.comment_tr || '';
        reviewTranslateModal.style.display = 'flex';
    }

    closeReviewTranslateModalBtn?.addEventListener('click', () => { reviewTranslateModal.style.display = 'none'; });

    reviewTranslateForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('saveReviewTranslateBtn');
        const originalHtml = btn.innerHTML;
        try {
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الحفظ...';
            btn.disabled = true;
            const id = document.getElementById('translateReviewId').value;
            const translations = {
                name_ar: document.getElementById('translateNameAr').value,
                comment_ar: document.getElementById('translateCommentAr').value,
                name_en: document.getElementById('translateNameEn').value,
                comment_en: document.getElementById('translateCommentEn').value,
                name_tr: document.getElementById('translateNameTr').value,
                comment_tr: document.getElementById('translateCommentTr').value,
            };
            await updateReviewTranslations(id, translations);
            reviewTranslateModal.style.display = 'none';
            await loadReviews();
        } catch {
            alert('حدث خطأ أثناء حفظ الترجمة');
        } finally {
            btn.innerHTML = originalHtml;
            btn.disabled = false;
        }
    });

    // ==========================================
    // PROJECTS MANAGEMENT + DIRECT IMAGE UPLOAD
    // ==========================================
    const projectsGrid = document.getElementById('projectsGrid');
    const projectModal = document.getElementById('projectModal');
    const projectForm = document.getElementById('projectForm');

    async function loadProjects() {
        try {
            const apiProjects = await getProjects();
            const localProjects = (window.portfolioProjects || []);
            const merged = [...apiProjects];

            localProjects.forEach(localP => {
                const exists = merged.some(mp =>
                    (mp.title && localP.title && mp.title.trim() === localP.title.trim()) ||
                    (mp.link && localP.link && localP.link !== '#' && mp.link === localP.link)
                );
                if (!exists) merged.push({ ...localP, isLocalOnly: true });
            });

            allProjects = merged;
            renderProjects();
            updateDashboardStats();
        } catch {
            projectsGrid.innerHTML = `<p style="color:#ff5f56;">خطأ في جلب المشاريع.</p>`;
        }
    }

    document.getElementById('adminProjectSearch')?.addEventListener('input', (e) => {
        projectSearchQuery = e.target.value.trim().toLowerCase();
        renderProjects();
    });

    function renderProjects() {
        projectsGrid.innerHTML = '';
        const list = allProjects.filter(p => {
            if (!projectSearchQuery) return true;
            const hay = `${p.title || ''} ${p.title_en || ''} ${p.category || ''} ${(p.technologies || []).join(' ')}`.toLowerCase();
            return hay.includes(projectSearchQuery);
        });
        if (list.length === 0) {
            projectsGrid.innerHTML = '<p style="color:var(--text-muted); grid-column: 1/-1;">لا توجد مشاريع مطابقة.</p>';
            return;
        }

        list.forEach(project => {
            const safeId = escapeHTML(String(project.id));
            const safeTitle = escapeHTML(project.title);
            const safeCat = escapeHTML(project.category || 'عام');
            const safeImage = escapeHTML(sanitizeURL(project.image, 'images/logo.png'));
            const safeTech = Array.isArray(project.technologies) ? project.technologies.map(t => escapeHTML(t)).join(', ') : '';
            const localBadge = project.isLocalOnly
                ? '<span style="font-size:0.72rem; background:rgba(255,193,7,0.2); color:#ffc107; padding:2px 8px; border-radius:10px; margin-right:6px;">محلي</span>'
                : '';

            const card = document.createElement('div');
            card.className = 'project-card';
            card.innerHTML = `
                <img src="${safeImage}" class="project-img" alt="${safeTitle}" loading="lazy">
                <div class="project-info">
                    <div class="project-cat">${safeCat} ${localBadge}</div>
                    <h3 style="color:#fff; margin:0 0 8px; font-size:1.1rem;">${safeTitle}</h3>
                    <p style="color:var(--text-muted); font-size:0.86rem; margin:0;">${safeTech}</p>
                </div>
                <div class="project-actions">
                    <button class="btn-sm btn-edit edit-project-btn" data-id="${safeId}" style="flex:1;"><i class="fa-solid fa-pen"></i> تعديل</button>
                    ${project.isLocalOnly ? '' : `<button class="btn-sm btn-delete delete-project-btn" data-id="${safeId}" style="flex:1;"><i class="fa-solid fa-trash"></i> حذف</button>`}
                </div>
            `;
            projectsGrid.appendChild(card);
        });

        projectsGrid.querySelectorAll('.edit-project-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                const proj = allProjects.find(p => String(p.id) === String(id));
                if (proj) openProjectModal(proj);
            });
        });

        projectsGrid.querySelectorAll('.delete-project-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                if (confirm('تحذير: سيتم حذف هذا المشروع نهائياً. هل أنت متأكد؟')) {
                    try {
                        e.currentTarget.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
                        await deleteProject(id);
                        await loadProjects();
                    } catch (err) { alert('خطأ في الحذف: ' + err.message); }
                }
            });
        });
    }

    document.getElementById('openAddProjectModal')?.addEventListener('click', () => openProjectModal(null));
    document.getElementById('closeProjectModal')?.addEventListener('click', () => { projectModal.style.display = 'none'; });

    function openProjectModal(project = null) {
        projectForm.reset();
        document.getElementById('imagePreview').style.display = 'none';
        document.getElementById('uploadStatusText').textContent = 'PNG, JPG, WEBP, GIF — الحد الأقصى 5MB';

        if (project) {
            document.getElementById('projectModalTitle').textContent = project.isLocalOnly ? 'استيراد وتعديل المشروع المحلي' : 'تعديل المشروع';
            document.getElementById('projectId').value = project.isLocalOnly ? '' : project.id;
            document.getElementById('pTitleAr').value = project.title || '';
            document.getElementById('pTitleEn').value = project.title_en || '';
            document.getElementById('pTitleTr').value = project.title_tr || '';
            document.getElementById('pLink').value = project.link || '';
            document.getElementById('pYear').value = project.year || '';
            document.getElementById('pType').value = project.type || '';
            document.getElementById('pCategory').value = project.category || '';
            document.getElementById('pTech').value = Array.isArray(project.technologies) ? project.technologies.join(', ') : '';
            document.getElementById('pDescAr').value = project.description || '';
            document.getElementById('pDescEn').value = project.description_en || '';
            document.getElementById('pDescTr').value = project.description_tr || '';

            if (project.image) {
                document.getElementById('pImageUrl').value = project.image;
                document.querySelector('#imagePreview img').src = sanitizeURL(project.image, 'images/logo.png');
                document.getElementById('imagePreview').style.display = 'block';
            }
        } else {
            document.getElementById('projectModalTitle').textContent = 'إضافة مشروع جديد';
            document.getElementById('projectId').value = '';
        }
        projectModal.style.display = 'flex';
    }

    // Direct Image Upload from Device
    document.getElementById('pImageFile')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const statusEl = document.getElementById('uploadStatusText');
        try {
            statusEl.textContent = 'جاري رفع الصورة إلى السيرفر...';
            statusEl.style.color = 'var(--primary, #06c4ce)';
            const uploadedPath = await uploadProjectImage(file);
            document.getElementById('pImageUrl').value = uploadedPath;
            document.querySelector('#imagePreview img').src = uploadedPath;
            document.getElementById('imagePreview').style.display = 'block';
            statusEl.textContent = '✅ تم رفع الصورة بنجاح: ' + uploadedPath;
            statusEl.style.color = '#4ade80';
        } catch (err) {
            statusEl.textContent = '❌ فشل رفع الصورة: ' + err.message;
            statusEl.style.color = '#f87171';
        }
    });

    document.getElementById('pImageUrl')?.addEventListener('input', (e) => {
        const url = e.target.value;
        const preview = document.getElementById('imagePreview');
        if (url) {
            preview.querySelector('img').src = sanitizeURL(url, 'images/logo.png');
            preview.style.display = 'block';
        } else {
            preview.style.display = 'none';
        }
    });

    projectForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('saveProjectBtn');
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الحفظ...';
        submitBtn.disabled = true;

        try {
            const id = document.getElementById('projectId').value;
            const projectData = {
                title: document.getElementById('pTitleAr').value.trim(),
                title_en: document.getElementById('pTitleEn').value.trim(),
                title_tr: document.getElementById('pTitleTr').value.trim(),
                link: sanitizeURL(document.getElementById('pLink').value, '#'),
                year: document.getElementById('pYear').value.trim(),
                type: document.getElementById('pType').value.trim(),
                category: document.getElementById('pCategory').value.trim(),
                technologies: document.getElementById('pTech').value.split(',').map(t => t.trim()).filter(Boolean),
                description: document.getElementById('pDescAr').value.trim(),
                description_en: document.getElementById('pDescEn').value.trim(),
                description_tr: document.getElementById('pDescTr').value.trim(),
                image: sanitizeURL(document.getElementById('pImageUrl').value, 'images/logo.png'),
            };

            if (id) await updateProject(id, projectData);
            else await addProject(projectData);

            projectModal.style.display = 'none';
            await loadProjects();
        } catch (err) {
            alert('حدث خطأ أثناء حفظ المشروع: ' + err.message);
        } finally {
            submitBtn.innerHTML = originalText;
            submitBtn.disabled = false;
        }
    });

    document.getElementById('migrateProjectsBtn')?.addEventListener('click', async () => {
        const btn = document.getElementById('migrateProjectsBtn');
        if (!window.portfolioProjects?.length) return alert('لا توجد مشاريع محلية.');
        if (!confirm('هل تريد استيراد المشاريع المحلية غير الموجودة في قاعدة البيانات؟')) return;
        const originalText = btn.innerHTML;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الاستيراد...';
        btn.disabled = true;
        try {
            let count = 0;
            for (const p of window.portfolioProjects) {
                const exists = allProjects.some(ap => !ap.isLocalOnly && ap.title === p.title);
                if (!exists) {
                    await addProject({
                        title: p.title || '', title_en: p.title_en || '', title_tr: p.title_tr || '',
                        description: p.description || '', description_en: p.description_en || '', description_tr: p.description_tr || '',
                        category: p.category || '', year: p.year || '', type: p.type || '',
                        image: p.image || '', technologies: p.technologies || [], link: p.link || '#'
                    });
                    count++;
                }
            }
            alert(`تم استيراد ${count} مشروع بنجاح!`);
            await loadProjects();
        } catch {
            alert('حدث خطأ أثناء الاستيراد.');
        } finally {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    });

    // ==========================================
    // INQUIRIES MANAGEMENT
    // ==========================================
    const inquiriesContainer = document.getElementById('inquiriesContainer');

    async function loadInquiries() {
        if (!inquiriesContainer) return;
        try {
            allInquiries = await getAdminInquiries();
            renderInquiries();
            updateDashboardStats();
        } catch {
            inquiriesContainer.innerHTML = `<p style="color:#ff5f56;">خطأ في جلب طلبات العملاء.</p>`;
        }
    }

    function renderInquiries() {
        inquiriesContainer.innerHTML = '';
        if (!allInquiries.length) {
            inquiriesContainer.innerHTML = `<p style="text-align:center; color:var(--text-muted); padding:40px;">لا توجد طلبات حالياً.</p>`;
            return;
        }
        allInquiries.forEach(inq => {
            const card = document.createElement('div');
            card.className = 'review-card';
            const dateStr = inq.created_at ? new Date(inq.created_at).toLocaleDateString('ar-EG') : '';
            card.innerHTML = `
                <div style="flex:1;">
                    <span class="status-badge status-${inq.status === 'won' ? 'approved' : 'pending'}">${escapeHTML(inq.status)}</span>
                    <span style="font-size:0.82rem; color:var(--primary,#06c4ce); margin-right:8px;">${escapeHTML(inq.service)} ${inq.budget ? '• ' + escapeHTML(inq.budget) : ''}</span>
                    <h3 style="color:#fff; margin:0 0 4px;">${escapeHTML(inq.name)} ${inq.company ? `(${escapeHTML(inq.company)})` : ''}</h3>
                    <p style="color:var(--text-muted); font-size:0.85rem; margin:0 0 8px;">${escapeHTML(inq.email)} ${inq.phone ? '• ' + escapeHTML(inq.phone) : ''} • ${escapeHTML(dateStr)}</p>
                    <p style="color:#ddd; font-size:0.92rem; white-space:pre-line; margin:0;">${escapeHTML(inq.message)}</p>
                </div>
                <div style="display:flex; flex-direction:column; gap:8px; min-width:155px;">
                    <select class="form-input inquiry-status-select" data-id="${escapeHTML(String(inq.id))}">
                        <option value="new" ${inq.status === 'new' ? 'selected' : ''}>جديد</option>
                        <option value="contacted" ${inq.status === 'contacted' ? 'selected' : ''}>تم التواصل</option>
                        <option value="quoted" ${inq.status === 'quoted' ? 'selected' : ''}>تم إرسال عرض</option>
                        <option value="won" ${inq.status === 'won' ? 'selected' : ''}>مكتمل / مقبول</option>
                        <option value="closed" ${inq.status === 'closed' ? 'selected' : ''}>مغلق</option>
                    </select>
                    <button class="btn-sm btn-edit convert-inquiry-btn" data-id="${escapeHTML(String(inq.id))}"><i class="fa-solid fa-user-plus"></i> تحويل لعميل</button>
                </div>
            `;
            inquiriesContainer.appendChild(card);
        });

        inquiriesContainer.querySelectorAll('.inquiry-status-select').forEach(sel => {
            sel.addEventListener('change', async (e) => {
                try {
                    await updateInquiryStatus(e.currentTarget.getAttribute('data-id'), e.currentTarget.value);
                    showToast('✅ تم تحديث حالة الطلب');
                    await loadInquiries();
                } catch (err) { showToast('خطأ: ' + err.message, true); }
            });
        });

        inquiriesContainer.querySelectorAll('.convert-inquiry-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                const inq = allInquiries.find(x => String(x.id) === String(id));
                if (!inq) return;
                try {
                    await createAdminClient({
                        name: inq.name,
                        company: inq.company || '',
                        email: inq.email,
                        phone: inq.phone || '',
                        notes: `Converted from inquiry #${inq.id} (${inq.service}): ${inq.message}`
                    });
                    await updateInquiryStatus(id, 'contacted');
                    showToast('✅ تم تحويل الطلب إلى عميل في CRM');
                    await loadClients();
                    await loadInquiries();
                } catch (err) { showToast('خطأ في التحويل: ' + err.message, true); }
            });
        });
    }

    // ==========================================
    // CLIENTS CRM
    // ==========================================
    const clientsContainer = document.getElementById('clientsContainer');
    const clientModal = document.getElementById('clientModal');
    const clientForm = document.getElementById('clientForm');

    async function loadClients() {
        if (!clientsContainer) return;
        try {
            const clients = await getAdminClients();
            clientsContainer.innerHTML = '';
            if (!clients.length) {
                clientsContainer.innerHTML = `<p style="text-align:center; color:var(--text-muted); padding:40px;">لا يوجد عملاء مسجلون بعد.</p>`;
                return;
            }
            clients.forEach(c => {
                const card = document.createElement('div');
                card.className = 'review-card';
                card.innerHTML = `
                    <div style="flex:1;">
                        <h3 style="color:#fff; margin:0 0 4px;">${escapeHTML(c.name)} ${c.company ? `<span style="color:var(--primary,#06c4ce);font-size:0.88rem;">(${escapeHTML(c.company)})</span>` : ''}</h3>
                        <p style="color:var(--text-muted); font-size:0.85rem; margin:0 0 6px;">${escapeHTML(c.email || '—')} • ${escapeHTML(c.phone || '—')} • ${escapeHTML(c.country || '—')}</p>
                        ${c.notes ? `<p style="color:#ccc; font-size:0.88rem; margin:0;">${escapeHTML(c.notes)}</p>` : ''}
                    </div>
                    <button class="btn-sm btn-delete delete-client-btn" data-id="${escapeHTML(String(c.id))}"><i class="fa-solid fa-trash"></i> حذف</button>
                `;
                clientsContainer.appendChild(card);
            });
            clientsContainer.querySelectorAll('.delete-client-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    if (!confirm('حذف العميل؟')) return;
                    await deleteAdminClient(e.currentTarget.getAttribute('data-id'));
                    await loadClients();
                });
            });
        } catch {
            clientsContainer.innerHTML = `<p style="color:#ff5f56;">خطأ في جلب العملاء.</p>`;
        }
    }

    document.getElementById('openAddClientModal')?.addEventListener('click', () => {
        clientForm.reset();
        clientModal.style.display = 'flex';
    });
    document.getElementById('closeClientModal')?.addEventListener('click', () => { clientModal.style.display = 'none'; });

    clientForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            await createAdminClient({
                name: document.getElementById('cName').value.trim(),
                company: document.getElementById('cCompany').value.trim(),
                email: document.getElementById('cEmail').value.trim(),
                phone: document.getElementById('cPhone').value.trim(),
                country: document.getElementById('cCountry').value.trim(),
                notes: document.getElementById('cNotes').value.trim(),
            });
            clientModal.style.display = 'none';
            await loadClients();
        } catch (err) {
            alert('خطأ: ' + err.message);
        }
    });

    // ==========================================
    // SITE SETTINGS (FULL SITE CONTROL)
    // ==========================================
    const siteSettingsForm = document.getElementById('siteSettingsForm');

    async function loadSiteSettings() {
        if (!siteSettingsForm) return;
        try {
            const s = await getAdminSettings();
            document.getElementById('setSiteName').value = s.site_name || 'DevNaji';
            document.getElementById('setHeroAvailable').value = s.hero_available || 'true';
            document.getElementById('setContactEmail').value = s.contact_email || '';
            document.getElementById('setNotifyEmail').value = s.notify_email || '';
            document.getElementById('setWhatsapp').value = s.whatsapp_number || '';
            document.getElementById('setGithub').value = s.github_url || '';
            document.getElementById('setLinkedin').value = s.linkedin_url || '';
            document.getElementById('setTwitter').value = s.twitter_url || '';
            document.getElementById('setInstagram').value = s.instagram_url || '';
            document.getElementById('setFacebook').value = s.facebook_url || '';
            document.getElementById('setStatSatisfaction').value = s.stat_satisfaction || '98';
            document.getElementById('setStatProjects').value = s.stat_projects || '10';
            document.getElementById('setStatExperience').value = s.stat_experience || '5';
        } catch {
            // Settings table may not exist yet if 002 migration hasn't run
        }
    }

    siteSettingsForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('saveSettingsBtn');
        const msgEl = document.getElementById('settingsSaveMsg');
        btn.disabled = true;
        msgEl.textContent = '';
        try {
            await updateAdminSettings({
                site_name: document.getElementById('setSiteName').value.trim(),
                hero_available: document.getElementById('setHeroAvailable').value,
                contact_email: document.getElementById('setContactEmail').value.trim(),
                notify_email: document.getElementById('setNotifyEmail').value.trim(),
                whatsapp_number: document.getElementById('setWhatsapp').value.trim(),
                github_url: document.getElementById('setGithub').value.trim(),
                linkedin_url: document.getElementById('setLinkedin').value.trim(),
                twitter_url: document.getElementById('setTwitter').value.trim(),
                instagram_url: document.getElementById('setInstagram').value.trim(),
                facebook_url: document.getElementById('setFacebook').value.trim(),
                stat_satisfaction: document.getElementById('setStatSatisfaction').value,
                stat_projects: document.getElementById('setStatProjects').value,
                stat_experience: document.getElementById('setStatExperience').value,
            });
            msgEl.textContent = '✅ تم حفظ إعدادات الموقع بنجاح!';
            showToast('✅ تم حفظ إعدادات الموقع');
        } catch (err) {
            showToast('خطأ في حفظ الإعدادات: ' + err.message, true);
        } finally {
            btn.disabled = false;
        }
    });

    // Change Admin Password Form
    document.getElementById('changePasswordForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const cur = document.getElementById('currentAdminPass').value;
        const nextPass = document.getElementById('newAdminPass').value;
        try {
            await resetPassword(cur, nextPass);
            e.target.reset();
            showToast('✅ تم تحديث كلمة المرور بنجاح');
        } catch (err) {
            showToast('❌ ' + err.message, true);
        }
    });

    // ==========================================
    // PROJECT TASKS MANAGEMENT
    // ==========================================
    const tasksContainer = document.getElementById('tasksContainer');
    const taskModal = document.getElementById('taskModal');
    const taskForm = document.getElementById('taskForm');

    async function loadTasks() {
        if (!tasksContainer) return;
        try {
            allTasks = await getAdminTasks();
            renderTasks();
            updateDashboardStats();
        } catch {
            tasksContainer.innerHTML = '<p style="color:#ff5f56;">خطأ في جلب المهام.</p>';
        }
    }

    function renderTasks() {
        tasksContainer.innerHTML = '';
        if (!allTasks.length) {
            tasksContainer.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:40px;">لا توجد مهام مسجلة حالياً.</p>';
            return;
        }
        allTasks.forEach(t => {
            const card = document.createElement('div');
            card.className = 'review-card';
            const due = t.due_date ? new Date(t.due_date).toLocaleDateString('ar-EG') : 'غير محدد';
            card.innerHTML = `
                <div style="flex:1;">
                    <span class="status-badge status-${t.status === 'done' ? 'approved' : 'pending'}">${escapeHTML(t.priority)} • ${escapeHTML(t.status)}</span>
                    <span style="font-size:0.82rem; color:var(--primary,#06c4ce); margin-right:8px;">${escapeHTML(t.project_title || 'مشروع #' + t.project_id)}</span>
                    <h3 style="color:#fff; margin:0 0 4px;">${escapeHTML(t.title)}</h3>
                    <p style="color:var(--text-muted); font-size:0.85rem; margin:0 0 6px;">التسليم: ${escapeHTML(due)}</p>
                    ${t.description ? `<p style="color:#ddd; font-size:0.9rem; margin:0;">${escapeHTML(t.description)}</p>` : ''}
                </div>
                <div style="display:flex; flex-direction:column; gap:8px; min-width:140px;">
                    <select class="form-input task-status-select" data-id="${escapeHTML(String(t.id))}">
                        <option value="todo" ${t.status === 'todo' ? 'selected' : ''}>قيد الانتظار</option>
                        <option value="in_progress" ${t.status === 'in_progress' ? 'selected' : ''}>قيد التنفيذ</option>
                        <option value="review" ${t.status === 'review' ? 'selected' : ''}>مراجعة</option>
                        <option value="done" ${t.status === 'done' ? 'selected' : ''}>مكتمل</option>
                    </select>
                    <button class="btn-sm btn-delete delete-task-btn" data-id="${escapeHTML(String(t.id))}"><i class="fa-solid fa-trash"></i> حذف</button>
                </div>
            `;
            tasksContainer.appendChild(card);
        });

        tasksContainer.querySelectorAll('.task-status-select').forEach(sel => {
            sel.addEventListener('change', async (e) => {
                await updateAdminTask(e.currentTarget.getAttribute('data-id'), { status: e.currentTarget.value });
                showToast('✅ تم تحديث المهمة');
                await loadTasks();
            });
        });

        tasksContainer.querySelectorAll('.delete-task-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                if (!confirm('حذف المهمة؟')) return;
                await deleteAdminTask(e.currentTarget.getAttribute('data-id'));
                showToast('تم حذف المهمة');
                await loadTasks();
            });
        });
    }

    document.getElementById('openAddTaskModal')?.addEventListener('click', () => {
        taskForm.reset();
        const select = document.getElementById('tProjectId');
        select.innerHTML = allProjects
            .filter(p => !p.isLocalOnly)
            .map(p => `<option value="${escapeHTML(String(p.id))}">${escapeHTML(p.title)}</option>`)
            .join('');
        taskModal.style.display = 'flex';
    });
    document.getElementById('closeTaskModal')?.addEventListener('click', () => { taskModal.style.display = 'none'; });

    taskForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            await createAdminTask({
                project_id: parseInt(document.getElementById('tProjectId').value, 10),
                title: document.getElementById('tTitle').value.trim(),
                priority: document.getElementById('tPriority').value,
                due_date: document.getElementById('tDueDate').value || null,
                description: document.getElementById('tDesc').value.trim(),
            });
            taskModal.style.display = 'none';
            showToast('✅ تم إضافة المهمة');
            await loadTasks();
        } catch (err) {
            showToast('❌ ' + err.message, true);
        }
    });

    // ==========================================
    // ACCOUNTING & PROFIT TRACKING
    // ==========================================
    const accountingContainer = document.getElementById('accountingContainer');
    const accountingModal = document.getElementById('accountingModal');
    const accountingForm = document.getElementById('accountingForm');
    let allAccounting = [];

    async function loadAccounting() {
        if (!accountingContainer) return;
        try {
            const { records, summary } = await getAdminAccounting();
            allAccounting = records;
            document.getElementById('accTotalAgreed').textContent = (summary.totalAgreed || 0).toLocaleString();
            document.getElementById('accTotalCollected').textContent = (summary.totalCollected || 0).toLocaleString();
            document.getElementById('accTotalExpenses').textContent = (summary.totalExpenses || 0).toLocaleString();
            const netEl = document.getElementById('accNetProfit');
            const netVal = summary.netProfit || 0;
            netEl.textContent = netVal.toLocaleString();
            netEl.style.color = netVal >= 0 ? '#4ade80' : '#f87171';
            renderAccounting();
        } catch {
            accountingContainer.innerHTML = '<p style="color:var(--text-muted);">قم بتشغيل ترحيل قاعدة البيانات (003_accounting.sql) لتفعيل المحاسبة.</p>';
        }
    }

    function renderAccounting() {
        accountingContainer.innerHTML = '';
        if (!allAccounting.length) {
            accountingContainer.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:40px;">لا توجد سجلات مالية مضافة بعد.</p>';
            return;
        }
        allAccounting.forEach(rec => {
            const card = document.createElement('div');
            card.className = 'review-card';
            const isProfit = rec.net_profit >= 0;
            const cur = escapeHTML(rec.currency || 'USD');
            card.innerHTML = `
                <div style="flex:1;">
                    <span class="status-badge ${isProfit ? 'status-approved' : 'status-pending'}" style="${isProfit ? '' : 'background:rgba(248,113,113,0.2);color:#f87171;'}">
                        ${isProfit ? 'ربح صافي' : 'خسارة'}: ${rec.net_profit} ${cur}
                    </span>
                    <h3 style="color:#fff; margin:0 0 6px;">${escapeHTML(rec.project_name)} ${rec.client_name ? `<span style="font-size:0.86rem;color:var(--text-muted);">(${escapeHTML(rec.client_name)})</span>` : ''}</h3>
                    <div style="display:flex; flex-wrap:wrap; gap:14px; font-size:0.9rem; color:#d1d5db; margin-bottom:6px;">
                        <span>السعر المتفق: <strong>${rec.agreed_price} ${cur}</strong></span>
                        <span style="color:#38bdf8;">المحصّل: <strong>${rec.collected_amount} ${cur}</strong></span>
                        <span style="color:#fbbf24;">المتبقي: <strong>${rec.remaining_amount} ${cur}</strong></span>
                        <span style="color:#f87171;">المصاريف/الخسائر: <strong>${rec.expenses_amount} ${cur}</strong></span>
                    </div>
                    ${rec.notes ? `<p style="color:var(--text-muted); font-size:0.85rem; margin:0;">${escapeHTML(rec.notes)}</p>` : ''}
                </div>
                <div style="display:flex; flex-direction:column; gap:8px; min-width:120px;">
                    <button class="btn-sm btn-edit edit-acc-btn" data-id="${escapeHTML(String(rec.id))}"><i class="fa-solid fa-pen"></i> تعديل</button>
                    <button class="btn-sm btn-delete delete-acc-btn" data-id="${escapeHTML(String(rec.id))}"><i class="fa-solid fa-trash"></i> حذف</button>
                </div>
            `;
            accountingContainer.appendChild(card);
        });

        accountingContainer.querySelectorAll('.edit-acc-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const rec = allAccounting.find(r => String(r.id) === String(e.currentTarget.getAttribute('data-id')));
                if (rec) openAccountingModal(rec);
            });
        });

        accountingContainer.querySelectorAll('.delete-acc-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                if (!confirm('حذف السجل المالي؟')) return;
                await deleteAccountingRecord(e.currentTarget.getAttribute('data-id'));
                showToast('تم حذف السجل المالي');
                await loadAccounting();
            });
        });
    }

    function openAccountingModal(rec = null) {
        accountingForm.reset();
        const select = document.getElementById('accProjectSelect');
        select.innerHTML = '<option value="">-- مشروع مخصص / يدوي --</option>' +
            allProjects.filter(p => !p.isLocalOnly).map(p => `<option value="${escapeHTML(String(p.id))}">${escapeHTML(p.title)}</option>`).join('');

        if (rec) {
            document.getElementById('accountingModalTitle').textContent = 'تعديل السجل المالي';
            document.getElementById('accId').value = rec.id;
            select.value = rec.project_id ? String(rec.project_id) : '';
            document.getElementById('accProjectName').value = rec.project_name || '';
            document.getElementById('accClientName').value = rec.client_name || '';
            document.getElementById('accCurrency').value = rec.currency || 'USD';
            document.getElementById('accAgreed').value = rec.agreed_price;
            document.getElementById('accCollected').value = rec.collected_amount;
            document.getElementById('accExpenses').value = rec.expenses_amount;
            document.getElementById('accNotes').value = rec.notes || '';
        } else {
            document.getElementById('accountingModalTitle').textContent = 'إضافة حساب موقع / مشروع';
            document.getElementById('accId').value = '';
        }
        accountingModal.style.display = 'flex';
    }

    document.getElementById('accProjectSelect')?.addEventListener('change', (e) => {
        const opt = e.target.selectedOptions[0];
        if (e.target.value && opt) {
            document.getElementById('accProjectName').value = opt.textContent;
        }
    });

    document.getElementById('openAddAccountingModal')?.addEventListener('click', () => openAccountingModal(null));
    document.getElementById('closeAccountingModal')?.addEventListener('click', () => { accountingModal.style.display = 'none'; });

    accountingForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('accId').value;
        const payload = {
            project_id: document.getElementById('accProjectSelect').value || null,
            project_name: document.getElementById('accProjectName').value.trim(),
            client_name: document.getElementById('accClientName').value.trim(),
            currency: document.getElementById('accCurrency').value,
            agreed_price: document.getElementById('accAgreed').value,
            collected_amount: document.getElementById('accCollected').value,
            expenses_amount: document.getElementById('accExpenses').value,
            notes: document.getElementById('accNotes').value.trim(),
        };
        try {
            if (id) await updateAccountingRecord(id, payload);
            else await createAccountingRecord(payload);
            accountingModal.style.display = 'none';
            showToast('✅ تم حفظ السجل المالي بنجاح');
            await loadAccounting();
        } catch (err) {
            showToast('❌ ' + err.message, true);
        }
    });

    // ==========================================
    // QUOTATIONS & PRINTABLE PROPOSALS
    // ==========================================
    const quotationsContainer = document.getElementById('quotationsContainer');
    const quotationModal = document.getElementById('quotationModal');
    const quotationForm = document.getElementById('quotationForm');
    let allQuotations = [];

    async function loadQuotations() {
        if (!quotationsContainer) return;
        try {
            allQuotations = await getAdminQuotations();
            renderQuotations();
        } catch {
            quotationsContainer.innerHTML = '<p style="color:var(--text-muted);">جاري تفعيل جدول عروض الأسعار تلقائياً عند إعادة تشغيل السيرفر.</p>';
        }
    }

    function printQuotation(q) {
        const win = window.open('', '_blank', 'width=850,height=900');
        if (!win) return showToast('يرجى السماح بالنوافذ المنبثقة للطباعة', true);
        const rowsHtml = (q.items || []).map((it, idx) => `
            <tr>
                <td style="padding:10px;border-bottom:1px solid #e5e7eb;">${idx + 1}</td>
                <td style="padding:10px;border-bottom:1px solid #e5e7eb;">${escapeHTML(it.title)}</td>
                <td style="padding:10px;border-bottom:1px solid #e5e7eb;">${it.qty || 1}</td>
                <td style="padding:10px;border-bottom:1px solid #e5e7eb;">${it.unit_price} ${escapeHTML(q.currency)}</td>
            </tr>
        `).join('');
        win.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>${escapeHTML(q.quote_number)}</title></head><body style="font-family:Arial,sans-serif;padding:40px;color:#111;max-width:800px;margin:auto;">
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #06c4ce;padding-bottom:16px;">
                <div><h1 style="margin:0;color:#0891b2;">DevNaji</h1><p style="margin:4px 0 0;color:#555;">Software Engineering & Digital Solutions</p></div>
                <div style="text-align:left;"><strong>عرض سعر / Quotation</strong><br>${escapeHTML(q.quote_number)}</div>
            </div>
            <div style="margin:24px 0;background:#f8fafc;padding:16px;border-radius:8px;">
                <p style="margin:4px 0;"><strong>العميل:</strong> ${escapeHTML(q.client_name)} ${q.client_email ? '(' + escapeHTML(q.client_email) + ')' : ''}</p>
                <p style="margin:4px 0;"><strong>المشروع:</strong> ${escapeHTML(q.project_title)}</p>
                ${q.valid_until ? `<p style="margin:4px 0;"><strong>صالح حتى:</strong> ${new Date(q.valid_until).toLocaleDateString('ar-EG')}</p>` : ''}
            </div>
            <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
                <thead><tr style="background:#0891b2;color:#fff;text-align:right;"><th style="padding:10px;">#</th><th style="padding:10px;">البند</th><th style="padding:10px;">الكمية</th><th style="padding:10px;">السعر</th></tr></thead>
                <tbody>${rowsHtml}</tbody>
            </table>
            <div style="text-align:left;font-size:1.1rem;">
                <p>المجموع الفرعي: ${q.subtotal} ${escapeHTML(q.currency)}</p>
                ${q.discount > 0 ? `<p>الخصم: -${q.discount} ${escapeHTML(q.currency)}</p>` : ''}
                <p style="font-size:1.3rem;color:#0891b2;"><strong>الإجمالي النهائي: ${q.total_amount} ${escapeHTML(q.currency)}</strong></p>
            </div>
            ${q.notes ? `<div style="margin-top:24px;padding-top:12px;border-top:1px solid #ddd;"><strong>ملاحظات وشروط:</strong><p style="white-space:pre-line;">${escapeHTML(q.notes)}</p></div>` : ''}
            <script>window.onload=()=>window.print();<\/script>
        </body></html>`);
        win.document.close();
    }

    function renderQuotations() {
        quotationsContainer.innerHTML = '';
        if (!allQuotations.length) {
            quotationsContainer.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:40px;">لا توجد عروض أسعار بعد.</p>';
            return;
        }
        allQuotations.forEach(q => {
            const card = document.createElement('div');
            card.className = 'review-card';
            const cur = escapeHTML(q.currency || 'USD');
            card.innerHTML = `
                <div style="flex:1;">
                    <span class="status-badge status-${q.status === 'accepted' ? 'approved' : 'pending'}">${escapeHTML(q.quote_number)} • ${escapeHTML(q.status)}</span>
                    <h3 style="color:#fff; margin:0 0 4px;">${escapeHTML(q.project_title)} — <span style="color:var(--primary,#06c4ce);">${q.total_amount} ${cur}</span></h3>
                    <p style="color:var(--text-muted); font-size:0.86rem; margin:0 0 6px;">العميل: ${escapeHTML(q.client_name)} ${q.client_email ? '• ' + escapeHTML(q.client_email) : ''}</p>
                    <p style="color:#ccc; font-size:0.86rem; margin:0;">${(q.items || []).map(i => `${escapeHTML(i.title)} (${i.unit_price} ${cur})`).join(' | ')}</p>
                </div>
                <div style="display:flex; flex-direction:column; gap:8px; min-width:145px;">
                    <select class="form-input quote-status-select" data-id="${escapeHTML(String(q.id))}">
                        <option value="draft" ${q.status === 'draft' ? 'selected' : ''}>مسودة</option>
                        <option value="sent" ${q.status === 'sent' ? 'selected' : ''}>مُرسل للعميل</option>
                        <option value="accepted" ${q.status === 'accepted' ? 'selected' : ''}>مقبول (Accepted)</option>
                        <option value="rejected" ${q.status === 'rejected' ? 'selected' : ''}>مرفوض</option>
                    </select>
                    <button class="btn-sm btn-edit print-quote-btn" data-id="${escapeHTML(String(q.id))}"><i class="fa-solid fa-print"></i> طباعة / PDF</button>
                    <button class="btn-sm btn-delete delete-quote-btn" data-id="${escapeHTML(String(q.id))}"><i class="fa-solid fa-trash"></i> حذف</button>
                </div>
            `;
            quotationsContainer.appendChild(card);
        });

        quotationsContainer.querySelectorAll('.print-quote-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const q = allQuotations.find(x => String(x.id) === String(e.currentTarget.getAttribute('data-id')));
                if (q) printQuotation(q);
            });
        });

        quotationsContainer.querySelectorAll('.quote-status-select').forEach(sel => {
            sel.addEventListener('change', async (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                const status = e.currentTarget.value;
                await updateAdminQuotation(id, { status });
                if (status === 'accepted') {
                    const q = allQuotations.find(x => String(x.id) === String(id));
                    if (q && confirm('تم قبول العرض! هل تريد إضافته تلقائياً إلى سجل المحاسبة والأرباح؟')) {
                        await createAccountingRecord({
                            project_name: q.project_title,
                            client_name: q.client_name,
                            currency: q.currency,
                            agreed_price: q.total_amount,
                            collected_amount: 0,
                            expenses_amount: 0,
                            notes: `تم التحويل من عرض السعر ${q.quote_number}`,
                        });
                        await loadAccounting();
                    }
                }
                showToast('✅ تم تحديث حالة عرض السعر');
                await loadQuotations();
            });
        });

        quotationsContainer.querySelectorAll('.delete-quote-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                if (!confirm('حذف عرض السعر؟')) return;
                await deleteAdminQuotation(e.currentTarget.getAttribute('data-id'));
                showToast('تم حذف عرض السعر');
                await loadQuotations();
            });
        });
    }

    document.getElementById('openAddQuotationModal')?.addEventListener('click', () => {
        quotationForm.reset();
        quotationModal.style.display = 'flex';
    });
    document.getElementById('closeQuotationModal')?.addEventListener('click', () => { quotationModal.style.display = 'none'; });

    quotationForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const lines = document.getElementById('qItemsText').value.split('\n').map(l => l.trim()).filter(Boolean);
        const items = lines.map(line => {
            const parts = line.split('|');
            return {
                title: (parts[0] || '').trim(),
                qty: 1,
                unit_price: parseFloat((parts[1] || '0').trim()) || 0,
            };
        }).filter(i => i.title);

        try {
            await createAdminQuotation({
                client_name: document.getElementById('qClientName').value.trim(),
                client_email: document.getElementById('qClientEmail').value.trim(),
                project_title: document.getElementById('qProjectTitle').value.trim(),
                currency: document.getElementById('qCurrency').value,
                discount: parseFloat(document.getElementById('qDiscount').value) || 0,
                valid_until: document.getElementById('qValidUntil').value || null,
                items,
                notes: document.getElementById('qNotes').value.trim(),
            });
            quotationModal.style.display = 'none';
            showToast('✅ تم إنشاء عرض السعر بنجاح');
            await loadQuotations();
        } catch (err) {
            showToast('❌ ' + err.message, true);
        }
    });

    // ==========================================
    // AUDIT LOGS
    // ==========================================
    const auditLogsContainer = document.getElementById('auditLogsContainer');
    async function loadAuditLogs() {
        if (!auditLogsContainer) return;
        try {
            const logs = await getAdminAuditLogs(30);
            if (!logs.length) {
                auditLogsContainer.innerHTML = '<p style="color:var(--text-muted);">لا توجد سجلات بعد.</p>';
                return;
            }
            auditLogsContainer.innerHTML = logs.map(l => `
                <div style="padding:10px 0; border-bottom:1px solid rgba(255,255,255,0.06); display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; font-size:0.88rem;">
                    <span><strong style="color:var(--primary,#06c4ce);">${escapeHTML(l.action)}</strong> — ${escapeHTML(l.entity_type)} ${l.entity_id ? '#' + escapeHTML(String(l.entity_id)) : ''}</span>
                    <span style="color:var(--text-muted);">${escapeHTML(l.user_email || 'system')} • ${escapeHTML(l.ip_address || '')} • ${new Date(l.created_at).toLocaleString('ar-EG')}</span>
                </div>
            `).join('');
        } catch {
            auditLogsContainer.innerHTML = '<p style="color:var(--text-muted);">يتطلب صلاحية المدير لعرض السجلات.</p>';
        }
    }
});

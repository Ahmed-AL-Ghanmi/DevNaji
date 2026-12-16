import { observeAuth, logoutAdmin, getAllReviews, updateReviewStatus, deleteReview, updateReviewTranslations, getProjects, addProject, updateProject, deleteProject, getAdminInquiries, updateInquiryStatus, escapeHTML, sanitizeURL } from './api-client.js';

document.addEventListener('DOMContentLoaded', () => {
    const authOverlay = document.getElementById('authOverlay');
    const logoutBtn = document.getElementById('logoutBtn');
    
    // UI Elements: Tabs
    const navItems = document.querySelectorAll('.nav-item[data-target]');
    const tabContents = document.querySelectorAll('.tab-content');
    
    // UI Elements: Reviews
    const reviewsContainer = document.getElementById('reviewsContainer');
    const filterBtns = document.querySelectorAll('.filter-btn');
    let allReviews = [];
    let currentReviewFilter = 'all';

    // UI Elements: Projects
    const projectsGrid = document.getElementById('projectsGrid');
    const projectModal = document.getElementById('projectModal');
    const projectForm = document.getElementById('projectForm');
    let allProjects = [];

    // --- Authentication ---
    observeAuth((isAuthenticated) => {
        if (isAuthenticated) {
            authOverlay.style.display = 'none';
            initDashboard();
        } else {
            window.location.href = 'login.html';
        }
    });

    logoutBtn.addEventListener('click', () => {
        logoutAdmin();
    });

    function initDashboard() {
        loadReviews();
        loadProjects();
        loadInquiries();
    }

    function updateDashboardStats() {
        // Projects Stats
        document.getElementById('statTotalProjects').textContent = allProjects.length;
        const webProjects = allProjects.filter(p => p.category && p.category.toLowerCase().includes('web')).length;
        document.getElementById('statWebProjects').textContent = webProjects;

        // Reviews Stats
        const pendingReviews = allReviews.filter(r => r.status === 'pending').length;
        const approvedReviews = allReviews.filter(r => r.status === 'approved').length;
        document.getElementById('statPendingReviews').textContent = pendingReviews;
        document.getElementById('statApprovedReviews').textContent = approvedReviews;
    }

    // --- Navigation ---
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            navItems.forEach(n => n.classList.remove('active'));
            tabContents.forEach(t => t.classList.remove('active'));
            
            e.currentTarget.classList.add('active');
            const targetId = e.currentTarget.getAttribute('data-target');
            document.getElementById(targetId).classList.add('active');
        });
    });

    // ==========================================
    // REVIEWS MANAGEMENT
    // ==========================================
    
    async function loadReviews() {
        try {
            allReviews = await getAllReviews();
            allReviews.sort((a, b) => new Date(b.date) - new Date(a.date));
            renderReviews();
            updateDashboardStats();
        } catch (error) {
            console.error("Failed to load reviews:", error);
            reviewsContainer.innerHTML = `<p style="text-align:center; color:#ff5f56;">خطأ في جلب بيانات التقييمات.</p>`;
        }
    }

    const statusMap = {
        'pending': { label: 'قيد المراجعة', class: 'status-pending' },
        'approved': { label: 'معتمد', class: 'status-approved' },
        'hidden': { label: 'مخفي', class: 'status-hidden' }
    };

    function renderReviews() {
        reviewsContainer.innerHTML = '';
        const filtered = allReviews.filter(r => currentReviewFilter === 'all' ? true : r.status === currentReviewFilter);

        if (filtered.length === 0) {
            reviewsContainer.innerHTML = `<p style="text-align: center; color: var(--text-muted); padding: 50px;">لا توجد تقييمات.</p>`;
            return;
        }

        filtered.forEach(review => {
            const rawDate = review.date || review.created_at;
            const dateStr = rawDate ? new Date(rawDate).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
            const safeRating = Math.min(5, Math.max(0, parseInt(review.rating, 10) || 0));
            let starsHtml = '';
            for(let i=0; i<safeRating; i++) starsHtml += '★';
            for(let i=safeRating; i<5; i++) starsHtml += '☆';

            const statusInfo = statusMap[review.status] || statusMap['pending'];
            const safeId = escapeHTML(review.id);
            const safeName = escapeHTML(review.name);
            const safeComment = escapeHTML(review.comment);

            const card = document.createElement('div');
            card.className = 'review-card';
            card.innerHTML = `
                <div style="flex:1;">
                    <span class="status-badge ${statusInfo.class}">${statusInfo.label}</span>
                    <h3 style="color:#fff; margin-bottom:5px;">${safeName}</h3>
                    <div style="color:#FFD700; margin-bottom:10px;">${starsHtml}</div>
                    <p style="color:var(--text-muted); font-size:0.95rem; line-height:1.5;">${safeComment}</p>
                    <span style="display:block; font-size:0.8rem; color:#666; margin-top:10px;">${escapeHTML(dateStr)}</span>
                </div>
                <div style="display:flex; flex-direction:column; gap:8px; min-width:130px;">
                    ${review.status !== 'approved' ? `<button class="btn-sm btn-approve" data-id="${safeId}" data-action="approve"><i class="fa-solid fa-check"></i> اعتماد</button>` : ''}
                    ${review.status !== 'hidden' ? `<button class="btn-sm" style="background:#6c757d;" data-id="${safeId}" data-action="hide"><i class="fa-solid fa-eye-slash"></i> إخفاء</button>` : ''}
                    <button class="btn-sm" style="background:#17a2b8;" data-id="${safeId}" data-action="translate"><i class="fa-solid fa-language"></i> ترجمة</button>
                    <button class="btn-sm btn-delete" data-id="${safeId}" data-action="delete"><i class="fa-solid fa-trash"></i> حذف</button>
                </div>
            `;
            reviewsContainer.appendChild(card);
        });

        document.querySelectorAll('#reviewsContainer button').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                const action = e.currentTarget.getAttribute('data-action');
                
                try {
                    const originalHtml = e.currentTarget.innerHTML;
                    e.currentTarget.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
                    
                    if (action === 'approve') {
                        await updateReviewStatus(id, 'approved');
                        await loadReviews();
                    }
                    else if (action === 'hide') {
                        await updateReviewStatus(id, 'hidden');
                        await loadReviews();
                    }
                    else if (action === 'delete') {
                        if(confirm('هل أنت متأكد من الحذف؟')) {
                            await deleteReview(id);
                            await loadReviews();
                        }
                        else { e.currentTarget.innerHTML = originalHtml; return; }
                    }
                    else if (action === 'translate') {
                        e.currentTarget.innerHTML = originalHtml; // Reset button text
                        const reviewToTranslate = allReviews.find(r => r.id === id);
                        if(reviewToTranslate) openTranslateModal(reviewToTranslate);
                    }
                } catch (error) { alert('حدث خطأ: ' + error.message); }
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

    // --- Review Translation Modal Logic ---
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

    if(closeReviewTranslateModalBtn) {
        closeReviewTranslateModalBtn.addEventListener('click', () => {
            reviewTranslateModal.style.display = 'none';
        });
    }

    if(reviewTranslateForm) {
        reviewTranslateForm.addEventListener('submit', async (e) => {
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
                    comment_tr: document.getElementById('translateCommentTr').value
                };
                
                // Clean up empty fields
                Object.keys(translations).forEach(k => {
                    if(!translations[k]) delete translations[k];
                });
                
                await updateReviewTranslations(id, translations);
                
                reviewTranslateModal.style.display = 'none';
                await loadReviews(); // Refresh the list to get new data
            } catch(error) {
                console.error("Error updating translations", error);
                alert("حدث خطأ أثناء حفظ الترجمة");
            } finally {
                btn.innerHTML = originalHtml;
                btn.disabled = false;
            }
        });
    }

    // ==========================================
    // PROJECTS MANAGEMENT
    // ==========================================
    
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
                if (!exists) {
                    merged.push({ ...localP, isLocalOnly: true });
                }
            });

            allProjects = merged;
            renderProjects();
            updateDashboardStats();
        } catch (error) {
            console.error("Failed to load projects:", error);
            projectsGrid.innerHTML = `<p style="color:#ff5f56;">خطأ في جلب المشاريع.</p>`;
        }
    }

    function renderProjects() {
        projectsGrid.innerHTML = '';
        if(allProjects.length === 0) {
            projectsGrid.innerHTML = '<p style="color:var(--text-muted); grid-column: 1/-1;">لا توجد مشاريع مضافة بعد.</p>';
            return;
        }

        allProjects.forEach(project => {
            const safeId = escapeHTML(String(project.id));
            const safeTitle = escapeHTML(project.title);
            const safeCat = escapeHTML(project.category || 'عام');
            const safeImage = escapeHTML(sanitizeURL(project.image, 'images/logo.png'));
            const safeTech = Array.isArray(project.technologies)
                ? project.technologies.map(t => escapeHTML(t)).join(', ')
                : '';
            const localBadge = project.isLocalOnly
                ? '<span style="font-size:0.75rem; background:rgba(255,193,7,0.2); color:#ffc107; padding:2px 8px; border-radius:10px; margin-right:6px;">محلي</span>'
                : '';

            const card = document.createElement('div');
            card.className = 'project-card';
            card.innerHTML = `
                <img src="${safeImage}" class="project-img" alt="${safeTitle}">
                <div class="project-info">
                    <div class="project-cat">${safeCat} ${localBadge}</div>
                    <h3 style="color:#fff; margin-bottom:10px;">${safeTitle}</h3>
                    <p style="color:var(--text-muted); font-size:0.9rem;">${safeTech}</p>
                </div>
                <div class="project-actions">
                    <button class="btn-sm btn-edit edit-project-btn" data-id="${safeId}" style="flex:1;"><i class="fa-solid fa-pen"></i> تعديل</button>
                    ${project.isLocalOnly ? '' : `<button class="btn-sm btn-delete delete-project-btn" data-id="${safeId}" style="flex:1;"><i class="fa-solid fa-trash"></i> حذف</button>`}
                </div>
            `;
            projectsGrid.appendChild(card);
        });

        document.querySelectorAll('.edit-project-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                const project = allProjects.find(p => String(p.id) === String(id));
                if(project) openProjectModal(project);
            });
        });

        document.querySelectorAll('.delete-project-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                if(confirm('تحذير: سيتم حذف هذا المشروع نهائياً. هل أنت متأكد؟')) {
                    try {
                        const originalHtml = e.currentTarget.innerHTML;
                        e.currentTarget.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
                        await deleteProject(id);
                        await loadProjects();
                    } catch(err) { alert('خطأ في الحذف: ' + err.message); }
                }
            });
        });
    }

    // Modal Handling
    document.getElementById('openAddProjectModal').addEventListener('click', () => {
        openProjectModal(null);
    });

    document.getElementById('closeProjectModal').addEventListener('click', () => {
        projectModal.style.display = 'none';
    });

    function openProjectModal(project = null) {
        projectForm.reset();
        document.getElementById('imagePreview').style.display = 'none';
        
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
            document.getElementById('pTech').value = project.technologies ? project.technologies.join(', ') : '';
            document.getElementById('pDescAr').value = project.description || '';
            document.getElementById('pDescEn').value = project.description_en || '';
            document.getElementById('pDescTr').value = project.description_tr || '';
            
            if(project.image) {
                document.getElementById('pImageUrl').value = project.image;
                const imgPreview = document.querySelector('#imagePreview img');
                imgPreview.src = sanitizeURL(project.image, 'images/logo.png');
                document.getElementById('imagePreview').style.display = 'block';
            }
        } else {
            document.getElementById('projectModalTitle').textContent = 'إضافة مشروع جديد';
            document.getElementById('projectId').value = '';
            document.getElementById('pType').value = '';
            document.getElementById('pDescTr').value = '';
            document.getElementById('pImageUrl').value = '';
        }
        
        projectModal.style.display = 'flex';
    }

    // Dynamic Image Preview when typing URL
    document.getElementById('pImageUrl').addEventListener('input', (e) => {
        const url = e.target.value;
        const preview = document.getElementById('imagePreview');
        const img = preview.querySelector('img');
        if (url) {
            img.src = url;
            preview.style.display = 'block';
        } else {
            preview.style.display = 'none';
        }
    });

    // Form Submit (Add / Edit)
    projectForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('saveProjectBtn');
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الحفظ...';
        submitBtn.disabled = true;

        try {
            const id = document.getElementById('projectId').value;
            const imageUrl = document.getElementById('pImageUrl').value;

            const projectData = {
                title: document.getElementById('pTitleAr').value.trim(),
                title_en: document.getElementById('pTitleEn').value.trim(),
                title_tr: document.getElementById('pTitleTr').value.trim(),
                link: sanitizeURL(document.getElementById('pLink').value, '#'),
                year: document.getElementById('pYear').value.trim(),
                type: document.getElementById('pType').value.trim(),
                category: document.getElementById('pCategory').value.trim(),
                technologies: document.getElementById('pTech').value.split(',').map(t => t.trim()).filter(t => t),
                description: document.getElementById('pDescAr').value.trim(),
                description_en: document.getElementById('pDescEn').value.trim(),
                description_tr: document.getElementById('pDescTr').value.trim(),
                image: sanitizeURL(imageUrl, 'images/logo.png')
            };

            if (id) {
                await updateProject(id, projectData);
            } else {
                await addProject(projectData);
            }

            projectModal.style.display = 'none';
            await loadProjects();
            
        } catch (error) {
            console.error("Save error:", error);
            alert("حدث خطأ أثناء حفظ المشروع.");
        } finally {
            submitBtn.innerHTML = originalText;
            submitBtn.disabled = false;
        }
    });

    // Migration Logic
    const migrateBtn = document.getElementById('migrateProjectsBtn');
    if (migrateBtn) {
        migrateBtn.addEventListener('click', async () => {
            if (!window.portfolioProjects || window.portfolioProjects.length === 0) {
                alert('لا توجد مشاريع قديمة لاستيرادها، أو لم يتم تحميل ملف projects.js.');
                return;
            }
            if (!confirm('هل تريد فعلاً استيراد ' + window.portfolioProjects.length + ' مشروع إلى قاعدة البيانات؟ (ستظهر المشاريع المكررة إذا قمت بذلك مسبقاً)')) {
                return;
            }
            
            const originalText = migrateBtn.innerHTML;
            migrateBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الاستيراد...';
            migrateBtn.disabled = true;
            
            try {
                let count = 0;
                for (const p of window.portfolioProjects) {
                    await addProject({
                        title: p.title || '',
                        title_en: p.title_en || '',
                        title_tr: p.title_tr || '',
                        description: p.description || '',
                        description_en: p.description_en || '',
                        description_tr: p.description_tr || '',
                        category: p.category || '',
                        year: p.year || '',
                        type: p.type || '',
                        image: p.image || '',
                        technologies: p.technologies || [],
                        link: p.link || ''
                    });
                    count++;
                }
                alert('تم استيراد ' + count + ' مشروع بنجاح!');
                await loadProjects();
            } catch (err) {
                console.error("Migration error:", err);
                alert("حدث خطأ أثناء الاستيراد.");
            } finally {
                migrateBtn.innerHTML = originalText;
                migrateBtn.disabled = false;
            }
        });
    }

    // ==========================================
    // INQUIRIES MANAGEMENT
    // ==========================================
    const inquiriesContainer = document.getElementById('inquiriesContainer');

    async function loadInquiries() {
        if (!inquiriesContainer) return;
        try {
            const inquiries = await getAdminInquiries();
            renderInquiries(inquiries);
        } catch (err) {
            inquiriesContainer.innerHTML = `<p style="color:#ff5f56;">خطأ في جلب طلبات العملاء.</p>`;
        }
    }

    function renderInquiries(inquiries) {
        if (!inquiriesContainer) return;
        inquiriesContainer.innerHTML = '';
        if (!inquiries || inquiries.length === 0) {
            inquiriesContainer.innerHTML = `<p style="text-align:center; color:var(--text-muted); padding:40px;">لا توجد طلبات حالياً.</p>`;
            return;
        }
        inquiries.forEach(inq => {
            const card = document.createElement('div');
            card.className = 'review-card';
            const dateStr = inq.created_at ? new Date(inq.created_at).toLocaleDateString('ar-EG') : '';
            card.innerHTML = `
                <div style="flex:1;">
                    <span class="status-badge status-${inq.status === 'won' ? 'approved' : 'pending'}">${escapeHTML(inq.status)}</span>
                    <span style="font-size:0.8rem; color:var(--primary); margin-right:8px;">${escapeHTML(inq.service)} ${inq.budget ? '• ' + escapeHTML(inq.budget) : ''}</span>
                    <h3 style="color:#fff; margin-bottom:4px;">${escapeHTML(inq.name)} ${inq.company ? `(${escapeHTML(inq.company)})` : ''}</h3>
                    <p style="color:var(--text-muted); font-size:0.85rem; margin-bottom:8px;">${escapeHTML(inq.email)} ${inq.phone ? '• ' + escapeHTML(inq.phone) : ''} • ${escapeHTML(dateStr)}</p>
                    <p style="color:#ddd; font-size:0.92rem; white-space:pre-line;">${escapeHTML(inq.message)}</p>
                </div>
                <div style="display:flex; flex-direction:column; gap:6px; min-width:130px;">
                    <select class="form-input inquiry-status-select" data-id="${escapeHTML(String(inq.id))}">
                        <option value="new" ${inq.status === 'new' ? 'selected' : ''}>جديد (new)</option>
                        <option value="contacted" ${inq.status === 'contacted' ? 'selected' : ''}>تم التواصل</option>
                        <option value="quoted" ${inq.status === 'quoted' ? 'selected' : ''}>تم إرسال عرض</option>
                        <option value="won" ${inq.status === 'won' ? 'selected' : ''}>مكتمل / مقبول</option>
                        <option value="closed" ${inq.status === 'closed' ? 'selected' : ''}>مغلق</option>
                    </select>
                </div>
            `;
            inquiriesContainer.appendChild(card);
        });

        document.querySelectorAll('.inquiry-status-select').forEach(sel => {
            sel.addEventListener('change', async (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                const status = e.currentTarget.value;
                try {
                    await updateInquiryStatus(id, status);
                } catch (err) {
                    alert('خطأ في تحديث حالة الطلب: ' + err.message);
                }
            });
        });
    }

});

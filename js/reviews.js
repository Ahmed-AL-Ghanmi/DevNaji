import { addReview, getApprovedReviews } from './api-client.js?v=37.0';

document.addEventListener('DOMContentLoaded', async () => {
    // Modal Elements
    const reviewModal = document.getElementById('reviewModal');
    const openReviewBtn = document.getElementById('openReviewBtn');
    const closeReviewBtn = document.getElementById('closeReviewBtn');
    const reviewForm = document.getElementById('reviewForm');
    
    // Star Rating Elements
    const starBtns = document.querySelectorAll('.star-btn');
    const ratingInput = document.getElementById('reviewRating');

    // Testimonial Display Elements
    const dynamicReviewBox = document.getElementById('dynamicReviewBox');
    const displayComment = document.getElementById('displayReviewComment');
    const displayName = document.getElementById('displayReviewName');
    const displayStars = document.getElementById('displayReviewStars');
    const reviewDots = document.getElementById('reviewDots');
    
    // --- Modal Logic ---
    if (openReviewBtn && reviewModal && closeReviewBtn) {
        openReviewBtn.addEventListener('click', () => {
            reviewModal.style.display = 'flex';
            setTimeout(() => {
                reviewModal.style.opacity = '1';
                reviewModal.style.visibility = 'visible';
            }, 10);
        });

        closeReviewBtn.addEventListener('click', () => {
            reviewModal.style.opacity = '0';
            reviewModal.style.visibility = 'hidden';
            setTimeout(() => {
                reviewModal.style.display = 'none';
            }, 300);
        });
    }

    // --- Star Rating Logic ---
    starBtns.forEach(star => {
        star.addEventListener('click', (e) => {
            const ratingValue = parseInt(e.currentTarget.getAttribute('data-rating'), 10);
            ratingInput.value = ratingValue;
            
            starBtns.forEach(s => {
                if (parseInt(s.getAttribute('data-rating'), 10) <= ratingValue) {
                    s.style.color = '#FFD700'; // Gold
                } else {
                    s.style.color = '#555'; // Gray
                }
            });
        });
    });

    // --- Form Submission Logic ---
    if (reviewForm) {
        reviewForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = document.getElementById('submitReviewBtn');
            const originalText = submitBtn.innerHTML;
            
            const name = document.getElementById('reviewName').value;
            const rating = parseInt(document.getElementById('reviewRating').value);
            const comment = document.getElementById('reviewComment').value;

            if (rating === 0) {
                alert('يرجى تحديد تقييم بالنجوم أولاً');
                return;
            }

            try {
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الإرسال...';
                submitBtn.disabled = true;

                await addReview(name, rating, comment);
                
                alert('شكراً لك! تم إرسال تقييمك للمراجعة وسوف يظهر قريباً.');
                
                reviewForm.reset();
                ratingInput.value = "0";
                starBtns.forEach(s => s.style.color = '#555');
                
                closeReviewBtn.click();
            } catch (error) {
                console.error("Error submitting review: ", error);
                alert('حدث خطأ أثناء إرسال التقييم، يرجى المحاولة لاحقاً.');
            } finally {
                submitBtn.innerHTML = originalText;
                submitBtn.disabled = false;
            }
        });
    }

    // --- Fetch & Display Dynamic Testimonials ---
    let reviews = [];
    let currentReviewIndex = 0;

    const setupDots = () => {
        if(!reviewDots) return;
        reviewDots.innerHTML = '';
        reviews.forEach((_, index) => {
            const dot = document.createElement('div');
            dot.style.width = '10px';
            dot.style.height = '10px';
            dot.style.borderRadius = '50%';
            dot.style.background = 'rgba(255,255,255,0.2)';
            dot.style.cursor = 'pointer';
            dot.style.transition = '0.3s';
            dot.addEventListener('click', () => {
                currentReviewIndex = index;
                renderReview(true);
            });
            reviewDots.appendChild(dot);
        });
    };

    const updateDots = () => {
        if(!reviewDots) return;
        Array.from(reviewDots.children).forEach((dot, index) => {
            if(index === currentReviewIndex) {
                dot.style.background = 'var(--primary)';
                dot.style.transform = 'scale(1.3)';
            } else {
                dot.style.background = 'rgba(255,255,255,0.2)';
                dot.style.transform = 'scale(1)';
            }
        });
    };

    let reviewInterval;

    const renderReview = (manual = false, direction = 'none') => {
        if (reviews.length === 0 || !dynamicReviewBox) return;
        
        if (manual) {
            clearInterval(reviewInterval);
            reviewInterval = setInterval(() => {
                currentReviewIndex = (currentReviewIndex + 1) % reviews.length;
                renderReview(false);
            }, 6000);
        }

        const r = reviews[currentReviewIndex];
        
        // Fade out
        dynamicReviewBox.style.opacity = 0;
        if(direction === 'left') dynamicReviewBox.style.transform = 'translateX(-30px)';
        else if(direction === 'right') dynamicReviewBox.style.transform = 'translateX(30px)';
        else dynamicReviewBox.style.transform = 'translateY(10px)';
        
        setTimeout(() => {
            // Update content based on language
            const lang = document.documentElement.lang || 'ar';
            const localizedComment = r['comment_' + lang] || r.comment;
            const localizedName = r['name_' + lang] || r.name;

            displayComment.textContent = `"${localizedComment}"`;
            
            let starsHtml = '';
            for(let i=0; i<r.rating; i++) starsHtml += '★';
            displayStars.textContent = starsHtml;
            
            displayName.textContent = localizedName;
            updateDots();
            
            // Fade in
            dynamicReviewBox.style.opacity = 1;
            dynamicReviewBox.style.transform = 'translate(0, 0)';
            
        }, 400); // Wait for fade out
    };

    // --- Swipe & Drag Logic ---
    let touchStartX = 0;
    let touchEndX = 0;

    const handleSwipe = () => {
        const threshold = 50;
        if (touchEndX < touchStartX - threshold) {
            // Swiped left -> Next
            currentReviewIndex = (currentReviewIndex + 1) % reviews.length;
            renderReview(true, 'left');
        } else if (touchEndX > touchStartX + threshold) {
            // Swiped right -> Previous
            currentReviewIndex = (currentReviewIndex - 1 + reviews.length) % reviews.length;
            renderReview(true, 'right');
        }
    };

    if (dynamicReviewBox) {
        // Touch events for mobile
        dynamicReviewBox.addEventListener('touchstart', e => {
            touchStartX = e.changedTouches[0].screenX;
        }, {passive: true});

        dynamicReviewBox.addEventListener('touchend', e => {
            touchEndX = e.changedTouches[0].screenX;
            handleSwipe();
        }, {passive: true});
        
        // Mouse events for desktop
        let isDragging = false;
        dynamicReviewBox.addEventListener('mousedown', e => {
            isDragging = true;
            touchStartX = e.clientX;
            dynamicReviewBox.style.cursor = 'grabbing';
        });
        dynamicReviewBox.addEventListener('mouseup', e => {
            if(isDragging) {
                touchEndX = e.clientX;
                isDragging = false;
                dynamicReviewBox.style.cursor = 'default';
                handleSwipe();
            }
        });
        dynamicReviewBox.addEventListener('mouseleave', () => {
            if(isDragging) {
                isDragging = false;
                dynamicReviewBox.style.cursor = 'default';
            }
        });
    }

    try {
        reviews = await getApprovedReviews();
        
        // Add a default review if none are approved yet
        if (reviews.length === 0) {
            reviews = [{
                rating: 0,
                comment: "لا يوجد تعليقات للآن، كن أول من يقيمنا!",
                comment_en: "No reviews yet, be the first to review us!",
                comment_tr: "Henüz yorum yok, ilk değerlendiren siz olun!",
                name: "الزوار",
                name_en: "Visitors",
                name_tr: "Ziyaretçiler"
            }];
        }
        
        setupDots();
        renderReview(true); // Initial render sets up manual interval

    } catch(err) {
        console.error("Failed to fetch reviews", err);
    }
});

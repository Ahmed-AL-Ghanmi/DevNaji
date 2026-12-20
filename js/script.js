document.addEventListener('DOMContentLoaded', () => {

    /* --- V13 Cinema Code Preloader (Real 3D Logo + SVG Laser Mask + Plasma Canvas) --- */
    const preloader = document.querySelector('.preloader');
    const preloaderCanvas = document.getElementById('preloaderCanvas');
    let preloaderClosed = false;
    let preloaderRaf = null;

    const hidePreloader = () => {
        if (preloaderClosed || !preloader) return;
        preloaderClosed = true;
        if (preloaderRaf) cancelAnimationFrame(preloaderRaf);
        document.documentElement.style.overflow = '';
        preloader.classList.add('fade-out');
        setTimeout(() => { preloader.style.display = 'none'; }, 680);
    };

    if (preloader) {
        document.documentElement.style.overflow = 'hidden';

        const logoSvg = document.getElementById('preloaderLogoSvg');
        const maskStem = document.getElementById('dnMaskStem');
        const maskD = document.getElementById('dnMaskD');
        const maskN = document.getElementById('dnMaskN');
        const maskFull = document.getElementById('dnMaskFull');
        const trace1 = document.getElementById('dnLaserTrace1');
        const trace2 = document.getElementById('dnLaserTrace2');
        const logoReflect = preloader.querySelector('.preloader-logo-reflection');
        const brandText = document.getElementById('preloaderBrandText');
        const brandReflect = document.getElementById('preloaderBrandReflect');
        const laserBeam = document.getElementById('preloaderLaserBeam');
        const progressFill = document.getElementById('preloaderProgressFill');

        const prepPath = (el) => {
            if (!el || typeof el.getTotalLength !== 'function') return 0;
            const len = el.getTotalLength();
            el.style.strokeDasharray = `${len}`;
            el.style.strokeDashoffset = `${len}`;
            return len;
        };

        const lenStem = prepPath(maskStem);
        const lenD = prepPath(maskD);
        const lenN = prepPath(maskN);
        const lenT1 = prepPath(trace1);
        const lenT2 = prepPath(trace2);

        const ctx = preloaderCanvas && preloaderCanvas.getContext ? preloaderCanvas.getContext('2d') : null;
        let vw = window.innerWidth;
        let vh = window.innerHeight;
        if (ctx) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            preloaderCanvas.width = Math.floor(vw * dpr);
            preloaderCanvas.height = Math.floor(vh * dpr);
            ctx.scale(dpr, dpr);
        }

        const ambient = Array.from({ length: 34 }, () => ({
            x: Math.random() * vw,
            y: Math.random() * vh,
            r: 0.9 + Math.random() * 2.2,
            a: 0.14 + Math.random() * 0.42,
            vy: -0.18 - Math.random() * 0.28
        }));
        const liveSparks = [];
        const spawnSpark = (x, y, count = 3) => {
            for (let i = 0; i < count; i++) {
                if (liveSparks.length > 130) liveSparks.shift();
                const ang = Math.random() * Math.PI * 2;
                const spd = 0.7 + Math.random() * 3.2;
                liveSparks.push({
                    x,
                    y,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd - 0.35,
                    r: 1.1 + Math.random() * 2.2,
                    life: 1,
                    decay: 0.022 + Math.random() * 0.025
                });
            }
        };

        const svgToScreen = (pt) => {
            if (!logoSvg || !pt) return { x: vw / 2, y: vh / 2 - 40 };
            const rect = logoSvg.getBoundingClientRect();
            return {
                x: rect.left + (pt.x / 260) * rect.width,
                y: rect.top + (pt.y / 164) * rect.height
            };
        };

        const easeOutCubic = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
        const start = performance.now();
        const totalMs = 3350;

        // Allow quick skip after 0.9s if user taps/clicks
        preloader.addEventListener('click', () => {
            if (performance.now() - start > 900) hidePreloader();
        });

        const animatePreloader = (now) => {
            if (preloaderClosed) return;
            const elapsed = now - start;
            const t = Math.min(elapsed / totalMs, 1);

            if (progressFill) {
                progressFill.style.width = `${Math.min(100, easeOutCubic(t * 1.06) * 100).toFixed(1)}%`;
            }

            const svgRect = logoSvg ? logoSvg.getBoundingClientRect() : { left: vw / 2 - 100, top: vh / 2 - 110, width: 200, height: 126 };
            const cx = svgRect.left + svgRect.width / 2;
            const cy = svgRect.top + svgRect.height / 2;
            const floorY = svgRect.top + svgRect.height + 16;

            if (ctx) {
                ctx.clearRect(0, 0, vw, vh);

                // Subtle 3D perspective floor grid
                ctx.save();
                ctx.strokeStyle = 'rgba(0, 242, 254, 0.045)';
                ctx.lineWidth = 1;
                for (let row = 0; row < 9; row++) {
                    const fy = floorY + row * row * 2.6;
                    if (fy > vh) break;
                    ctx.beginPath();
                    ctx.moveTo(0, fy);
                    ctx.lineTo(vw, fy);
                    ctx.stroke();
                }
                ctx.restore();

                // Ambient bokeh particles
                ambient.forEach((p) => {
                    p.y += p.vy;
                    if (p.y < -8) p.y = vh + 8;
                    ctx.fillStyle = `rgba(76, 227, 232, ${p.a})`;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                    ctx.fill();
                });

                // Phase 1 (0.0 -> 0.34): Braided cyan energy ribbons rush in from left & right
                if (t < 0.36) {
                    const rp = Math.min(t / 0.28, 1);
                    const rAlpha = t < 0.24 ? 1 : Math.max(0, 1 - (t - 0.24) / 0.12);
                    [-1, 1].forEach((side) => {
                        const sx = side < 0 ? -50 : vw + 50;
                        const tx = side < 0 ? svgRect.left + 12 : svgRect.left + svgRect.width - 12;
                        const ty = side < 0 ? svgRect.top + 22 : svgRect.top + svgRect.height - 20;
                        [0, 1].forEach((strand) => {
                            ctx.save();
                            ctx.globalCompositeOperation = 'lighter';
                            ctx.beginPath();
                            const steps = 28;
                            const head = Math.max(2, Math.floor(steps * rp));
                            for (let s = 0; s <= head; s++) {
                                const u = s / steps;
                                const px = sx + (tx - sx) * u;
                                const py = cy + (ty - cy) * u + Math.sin(u * Math.PI * 2.5 + strand * 2.2) * 26 * (1 - u);
                                if (s === 0) ctx.moveTo(px, py);
                                else ctx.lineTo(px, py);
                            }
                            ctx.strokeStyle = `rgba(0, 242, 254, ${0.58 * rAlpha})`;
                            ctx.lineWidth = strand === 0 ? 5.5 : 3.2;
                            ctx.shadowColor = '#00f2fe';
                            ctx.shadowBlur = 20;
                            ctx.stroke();
                            ctx.strokeStyle = `rgba(235, 255, 255, ${0.78 * rAlpha})`;
                            ctx.lineWidth = 1.4;
                            ctx.stroke();
                            ctx.restore();
                        });
                    });
                }
            }

            // Phase 2 (0.12 -> 0.56): SVG Laser Mask progressively forges the real 3D DN Logo
            const dProg = easeOutCubic((t - 0.11) / 0.24);
            const stemProg = easeOutCubic((t - 0.16) / 0.18);
            const nProg = easeOutCubic((t - 0.24) / 0.28);

            if (maskD && lenD) maskD.style.strokeDashoffset = `${lenD * (1 - dProg)}`;
            if (maskStem && lenStem) maskStem.style.strokeDashoffset = `${lenStem * (1 - stemProg)}`;
            if (maskN && lenN) maskN.style.strokeDashoffset = `${lenN * (1 - nProg)}`;

            const traceAlpha = t < 0.11 ? 0 : (t < 0.48 ? 0.95 : Math.max(0, 0.95 * (1 - (t - 0.48) / 0.14)));
            if (trace1 && lenT1) {
                trace1.style.opacity = `${traceAlpha}`;
                trace1.style.strokeDashoffset = `${lenT1 * (1 - dProg)}`;
                if (ctx && dProg > 0.02 && dProg < 0.98) {
                    const tip1 = svgToScreen(trace1.getPointAtLength(lenT1 * dProg));
                    spawnSpark(tip1.x, tip1.y, 3);
                }
            }
            if (trace2 && lenT2) {
                trace2.style.opacity = `${traceAlpha}`;
                trace2.style.strokeDashoffset = `${lenT2 * (1 - nProg)}`;
                if (ctx && nProg > 0.02 && nProg < 0.99) {
                    const tip2 = svgToScreen(trace2.getPointAtLength(lenT2 * nProg));
                    spawnSpark(tip2.x, tip2.y, 4);
                }
            }

            if (maskFull) {
                const fullOp = t < 0.46 ? 0 : Math.min(1, (t - 0.46) / 0.1);
                maskFull.setAttribute('opacity', `${fullOp}`);
            }
            if (logoReflect && t > 0.45) {
                logoReflect.classList.add('visible');
            }

            // Phase 3 (0.44 -> 0.80): 3D Concentric Floor Plasma Rings beneath DN Logo
            if (ctx && t > 0.44 && t < 0.84) {
                const rt = (t - 0.44) / 0.4;
                [0, 0.18].forEach((delay) => {
                    const rp = Math.max(0, Math.min((rt - delay) / 0.82, 1));
                    if (rp <= 0) return;
                    const rx = 45 + rp * Math.min(210, vw * 0.34);
                    const ry = rx * 0.21;
                    const ra = Math.sin(rp * Math.PI) * 0.72;
                    ctx.save();
                    ctx.strokeStyle = `rgba(0, 242, 254, ${ra})`;
                    ctx.lineWidth = 2.2;
                    ctx.shadowColor = '#00f2fe';
                    ctx.shadowBlur = 16;
                    ctx.beginPath();
                    ctx.ellipse(cx, floorY, rx, ry, 0, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                });
            }

            // Phase 4 (0.52 -> 0.82): Laser Beam sweeps across DevNaji text + floor reflection
            if (brandText) {
                const bp = easeOutCubic((t - 0.52) / 0.27);
                const clipRight = (100 - bp * 100).toFixed(1);
                brandText.style.clipPath = `inset(0 ${clipRight}% 0 0)`;
                if (brandReflect) {
                    brandReflect.style.clipPath = `inset(0 ${clipRight}% 0 0)`;
                }
                if (laserBeam) {
                    if (t >= 0.52 && t <= 0.81) {
                        const bRect = brandText.getBoundingClientRect();
                        laserBeam.style.opacity = `${Math.sin(((t - 0.52) / 0.29) * Math.PI).toFixed(2)}`;
                        laserBeam.style.left = `${(bp * 100).toFixed(1)}%`;
                        if (ctx && bRect.width > 0) {
                            spawnSpark(bRect.left + bRect.width * bp, bRect.top + bRect.height * 0.52, 3);
                        }
                    } else {
                        laserBeam.style.opacity = '0';
                    }
                }
            }

            // Update & render live plasma sparks
            if (ctx && liveSparks.length) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                for (let i = liveSparks.length - 1; i >= 0; i--) {
                    const sp = liveSparks[i];
                    sp.x += sp.vx;
                    sp.y += sp.vy;
                    sp.vy += 0.04;
                    sp.life -= sp.decay;
                    if (sp.life <= 0) {
                        liveSparks.splice(i, 1);
                        continue;
                    }
                    ctx.fillStyle = `rgba(155, 250, 255, ${sp.life})`;
                    ctx.beginPath();
                    ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            if (t < 1) {
                preloaderRaf = requestAnimationFrame(animatePreloader);
            } else {
                hidePreloader();
            }
        };

        preloaderRaf = requestAnimationFrame(animatePreloader);
        setTimeout(hidePreloader, 3900);
    }

    /* --- V16 Hamburger Menu logic --- */
    const hamburger = document.querySelector('.hamburger');
    const navLinks = document.querySelector('.nav-links');
    if (hamburger && navLinks) {
        hamburger.addEventListener('click', () => {
            hamburger.classList.toggle('active');
            navLinks.classList.toggle('active');
        });
        document.querySelectorAll('.nav-link').forEach(n => n.addEventListener('click', () => {
            hamburger.classList.remove('active');
            navLinks.classList.remove('active');
        }));
    }

    /* --- V27 i18n Multi-Language Logic --- */
    const urlLang = (new URLSearchParams(window.location.search).get('lang') || '').toLowerCase();
    let currentLang = ['ar', 'en', 'tr'].includes(urlLang)
        ? urlLang
        : (localStorage.getItem('selectedLang') || localStorage.getItem('devnaji_lang'));
    if (!currentLang) {
        const userLang = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
        if (userLang.startsWith('ar')) currentLang = 'ar';
        else if (userLang.startsWith('tr')) currentLang = 'tr';
        else currentLang = 'en';
    }
    const langBtns = document.querySelectorAll('.lang-btn');
    
    // Typewriter state (Hoisted for setLanguage)
    let textIndex = 0;
    let charIndex = 0;
    let isDeleting = false;
    let textArray = [];

    function setLanguage(lang) {
        currentLang = lang;
        localStorage.setItem('selectedLang', lang);
        localStorage.setItem('devnaji_lang', lang);
        
        // Update HTML attributes
        document.documentElement.lang = lang;
        document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
        
        // Update All Buttons UI
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-lang') === lang);
        });
        const activeLangText = document.getElementById('activeLangText');
        if (activeLangText) activeLangText.textContent = lang.toUpperCase();

        // Update Static Text
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            if (window.translations[lang][key]) {
                el.innerHTML = window.translations[lang][key];
            }
        });

        // Update Placeholders
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            if (window.translations[lang][key]) {
                el.placeholder = window.translations[lang][key];
            }
        });

        // Reset Typewriter
        textIndex = 0;
        charIndex = 0;
        isDeleting = false;
        // Update the global textArray if needed
        if (window.translations && window.translations[lang]) {
            textArray = window.translations[lang].typed_texts;
        }

        // Re-align Filter Indicator after text change
        // Re-align Filter Indicator after text change
        setTimeout(() => {
            if (window.updateIndicator) {
                const activeFilter = document.querySelector('.filter-btn.active');
                if (activeFilter) window.updateIndicator(activeFilter);
            }
        }, 300);
    }

    document.querySelectorAll('.lang-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const lang = btn.getAttribute('data-lang');
            setLanguage(lang);
            // Refresh projects with correct language if applicable
            if (typeof loadProjects === 'function') loadProjects();
        });
    });

    // Initial load will be called at the bottom

    // Lang Dropdown Toggle
    const langDropdown = document.getElementById('langDropdown');
    const langDropdownActive = document.getElementById('langDropdownActive');
    if (langDropdown && langDropdownActive) {
        langDropdownActive.addEventListener('click', (e) => {
            langDropdown.classList.toggle('open');
            e.stopPropagation();
        });
        document.addEventListener('click', () => {
            langDropdown.classList.remove('open');
        });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                langDropdown.classList.remove('open');
            });
        });
    }

    // Mobile Social FAB Toggle
    const socialFab = document.querySelector('.social-fab-wrap');
    if (socialFab) {
        const fabBtn = socialFab.querySelector('.social-fab-btn');
        fabBtn.addEventListener('click', (e) => {
            socialFab.classList.toggle('open');
            fabBtn.classList.toggle('active');
            e.stopPropagation();
        });
        
        document.addEventListener('click', () => {
            socialFab.classList.remove('open');
            fabBtn.classList.remove('active');
        });
    }

    const header = document.querySelector('header');
    const progressBar = document.querySelector('.top-scroll-progress');
    const scrollTopBtn = document.getElementById('scrollTopBtn');
    const scrollRingFill = document.getElementById('scrollRingFill');
    const mobileBottomNav = document.querySelector('.mobile-bottom-nav');

    window.addEventListener('scroll', () => {
        const scrollY = window.scrollY;
        
        // Header
        if (header) {
            if (scrollY > 50) header.classList.add('scrolled');
            else header.classList.remove('scrolled');
        }

        // Progress bar
        const totalHeight = document.body.scrollHeight - window.innerHeight;
        const progress = totalHeight > 0 ? (scrollY / totalHeight) * 100 : 0;
        if (progressBar) progressBar.style.width = scrollY > 0 ? `${progress}%` : '0';

        // Mobile Bottom Nav — Active section highlight on scroll
        if (window.innerWidth <= 768) {
            const sections = ['home', 'bento-master', 'process', 'services', 'portfolio', 'contact'];
            const navItems = document.querySelectorAll('.bottom-nav-item');
            let currentSection = 'home';
            for (const id of sections) {
                const el = document.getElementById(id);
                if (el && el.getBoundingClientRect().top <= 150) currentSection = id;
            }
            navItems.forEach(item => {
                item.classList.toggle('active', item.getAttribute('data-section') === currentSection);
            });
        }

        // Portfolio horizontal scroll progress bar
        const grid = document.getElementById('portfolio-grid-container');
        const pBar = document.querySelector('.portfolio-progress-bar');
        if (grid && pBar) {
            const maxScroll = grid.scrollWidth - grid.clientWidth;
            const pct = maxScroll > 0 ? (grid.scrollLeft / maxScroll) * 100 : 0;
            pBar.style.width = pct + '%';
        }


        // Scroll to top button circle progress
        if (scrollTopBtn && scrollRingFill) {
            if (scrollY > 300) {
                scrollTopBtn.classList.add('visible');
                // The new SVG has a dasharray of 150.8
                const offset = 150.8 - (progress / 100) * 150.8;
                scrollRingFill.style.strokeDashoffset = offset;
            } else {
                scrollTopBtn.classList.remove('visible');
            }
        }
    });

    /* --- Custom Cursor --- */
    const cursorDot = document.querySelector('.cursor-dot');
    const cursorOutline = document.querySelector('.cursor-outline');
    if (cursorDot && cursorOutline && window.matchMedia('(min-width: 1025px)').matches) {
        let cursorX = 0, cursorY = 0;
        let isCursorMoving = false;
        window.addEventListener('mousemove', (e) => {
            cursorX = e.clientX;
            cursorY = e.clientY;
            if (!isCursorMoving) {
                requestAnimationFrame(() => {
                    cursorDot.style.left = `${cursorX}px`;
                    cursorDot.style.top = `${cursorY}px`;
                    // Subtle delay
                    setTimeout(() => {
                        cursorOutline.style.left = `${cursorX}px`;
                        cursorOutline.style.top = `${cursorY}px`;
                    }, 50);
                    isCursorMoving = false;
                });
                isCursorMoving = true;
            }
        });

        const hoverElements = document.querySelectorAll('a, button, .magnetic-item, .filter-btn');
        hoverElements.forEach(el => {
            el.addEventListener('mouseenter', () => cursorOutline.classList.add('hovering'));
            el.addEventListener('mouseleave', () => cursorOutline.classList.remove('hovering'));
        });
        
        // Global Magnetic Button Physics
        const magneticElements = document.querySelectorAll('.magnetic-item');
        magneticElements.forEach(item => {
            let isMagneticMoving = false;
            let magX = 0, magY = 0;
            item.addEventListener('mousemove', (e) => {
                const rect = item.getBoundingClientRect();
                magX = e.clientX - rect.left - rect.width / 2;
                magY = e.clientY - rect.top - rect.height / 2;
                if (!isMagneticMoving) {
                    requestAnimationFrame(() => {
                        // Add physical spring damping
                        item.style.transform = `translate(${magX * 0.4}px, ${magY * 0.4}px) scale(1.05)`;
                        item.style.willChange = 'transform';
                        isMagneticMoving = false;
                    });
                    isMagneticMoving = true;
                }
            });
            item.addEventListener('mouseleave', () => {
                item.style.transform = `translate(0px, 0px) scale(1)`;
                item.style.willChange = 'auto';
            });
        });
    }

    /* --- V21 Glass IDE Tabs Logic --- */
    const ideTabs = document.querySelectorAll('.ide-tab');
    const codeBlocks = document.querySelectorAll('.code-block');
    ideTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            ideTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            
            const targetFile = tab.getAttribute('data-file');
            codeBlocks.forEach(block => {
                if(block.id === `code-${targetFile}`) {
                    block.style.display = 'block';
                    block.classList.add('active');
                } else {
                    block.style.display = 'none';
                    block.classList.remove('active');
                }
            });
        });
    });

    /* --- V7 Apple-Style Staggered Blur Reveals --- */
    const revealElements = document.querySelectorAll('.reveal, .stagger-reveal');
    const revealOptions = { threshold: 0.15, rootMargin: "0px 0px -50px 0px" };
    const revealOnScroll = new IntersectionObserver(function(entries, observer) {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('active');
            observer.unobserve(entry.target);
        });
    }, revealOptions);

    revealElements.forEach(el => revealOnScroll.observe(el));

    /* --- Dynamic Typed Text --- */
    const typedTarget = document.querySelector('.typed-text');
    // textArray, textIndex, charIndex, isDeleting are now declared at the top

    function typeText() {
        if (!typedTarget) return;
        const currentText = textArray[textIndex];
        
        if (isDeleting) {
            typedTarget.innerHTML = currentText.substring(0, charIndex - 1);
            charIndex--;
        } else {
            typedTarget.innerHTML = currentText.substring(0, charIndex + 1);
            charIndex++;
        }
        
        let typeSpeed = isDeleting ? 50 : 100;
        
        if (!isDeleting && charIndex === currentText.length) {
            typeSpeed = 2000;
            isDeleting = true;
        } else if (isDeleting && charIndex === 0) {
            isDeleting = false;
            textIndex = (textIndex + 1) % textArray.length;
            typeSpeed = 500;
        }
        setTimeout(typeText, typeSpeed);
    }
    if (typedTarget) setTimeout(typeText, 1000);

    /* --- V5 Infinite Tech Slider (Clone for loop) --- */
    const techTrack = document.querySelector('.tech-slide-track');
    if (techTrack) {
        const clone = techTrack.innerHTML;
        techTrack.innerHTML += clone;
    }

    /* --- V19 Dynamic Projects & V20 Horizontal Slider Logic --- */
    const filterBtns = document.querySelectorAll('.filter-btn');
    const filterIndicator = document.querySelector('.filter-indicator');
    const gridContainer = document.getElementById('portfolio-grid-container');
    const loadingState = document.getElementById('portfolio-loading');
    const errorState = document.getElementById('portfolio-error');
    
    const searchInput = document.getElementById('projectSearch');
    const projectCounter = document.getElementById('projectCounter');
    let allProjects = [];
    let mixItems = [];
    let currentFilter = 'all';
    let searchQuery = '';

    window.updateIndicator = function(btn) {
        if(!filterIndicator || !btn) return;
        filterIndicator.style.width = `${btn.offsetWidth}px`;
        filterIndicator.style.left = `${btn.offsetLeft}px`;
    }

    function escapeHTML(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function sanitizeURL(url, fallback = '#') {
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
        } catch (e) {
            return fallback;
        }
        return fallback;
    }

    function renderProjects() {
        if (!gridContainer) return;
        gridContainer.innerHTML = '';
        
        allProjects.forEach((proj, idx) => {
            const techs = Array.isArray(proj.technologies) ? proj.technologies : [];
            const techHTML = techs.map(t => `<span>${escapeHTML(t)}</span>`).join('');
            const title = escapeHTML(proj['title_' + currentLang] || proj.title);
            const desc = escapeHTML(proj['description_' + currentLang] || proj.description);
            const safeCat = escapeHTML(proj.category || '');
            const safeYear = escapeHTML(proj.year || '');
            const safeType = escapeHTML(proj.type || 'Web Platform');
            const safeImg = escapeHTML(sanitizeURL(proj.image, 'images/logo.png'));
            const safeLink = escapeHTML(sanitizeURL(proj.link, '#'));
            const linkAttrs = safeLink !== '#' ? 'target="_blank" rel="noopener noreferrer"' : '';

            const cardHTML = `
                <div class="project-bento-card mix-item glass-card tilt-card" data-category="${safeCat}" data-project-index="${idx}">
                    <div class="project-img">
                        <img class="img-bg" src="${safeImg}" alt="${title}" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;display:block;">
                        <div class="project-overlay"><a href="${safeLink}" ${linkAttrs} aria-label="${title}" class="circle-btn magnetic-item"><i class="fa-solid fa-arrow-left"></i></a></div>
                    </div>
                    <div class="project-info">
                        <div class="project-meta en-font">
                            <span>${safeYear}</span> <span class="dot">•</span> <span>${safeType}</span>
                        </div>
                        <h3 class="project-title">${title}</h3>
                        <p class="project-desc">${desc}</p>
                        <div class="project-tech">${techHTML}</div>
                    </div>
                </div>
            `;
            gridContainer.insertAdjacentHTML('beforeend', cardHTML);
        });

        gridContainer.querySelectorAll('.project-bento-card').forEach(card => {
            card.addEventListener('click', (e) => {
                if (e.target.closest('a.circle-btn')) return;
                const idx = parseInt(card.getAttribute('data-project-index'), 10);
                if (!Number.isNaN(idx) && allProjects[idx] && typeof window.openProjectModal === 'function') {
                    window.openProjectModal(allProjects[idx]);
                }
            });
        });
        
        mixItems = document.querySelectorAll('.mix-item');
        
        // Restrict VanillaTilt to Hero IDE card only to avoid heavy GPU/mouse listeners on 20+ cards
        if (typeof VanillaTilt !== 'undefined' && window.matchMedia('(min-width: 769px)').matches) {
            const heroTilt = document.querySelectorAll(".hero-graphic-side .tilt-card");
            if (heroTilt.length) {
                VanillaTilt.init(heroTilt, { max: 4, speed: 400, glare: true, "max-glare": 0.1 });
            }
        }
        
        if (window.matchMedia('(min-width: 1025px)').matches) {
            const newMagnets = gridContainer.querySelectorAll('.magnetic-item');
            newMagnets.forEach(item => {
                item.addEventListener('mousemove', (e) => {
                    const rect = item.getBoundingClientRect();
                    const x = e.clientX - rect.left - rect.width / 2;
                    const y = e.clientY - rect.top - rect.height / 2;
                    item.style.transform = `translate(${x * 0.4}px, ${y * 0.4}px) scale(1.05)`;
                });
                item.addEventListener('mouseleave', () => {
                    item.style.transform = `translate(0px, 0px) scale(1)`;
                });
            });
            // Re-bind cursor listeners to dynamic items
            newMagnets.forEach(el => {
                el.addEventListener('mouseenter', () => cursorOutline?.classList.add('hovering'));
                el.addEventListener('mouseleave', () => cursorOutline?.classList.remove('hovering'));
            });
        }
        
        applyFilter();
    }

    function applyFilter() {
        const query = searchQuery.toLowerCase().trim();
        let visibleCount = 0;
        let staggerDelay = 0;

        mixItems.forEach((item) => {
            const category = item.getAttribute('data-category') || '';
            const title = item.querySelector('.project-title')?.textContent.toLowerCase() || '';
            const desc = item.querySelector('.project-desc')?.textContent.toLowerCase() || '';
            const tech = item.querySelector('.project-tech')?.textContent.toLowerCase() || '';

            const matchesCategory = currentFilter === 'all' || category.includes(currentFilter);
            const matchesSearch = query === '' || 
                                title.includes(query) || 
                                desc.includes(query) || 
                                tech.includes(query);

            const isVisible = matchesCategory && matchesSearch;

            if (isVisible) {
                visibleCount++;
                item.style.display = 'flex';
                // Reset for stagger
                item.classList.remove('visible');
                setTimeout(() => {
                    item.classList.add('visible');
                }, staggerDelay);
                staggerDelay += 80; // Add 80ms delay for each card
            } else {
                item.classList.remove('visible');
                setTimeout(() => {
                    item.style.display = 'none';
                }, 300);
            }
        });

        // Update Counter
        if (projectCounter) {
            projectCounter.textContent = visibleCount;
        }

        // Toggle Empty State
        let noResultsMsg = document.getElementById('no-results-msg');
        if (visibleCount === 0) {
            if (!noResultsMsg) {
                gridContainer.insertAdjacentHTML('afterend', `
                    <div id="no-results-msg" class="reveal blur-reveal text-center" style="padding: 100px 20px; width: 100%; grid-column: 1/-1;">
                        <div class="empty-icon-wrap" style="margin-bottom: 30px; opacity: 0.15;">
                            <i class="fa-solid fa-wand-magic-sparkles" style="font-size: 4rem; color: var(--primary);"></i>
                        </div>
                        <h3 data-i18n="no_results" style="color: var(--text-muted); font-size: 1.2rem;">${window.translations[currentLang].no_results}</h3>
                    </div>
                `);
            }
        } else if (noResultsMsg) {
            noResultsMsg.remove();
        }
    }

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value;
            applyFilter();
        });
    }

    function loadProjects() {
        if (!gridContainer || !loadingState || !errorState) return;
        if (typeof window.portfolioProjects !== 'undefined') {
            allProjects = window.portfolioProjects;
            loadingState.style.display = 'none';
            renderProjects();
        } else {
            console.error('Failed to load projects: window.portfolioProjects is not defined.');
            loadingState.style.display = 'none';
            errorState.style.display = 'block';
        }
    }

    const initFilter = () => {
        const activeFilter = document.querySelector('.filter-btn.active');
        if(activeFilter) window.updateIndicator(activeFilter);
        applyFilter();
    };

    // --- Final Initialization ---
    setLanguage(currentLang);
    window.loadProjects = loadProjects; // Expose for lang switch
    loadProjects();
    window.addEventListener('resize', initFilter);
    setTimeout(initFilter, 500); // Guard for late layout

    /* Native CSS scroll-behavior: smooth is used instead of continuous Lenis RAF loop */

    /* --- V28 Mouse Drag to Scroll (Desktop) --- */
    let isDown = false;
    let startX;
    let scrollLeft;
    let walkVal = 0;

    if (gridContainer && window.matchMedia('(min-width: 1025px)').matches) {
        gridContainer.addEventListener('mousedown', (e) => {
            isDown = true;
            gridContainer.classList.add('grabbing');
            startX = e.pageX - gridContainer.offsetLeft;
            scrollLeft = gridContainer.scrollLeft;
            walkVal = 0;
        });

        gridContainer.addEventListener('mouseleave', () => {
            isDown = false;
            gridContainer.classList.remove('grabbing');
        });

        gridContainer.addEventListener('mouseup', () => {
            isDown = false;
            gridContainer.classList.remove('grabbing');
        });

        gridContainer.addEventListener('mousemove', (e) => {
            if (!isDown) return;
            e.preventDefault();
            const x = e.pageX - gridContainer.offsetLeft;
            walkVal = (x - startX) * 2; // Scroll speed multiplier
            gridContainer.scrollLeft = scrollLeft - walkVal;
        });
        
        // Prevent click if we dragged
        gridContainer.addEventListener('click', (e) => {
            if (Math.abs(walkVal) > 10) {
                e.preventDefault();
                e.stopPropagation();
            }
        }, true);
    }

    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            window.updateIndicator(btn);
            currentFilter = btn.getAttribute('data-filter');
            applyFilter();
        });
    });

    // Portfolio horizontal scroll → progress bar
    if (gridContainer) {
        gridContainer.addEventListener('scroll', () => {
            const pBar = document.querySelector('.portfolio-progress-bar');
            if (!pBar) return;
            const maxScroll = gridContainer.scrollWidth - gridContainer.clientWidth;
            const pct = maxScroll > 0 ? (gridContainer.scrollLeft / maxScroll) * 100 : 0;
            pBar.style.width = pct + '%';
        });
    }

    // ── Social Action Sheet Swipe to Dismiss ──
    const actionSheet = document.getElementById('socialActionSheet');
    const sheetContent = actionSheet ? actionSheet.querySelector('.sheet-content') : null;
    if (actionSheet && sheetContent) {
        let startY = 0;
        let currentY = 0;
        let isDragging = false;

        sheetContent.addEventListener('touchstart', (e) => {
            startY = e.touches[0].clientY;
            isDragging = true;
            sheetContent.style.transition = 'none'; // remove animation for smooth drag
        }, { passive: true });

        sheetContent.addEventListener('touchmove', (e) => {
            if (!isDragging) return;
            currentY = e.touches[0].clientY;
            const deltaY = currentY - startY;

            // Only allow dragging downwards
            if (deltaY > 0) {
                sheetContent.style.transform = `translateY(${deltaY}px)`;
            }
        }, { passive: true });

        sheetContent.addEventListener('touchend', (e) => {
            if (!isDragging) return;
            isDragging = false;
            sheetContent.style.transition = ''; // restore CSS transition

            const deltaY = currentY - startY;
            // If swiped down more than 80px, dismiss
            if (deltaY > 80) {
                actionSheet.classList.remove('active');
            }
            // Reset transform so CSS takes over (either closing or snapping back)
            sheetContent.style.transform = '';
            currentY = startY; // reset
        });

        // Add swipe support to the overlay too
        const overlay = actionSheet.querySelector('.sheet-overlay');
        if(overlay) {
            overlay.addEventListener('click', () => {
                actionSheet.classList.remove('active');
            });
        }
    }

});

/**
 * Global Contact Form Handler — v5 (Web3Forms + WhatsApp)
 * ═══════════════════════════════════════════════════════
 * ✅ إعداد سريع — خطوة واحدة فقط!
 *    1. اذهب إلى: https://web3forms.com
 *    2. أدخل إيميلك hello@devnaji.com واضغط "Create Access Key"
 *    3. ستصلك رسالة تأكيد — انقر "Confirm" فيها
 *    4. انسخ الـ Access Key وضعه أدناه في WEB3FORMS_KEY
 *
 *  💡 مجاني حتى 250 رسالة/شهر | لا حساب | لا إعداد معقد
 * ═══════════════════════════════════════════════════════
 */

// ─── ضع مفتاحك هنا (خطوة واحدة فقط) ───────────────────
const WEB3FORMS_KEY   = '477c15ca-fe8b-4efe-a5ee-f531c0171185'; // ✅ Web3Forms Active
// ────────────────────────────────────────────────────────
const WHATSAPP_NUMBER = '905355255446';
const CONTACT_EMAIL   = 'hello@devnaji.com';

window.handleContactForm = function(e) {
    e.preventDefault();

    // Honeypot anti-spam check
    const honeypot = (document.getElementById('form-website')?.value || '').trim();
    if (honeypot) {
        document.getElementById('contactForm').reset();
        return;
    }

    const name     = document.getElementById('form-name').value.trim();
    const email    = document.getElementById('form-email').value.trim();
    const phone    = (document.getElementById('form-phone')?.value || '').trim();
    const company  = (document.getElementById('form-company')?.value || '').trim();
    const type     = document.getElementById('form-type').value;
    const budget   = (document.getElementById('form-budget')?.value || '').trim();
    const timeline = (document.getElementById('form-timeline')?.value || '').trim();
    const prefLang = (document.getElementById('form-lang')?.value || '').trim();
    const msg      = document.getElementById('form-msg').value.trim();
    const method   = document.querySelector('input[name="contact_method"]:checked').value;

    const lang = localStorage.getItem('selectedLang') || 'ar';
    const t = (window.translations && window.translations[lang]) || {};

    // --- Validation ---
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!name)                  return alert(t.error_name  || 'يرجى إدخال الاسم');
    if (!emailRegex.test(email)) return alert(t.error_email || 'يرجى إدخال بريد صحيح');
    if (!msg)                   return alert(t.error_msg   || 'يرجى كتابة رسالتك');

    // --- Button Loading State ---
    const btn = document.getElementById('submitBtn');
    const originalHTML = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';

    const done = () => { btn.disabled = false; btn.innerHTML = originalHTML; };

    const showSuccess = () => {
        document.getElementById('successTitle').textContent     = t.success_title || 'تم الإرسال بنجاح! ✅';
        document.getElementById('successDesc').textContent      = t.success_desc  || 'شكراً لك، سيتم التواصل معك قريباً.';
        document.getElementById('successCloseText').textContent = t.success_close || 'حسناً، شكراً!';
        const modal = document.getElementById('successModal');
        modal.style.display = 'flex';
        setTimeout(() => modal.classList.add('visible'), 10);
        document.getElementById('contactForm').reset();
        done();
    };

    // ── WhatsApp ──────────────────────────────────────────
    if (method === 'whatsapp') {
        const phoneInfo = phone ? `\n• الهاتف: ${phone}` : '';
        const waText = `*[ DevNaji — طلب جديد ]*\n────────────────\n• الاسم: ${name}\n• البريد: ${email}${phoneInfo}\n• النوع: ${type}\n────────────────\n${msg}`.trim();
        const tab = window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waText)}`, '_blank');
        if (tab) tab.focus();
        showSuccess();
        return;
    }

    // ── Email via Web3Forms ────────────────────────────────
    if (WEB3FORMS_KEY === 'YOUR_ACCESS_KEY_HERE') {
        // لم يُضبط المفتاح بعد — افتح تطبيق الإيميل كبديل مؤقت
        const subject = encodeURIComponent(`[ DevNaji ] طلب مشروع من ${name}`);
        const body    = encodeURIComponent(`الاسم: ${name}\nالبريد: ${email}\nالهاتف: ${phone || '—'}\nنوع المشروع: ${type}\n\n${msg}`);
        window.open(`mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`, '_blank');
        showSuccess();
        return;
    }

    const apiBase = (window.DEVNAJI_API_BASE || '/api/v1');
    fetch(`${apiBase}/inquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
            name,
            email,
            phone: phone || null,
            company: company || null,
            service: type,
            budget: budget || null,
            timeline: timeline || null,
            preferred_language: prefLang || lang,
            preferred_method: method,
            message: msg,
            source: 'quotation_form',
        })
    })
    .then(res => res.json().then(data => ({ ok: res.ok, data })))
    .then(({ ok, data }) => {
        if (ok && data.success) {
            showSuccess();
            return;
        }
        throw new Error(data.error || 'Backend unavailable');
    })
    .catch(() => {
        // Fallback: Web3Forms if backend is not running in static preview
        if (WEB3FORMS_KEY === 'YOUR_ACCESS_KEY_HERE') {
            const subject = encodeURIComponent(`[ DevNaji ] طلب مشروع من ${name}`);
            const body    = encodeURIComponent(`الاسم: ${name}\nالبريد: ${email}\nالهاتف: ${phone || '—'}\nنوع المشروع: ${type}\n\n${msg}`);
            window.open(`mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`, '_blank');
            showSuccess();
            return;
        }
        fetch('https://api.web3forms.com/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
                access_key:   WEB3FORMS_KEY,
                name:         name,
                email:        email,
                phone:        phone || '—',
                project_type: type,
                message:      msg,
                subject:      `[ DevNaji ] طلب مشروع جديد — ${type} — من ${name}`,
                from_name:    'DevNaji Portfolio',
                redirect:     false,
            })
        })
        .then(res => res.json())
        .then(data => {
            if (data.success) showSuccess();
            else throw new Error(data.message || 'فشل الإرسال');
        })
        .catch(() => {
            const subject = encodeURIComponent(`[ DevNaji ] طلب مشروع من ${name}`);
            const body    = encodeURIComponent(`الاسم: ${name}\nالبريد: ${email}\nالهاتف: ${phone || '—'}\nنوع المشروع: ${type}\n\n${msg}`);
            window.open(`mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`, '_blank');
            showSuccess();
        });
    });
};


/** Close the success modal */
window.closeSuccessModal = function() {
    const modal = document.getElementById('successModal');
    modal.classList.remove('visible');
    setTimeout(() => modal.style.display = 'none', 400);
};

// Close modal when clicking the dark overlay
document.addEventListener('DOMContentLoaded', () => {
    const overlay = document.getElementById('successModal');
    if (overlay) {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) window.closeSuccessModal();
        });
    }

    /* --- Animated Numbers Logic --- */
    const counters = document.querySelectorAll('.counter');
    const speed = 200; // The lower the slower

    const animateCounters = (entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const counter = entry.target;
                const updateCount = () => {
                    const target = +counter.getAttribute('data-target');
                    const count = +counter.innerText;
                    const inc = target / speed;

                    if (count < target) {
                        counter.innerText = Math.ceil(count + inc);
                        setTimeout(updateCount, 15);
                    } else {
                        counter.innerText = target;
                    }
                };
                updateCount();
                observer.unobserve(counter);
            }
        });
    };

    const counterObserver = new IntersectionObserver(animateCounters, {
        threshold: 0.5
    });

    counters.forEach(counter => {
        counterObserver.observe(counter);
    });

    /* --- Service CTA -> Pre-select Service in Quotation Form --- */
    document.querySelectorAll('.service-cta[data-service]').forEach(cta => {
        cta.addEventListener('click', () => {
            const serviceVal = cta.getAttribute('data-service');
            const selectEl = document.getElementById('form-type');
            if (selectEl && serviceVal) {
                selectEl.value = serviceVal;
            }
        });
    });

    /* --- WebMCP Tools Registration (In-Browser Agent Support) --- */
    if (typeof navigator !== 'undefined' && navigator.modelContext && typeof navigator.modelContext.registerTool === 'function') {
        try {
            navigator.modelContext.registerTool({
                name: 'list_projects',
                description: 'List or search DevNaji software engineering portfolio projects.',
                inputSchema: {
                    type: 'object',
                    properties: {
                        category: { type: 'string', description: 'Optional filter: all, web, app, sys' },
                        query: { type: 'string', description: 'Optional search keyword' }
                    }
                },
                execute: async ({ category = 'all', query = '' } = {}) => {
                    const list = Array.isArray(window.portfolioProjects) ? window.portfolioProjects : [];
                    const q = String(query || '').toLowerCase();
                    const filtered = list.filter(p => {
                        const catOk = category === 'all' || (p.category || '').includes(category);
                        const qOk = !q || `${p.title} ${p.title_en} ${p.description_en}`.toLowerCase().includes(q);
                        return catOk && qOk;
                    });
                    return { content: [{ type: 'text', text: JSON.stringify(filtered) }] };
                }
            });

            navigator.modelContext.registerTool({
                name: 'request_quotation',
                description: 'Submit a structured project quotation request to DevNaji.',
                inputSchema: {
                    type: 'object',
                    required: ['name', 'email', 'service', 'message'],
                    properties: {
                        name: { type: 'string' },
                        email: { type: 'string' },
                        phone: { type: 'string' },
                        company: { type: 'string' },
                        service: { type: 'string' },
                        budget: { type: 'string' },
                        message: { type: 'string' }
                    }
                },
                execute: async (input) => {
                    const apiBase = (window.DEVNAJI_API_BASE || '/api/v1');
                    const res = await fetch(`${apiBase}/inquiries`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ ...input, source: 'quotation_form' })
                    });
                    const data = await res.json();
                    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
                }
            });
        } catch {
            // Ignore if browser modelContext throws
        }
    }

    /* --- Spotlight Hover Effect for Glass Cards --- */
    const glassCards = document.querySelectorAll('.glass-card');
    glassCards.forEach(card => {
        card.addEventListener('mousemove', e => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            card.style.setProperty('--mouse-x', `${x}px`);
            card.style.setProperty('--mouse-y', `${y}px`);
        });
    });

    /* --- Project Case-Study Modal --- */
    const projModal = document.getElementById('projectDetailModal');
    const closeProjModalBtn = document.getElementById('closeProjectModalBtn');
    const projModalSimilarBtn = document.getElementById('projModalSimilarBtn');
    let activeModalProject = null;

    function closeProjectModal() {
        if (!projModal) return;
        projModal.classList.remove('active');
        projModal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    window.openProjectModal = function (proj) {
        if (!projModal || !proj) return;
        activeModalProject = proj;
        const lang = localStorage.getItem('devnaji_lang') || document.documentElement.lang || 'ar';
        const titleEl = document.getElementById('projModalTitle');
        const descEl = document.getElementById('projModalDesc');
        const imgEl = document.getElementById('projModalImg');
        const yearEl = document.getElementById('projModalYear');
        const typeEl = document.getElementById('projModalType');
        const techEl = document.getElementById('projModalTech');
        const visitBtn = document.getElementById('projModalVisitBtn');

        const title = proj['title_' + lang] || proj.title || '';
        const desc = proj['description_' + lang] || proj.description || '';
        if (titleEl) titleEl.textContent = title;
        if (descEl) descEl.textContent = desc;
        if (yearEl) yearEl.textContent = proj.year || '2025';
        if (typeEl) typeEl.textContent = proj.type || 'Web Platform';
        if (imgEl) {
            imgEl.src = sanitizeURL(proj.image, 'images/logo.png');
            imgEl.alt = title;
        }
        if (techEl) {
            const techs = Array.isArray(proj.technologies) ? proj.technologies : [];
            techEl.innerHTML = techs.map(t => `<span>${escapeHTML(t)}</span>`).join('');
        }
        if (visitBtn) {
            const safeLink = sanitizeURL(proj.link, '#');
            if (safeLink === '#') {
                visitBtn.style.display = 'none';
            } else {
                visitBtn.style.display = '';
                visitBtn.href = safeLink;
            }
        }
        projModal.classList.add('active');
        projModal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    };

    if (closeProjModalBtn) closeProjModalBtn.addEventListener('click', closeProjectModal);
    if (projModal) {
        projModal.addEventListener('click', (e) => {
            if (e.target === projModal) closeProjectModal();
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && projModal && projModal.classList.contains('active')) {
            closeProjectModal();
        }
    });
    if (projModalSimilarBtn) {
        projModalSimilarBtn.addEventListener('click', () => {
            const proj = activeModalProject;
            closeProjectModal();
            const contactSec = document.getElementById('contact');
            if (contactSec) contactSec.scrollIntoView({ behavior: 'smooth' });
            const serviceSelect = document.getElementById('form-type');
            if (serviceSelect && proj) {
                const catMap = { web: 'website', app: 'mobile', sys: 'custom_system' };
                const mapped = catMap[proj.category] || 'website';
                if (Array.from(serviceSelect.options).some(o => o.value === mapped)) {
                    serviceSelect.value = mapped;
                }
            }
            const detailsInput = document.getElementById('form-details');
            if (detailsInput && proj) {
                const lang = localStorage.getItem('devnaji_lang') || 'ar';
                const title = proj['title_' + lang] || proj.title || '';
                const prefix = lang === 'en'
                    ? 'I would like to request a project similar to: '
                    : (lang === 'tr' ? 'Şuna benzer bir proje talep ediyorum: ' : 'أرغب في طلب مشروع مشابه لـ: ');
                detailsInput.value = `${prefix}${title}`;
                detailsInput.focus();
            }
        });
    }

    /* --- FAQ Accordion --- */
    document.querySelectorAll('.faq-question').forEach(btn => {
        btn.addEventListener('click', () => {
            const item = btn.closest('.faq-item');
            if (!item) return;
            const isOpen = item.classList.contains('active');
            document.querySelectorAll('.faq-item').forEach(other => {
                other.classList.remove('active');
                const q = other.querySelector('.faq-question');
                if (q) q.setAttribute('aria-expanded', 'false');
            });
            if (!isOpen) {
                item.classList.add('active');
                btn.setAttribute('aria-expanded', 'true');
            }
        });
    });
});


/**
 * DevNaji Legal Pages (Terms & Privacy) — Multilingual Controller (AR / EN / TR)
 * Syncs automatically with main website language (`selectedLang` / `devnaji_lang` / `?lang=`)
 */
(function () {
    const LEGAL_I18N = {
        ar: {
            skip: 'تخطَّ إلى المحتوى',
            lang_label: 'اللغة',
            theme_label: 'الوضع الداكن',
            tabs_label: 'الوثائق القانونية',
            brand_sub: 'هندسة البرمجيات والحلول الرقمية',
            nav_back_home: 'العودة للرئيسية',
            nav_terms: 'شروط الخدمة',
            nav_privacy: 'سياسة الخصوصية',
            nav_contact_cta: 'اطلب عرض سعر',
            badge_legal: 'وثيقة قانونية رسمية',
            updated_label: 'آخر تحديث: ديسمبر 2026',
            jurisdiction_label: 'إسطنبول، تركيا — DevNaji (أحمد الغانمي)',
            footer_rights: 'جميع الحقوق محفوظة لأحمد الغانمي — DevNaji',
            cta_box_title: 'هل لديك استفسار حول مشروعك أو شروط التعاقد؟',
            cta_box_sub: 'تواصل معنا مباشرة عبر البريد الرسمي أو واتساب للحصول على توضيح فوري وعرض سعر مفصل.',
            cta_email_btn: 'مراسلة عبر البريد',
            cta_wa_btn: 'تواصل عبر واتساب',

            // Terms of Service
            terms_meta_title: 'شروط الخدمة | DevNaji — هندسة البرمجيات والحلول الرقمية',
            terms_meta_desc: 'شروط وأحكام استخدام منصة DevNaji والتعاقد على خدمات تطوير المواقع والتطبيقات والأنظمة البرمجية.',
            terms_kicker: '[ TERMS OF SERVICE ]',
            terms_h1: 'شروط <span>الخدمة والتعاقد</span>',
            terms_intro: 'تنظم هذه الوثيقة العلاقة المهنية والقانونية عند تصفحك لمنصة DevNaji (devnaji.com) أو التعاقد معنا لتصميم وتطوير الأنظمة، المواقع، المتاجر الإلكترونية، وتطبيقات الجوال.',
            terms_s1_title: 'نطاق الخدمات الهندسية وعروض الأسعار',
            terms_s1_body: 'تُقدَّم جميع خدمات هندسة البرمجيات، تطوير الويب والتطبيقات، تصميم الأنظمة (ERP/CRM)، وتكامل الذكاء الاصطناعي بناءً على وثيقة عرض سعر مكتوبة أو عقد عمل يحدد المتطلبات الفنية، الجدول الزمني، والتكلفة الإجمالية بوضوح قبل بدء التنفيذ.',
            terms_s2_title: 'مراحل التنفيذ والتسليم والتعديلات',
            terms_s2_body: 'يُنفذ كل مشروع عبر مراحل هندسية واضحة (التحليل، التصميم، التطوير، الاختبار، والإطلاق). يشمل كل عرض سعر جولات مراجعة محددة لضمان مطابقة المخرجات للمواصفات المتفق عليها، وتُحتسب أي إضافات خارج النطاق الأصلي بملحق مستقل بعد موافقة العميل.',
            terms_s3_title: 'المدفوعات والاستضافة وتراخيص الطرف الثالث',
            terms_s3_body: 'تُربط الدفعات المالية بمراحل الإنجاز المتفق عليها في عرض السعر. ما لم يُنص كتابياً على خلاف ذلك، فإن رسوم النطاقات (Domains)، الخوادم السحابية، بوابات الدفع، أو تراخيص واجهات البرمجة الخارجية (APIs) تكون باسم العميل وتحت ملكيته المباشرة.',
            terms_s4_title: 'الملكية الفكرية وملكية الكود المصدري',
            terms_s4_body: 'تنتقل ملكية الكود المصدري والمخرجات المخصصة للعميل فور سداد كامل المستحقات المتفق عليها، مع احتفاظ DevNaji بحق عرض المشروع ضمن معرض الأعمال (Portfolio) ما لم يطلب العميل اتفاقية عدم إفصاح (NDA). تظل هوية ومحتوى منصة devnaji.com محمية بحقوق الملكية الفكرية.',
            terms_s5_title: 'الاستخدام المقبول للمنصة وواجهات الوكلاء (Agents)',
            terms_s5_body: 'يُحظر أي استخدام مسيء للموقع أو إرسال طلبات عشوائية أو محاولة الوصول غير المصرح به إلى لوحة الإدارة أو واجهات البرمجة المحمية. تلتزم عناكب البحث ووكلاء الذكاء الاصطناعي بسياسات robots.txt وإشارات Content-Signal المعلنة.',
            terms_s6_title: 'الضمان والدعم الفني والتواصل',
            terms_s6_body: 'نوفر فترة ضمان فني بعد الإطلاق لمعالجة أي خلل برمجي ضمن النطاق المتفق عليه، مع إمكانية التعاقد على باقات صيانة وتطوير مستمرة. لأي استفسار تعاقدي يسعدنا تواصلك عبر القنوات الرسمية أدناه.',

            // Privacy Policy
            privacy_meta_title: 'سياسة الخصوصية | DevNaji — هندسة البرمجيات والحلول الرقمية',
            privacy_meta_desc: 'سياسة الخصوصية وحماية البيانات لمنصة DevNaji لتطوير البرمجيات والحلول الرقمية (devnaji.com).',
            privacy_kicker: '[ PRIVACY POLICY ]',
            privacy_h1: 'سياسة <span>الخصوصية وحماية البيانات</span>',
            privacy_intro: 'نلتزم في DevNaji بأعلى معايير الأمان والشفافية في حماية بيانات زوارنا وعملائنا. توضح هذه السياسة ماهية البيانات التي نجمعها وكيفية تأمينها ومعالجتها.',
            privacy_s1_title: 'البيانات التي نجمعها',
            privacy_s1_body: 'نجمع فقط البيانات التي تزودنا بها طوعاً عند تعبئة نموذج طلب عرض السعر، نموذج الرسالة السريعة، أو إرسال تقييم، وتشمل: الاسم، البريد الإلكتروني، رقم الهاتف/واتساب، اسم الشركة (اختياري)، وتفاصيل المشروع والميزانية التقديرية.',
            privacy_s2_title: 'أغراض استخدام البيانات ومعالجتها',
            privacy_s2_body: 'تُستخدم بياناتك حصرياً لدراسة طلبك، إعداد عروض الأسعار الفنية والمالية، التواصل معك بشأن مشروعك، وإدارة علاقة العمل. لا نقوم ببيع أو تأجير أو مشاركة بياناتك الشخصية مع أي وسطاء إعلانات أو جهات تسويقية خارجية.',
            privacy_s3_title: 'أمان قواعد البيانات والجلسات وملفات الارتباط',
            privacy_s3_body: 'تُحفظ البيانات في قواعد بيانات MySQL مؤمنة عبر اتصالات مشفرة (HTTPS/TLS) واستعلامات محمية ضد الحقن البرمجي. لا نستخدم ملفات تعريف ارتباط إعلانية لتتبع الزوار؛ وتقتصر الكوكيز الأمنية (HttpOnly, SameSite) وحماية CSRF على جلسات الإدارة المصرح لها وتفضيل اللغة المختارة.',
            privacy_s4_title: 'مدة الاحتفاظ بالبيانات والخدمات المساندة',
            privacy_s4_body: 'نحتفظ بسجلات الاستفسارات والتعاقدات للمدة اللازمة لتقديم الخدمة والوفاء بالالتزامات المهنية والمحاسبية، ويمكن للعميل طلب أرشفتها أو حذفها في أي وقت متى انتفت الحاجة التعاقدية إليها.',
            privacy_s5_title: 'حقوقك القانونية (الوصول، التصحيح، والحذف)',
            privacy_s5_body: 'تماشياً مع مبادئ حماية البيانات العالمية (GDPR / KVKK / PDPL)، يحق لك طلب الاطلاع على بياناتك المسجلة لدينا، تصحيحها، أو طلب حذف استفسارك أو تقييمك المنشور عبر مراسلتنا من نفس بريدك الإلكتروني.',
            privacy_s6_title: 'التواصل الرسمي وطلبات الخصوصية',
            privacy_s6_body: 'لأي طلب يتعلق ببياناتك الشخصية أو استفسار حول ممارسات الأمان والخصوصية في DevNaji، يرجى مراسلتنا مباشرة عبر البريد الرسمي أو واتساب وسيتم الرد عليك خلال 24 ساعة عمل.'
        },
        en: {
            skip: 'Skip to content',
            lang_label: 'Language',
            theme_label: 'Dark mode',
            tabs_label: 'Legal documents',
            brand_sub: 'Software Engineer, Web & Mobile Developer',
            nav_back_home: 'Back to Home',
            nav_terms: 'Terms of Service',
            nav_privacy: 'Privacy Policy',
            nav_contact_cta: 'Request Quotation',
            badge_legal: 'OFFICIAL LEGAL DOCUMENT',
            updated_label: 'Last Updated: December 2026',
            jurisdiction_label: 'Istanbul, Türkiye — DevNaji (Ahmed Al-Ghanmi)',
            footer_rights: 'All rights reserved to Ahmed Al-Ghanmi — DevNaji',
            cta_box_title: 'Have questions about your project or engagement terms?',
            cta_box_sub: 'Reach out directly via official email or WhatsApp for prompt clarification and a tailored technical quotation.',
            cta_email_btn: 'Email Us',
            cta_wa_btn: 'Chat on WhatsApp',

            // Terms of Service
            terms_meta_title: 'Terms of Service | DevNaji — Software Engineer, Web & Mobile Developer',
            terms_meta_desc: 'Terms of Service governing platform access and software engineering engagements with DevNaji (devnaji.com).',
            terms_kicker: '[ TERMS OF SERVICE ]',
            terms_h1: 'Terms of <span>Service & Engagement</span>',
            terms_intro: 'These terms govern your access to the DevNaji platform (devnaji.com) and establish the professional framework for custom software, web, e-commerce, mobile, and AI engineering engagements.',
            terms_s1_title: 'Scope of Engineering Services & Quotations',
            terms_s1_body: 'All software engineering, web and mobile development, ERP/CRM architecture, and AI integration services are scoped through a written quotation or agreement defining technical deliverables, timeline, and investment prior to kickoff.',
            terms_s2_title: 'Execution Milestones, Delivery & Revisions',
            terms_s2_body: 'Projects are delivered across structured engineering milestones (Discovery, UI/UX Architecture, Development, QA Testing, and Deployment). Agreed revision rounds are included per milestone; out-of-scope additions are estimated transparently before implementation.',
            terms_s3_title: 'Payments, Hosting & Third-Party Licenses',
            terms_s3_body: 'Project payments follow the milestone schedule agreed upon in your quotation. Unless explicitly bundled in writing, domain registrations, cloud hosting accounts, payment gateways, and third-party commercial API licenses remain directly registered to the client.',
            terms_s4_title: 'Intellectual Property & Source Code Ownership',
            terms_s4_body: 'Upon full settlement of agreed project fees, ownership of custom client deliverables transfers to the client. DevNaji retains the right to showcase non-confidential work in its portfolio unless covered by a signed NDA. All devnaji.com brand assets remain protected.',
            terms_s5_title: 'Acceptable Platform, API & Agent Use',
            terms_s5_body: 'Automated spam, abusive scraping violating our robots.txt and Content-Signal directives, or unauthorized attempts to probe administrative endpoints are strictly prohibited and logged by our security layer.',
            terms_s6_title: 'Post-Launch Warranty, Support & Contact',
            terms_s6_body: 'We provide post-launch warranty coverage for defects within the agreed scope, alongside optional ongoing maintenance and SLA support plans. For contractual inquiries, contact us through the official channels below.',

            // Privacy Policy
            privacy_meta_title: 'Privacy Policy | DevNaji — Software Engineer, Web & Mobile Developer',
            privacy_meta_desc: 'Privacy Policy and data protection practices for DevNaji Software Engineer, Web & Mobile Developer (devnaji.com).',
            privacy_kicker: '[ PRIVACY POLICY ]',
            privacy_h1: 'Privacy <span>& Data Protection Policy</span>',
            privacy_intro: 'At DevNaji, security and privacy are engineered into every layer of our platform. This policy explains what data we collect, how it is protected, and your rights.',
            privacy_s1_title: 'Information We Collect',
            privacy_s1_body: 'We collect only the information you voluntarily submit through our quotation request form, quick message form, or client review form: your name, email address, phone/WhatsApp number, optional company name, and project specifications.',
            privacy_s2_title: 'How We Use & Process Your Data',
            privacy_s2_body: 'Submitted details are used strictly to evaluate project requirements, prepare technical quotations, communicate regarding your inquiry, and deliver contracted services. We never sell, rent, or trade personal data to advertisers or data brokers.',
            privacy_s3_title: 'Database Security, Sessions & Cookies',
            privacy_s3_body: 'All inquiries are stored in hardened MySQL databases over encrypted HTTPS/TLS connections using parameterized queries. Public visitors are never tracked with advertising cookies; strict HttpOnly/SameSite cookies and CSRF tokens protect authorized admin sessions only.',
            privacy_s4_title: 'Data Retention & Operational Records',
            privacy_s4_body: 'We retain project inquiries and client records only as long as necessary to fulfill business communications, active contracts, and legal obligations, and we honor deletion requests once contractual obligations conclude.',
            privacy_s5_title: 'Your Privacy Rights (GDPR / KVKK / PDPL)',
            privacy_s5_body: 'In alignment with international data protection standards, you have the right to request access to, correction of, or deletion of your submitted inquiry or published review at any time.',
            privacy_s6_title: 'Official Contact & Data Requests',
            privacy_s6_body: 'To exercise your data rights or ask questions regarding our security practices, contact us directly via official email or WhatsApp below. We respond within 24 business hours.'
        },
        tr: {
            skip: 'İçeriğe geç',
            lang_label: 'Dil',
            theme_label: 'Koyu tema',
            tabs_label: 'Yasal belgeler',
            brand_sub: 'Yazılım Mühendisi, Web ve Mobil Geliştirici',
            nav_back_home: 'Ana Sayfaya Dön',
            nav_terms: 'Hizmet Şartları',
            nav_privacy: 'Gizlilik Politikası',
            nav_contact_cta: 'Teklif İste',
            badge_legal: 'RESMİ YASAL BELGE',
            updated_label: 'Son Güncelleme: Aralık 2026',
            jurisdiction_label: 'İstanbul, Türkiye — DevNaji (Ahmed Al-Ghanmi)',
            footer_rights: 'Tüm hakları Ahmed Al-Ghanmi — DevNaji adına saklıdır',
            cta_box_title: 'Projeniz veya çalışma şartlarımız hakkında sorunuz mu var?',
            cta_box_sub: 'Hızlı bilgilendirme ve projenize özel teknik fiyat teklifi için resmi e-posta veya WhatsApp üzerinden bize ulaşın.',
            cta_email_btn: 'E-posta Gönder',
            cta_wa_btn: 'WhatsApp İletişim',

            // Terms of Service
            terms_meta_title: 'Hizmet Şartları | DevNaji — Yazılım Mühendisi, Web ve Mobil Geliştirici',
            terms_meta_desc: 'DevNaji (devnaji.com) platform kullanımı ve yazılım geliştirme hizmet sözleşmelerine ilişkin Hizmet Şartları.',
            terms_kicker: '[ HİZMET ŞARTLARI ]',
            terms_h1: 'Hizmet <span>ve Çalışma Şartları</span>',
            terms_intro: 'Bu belge, DevNaji platformunu (devnaji.com) kullanımınızı ve özel yazılım, web, e-ticaret, mobil uygulama ve yapay zeka projelerindeki profesyonel çalışma çerçevesini düzenler.',
            terms_s1_title: 'Mühendislik Hizmet Kapsamı ve Teklifler',
            terms_s1_body: 'Tüm yazılım mühendisliği, web ve mobil geliştirme, ERP/CRM sistem mimarisi ve yapay zeka entegrasyon hizmetleri; proje başlamadan önce teknik kapsamı, teslim süresini ve bütçeyi netleştiren yazılı teklif veya sözleşmeye dayanır.',
            terms_s2_title: 'Uygulama Aşamaları, Teslimat ve Revizyonlar',
            terms_s2_body: 'Projeler yapılandırılmış mühendislik aşamalarıyla (Analiz, UI/UX Tasarım, Geliştirme, Kalite Testi ve Yayın) teslim edilir. Mutabık kalınan kapsam dışındaki ek özellik talepleri, müşteri onayıyla ayrıca planlanır.',
            terms_s3_title: 'Ödemeler, Barındırma ve Üçüncü Taraf Lisansları',
            terms_s3_body: 'Ödemeler teklifte belirtilen proje aşamalarına göre gerçekleştirilir. Yazılı olarak aksi belirtilmedikçe alan adı (domain), sunucu/bulut barındırma, ödeme altyapısı ve ticari API lisansları doğrudan müşteri adına tescil edilir.',
            terms_s4_title: 'Fikri Mülkiyet ve Kaynak Kod Sahipliği',
            terms_s4_body: 'Proje bedelinin tamamı ödendiğinde müşteriye özel geliştirilen çıktıların kullanım ve mülkiyet hakları müşteriye devredilir. Gizlilik sözleşmesi (NDA) bulunmayan projeler DevNaji portföyünde referans olarak sergilenebilir.',
            terms_s5_title: 'Kabul Edilebilir Kullanım ve Yapay Zeka Ajanları',
            terms_s5_body: 'Spam gönderimi, robots.txt ve Content-Signal kurallarını ihlal eden otomatik veri kazıma veya yönetim uç noktalarına yetkisiz erişim girişimleri kesinlikle yasaktır ve güvenlik kayıtlarına işlenir.',
            terms_s6_title: 'Garanti, Teknik Destek ve İletişim',
            terms_s6_body: 'Yayın sonrasında mutabık kalınan kapsam dahilindeki teknik hatalara karşı garanti desteği ve isteğe bağlı sürekli bakım paketleri sunuyoruz. Sözleşme sorularınız için aşağıdaki resmi kanallardan bize ulaşabilirsiniz.',

            // Privacy Policy
            privacy_meta_title: 'Gizlilik Politikası | DevNaji — Yazılım Mühendisi, Web ve Mobil Geliştirici',
            privacy_meta_desc: 'DevNaji Yazılım Mühendisi, Web ve Mobil Geliştirici (devnaji.com) gizlilik ve kişisel verilerin korunması politikası.',
            privacy_kicker: '[ GİZLİLİK POLİTİKASI ]',
            privacy_h1: 'Gizlilik <span>ve Veri Koruma Politikası</span>',
            privacy_intro: 'DevNaji olarak ziyaretçilerimizin ve müşterilerimizin veri güvenliğini en üst düzeyde tutuyoruz. Bu politika hangi verileri topladığımızı, nasıl koruduğumuzu ve yasal haklarınızı açıklar.',
            privacy_s1_title: 'Topladığımız Bilgiler',
            privacy_s1_body: 'Yalnızca teklif talep formu, hızlı mesaj formu veya müşteri değerlendirme formu aracılığıyla kendi isteğinizle paylaştığınız bilgileri (ad, e-posta, telefon/WhatsApp, isteğe bağlı şirket adı ve proje detayları) topluyoruz.',
            privacy_s2_title: 'Verilerin Kullanım ve İşlenme Amaçları',
            privacy_s2_body: 'Paylaştığınız bilgiler yalnızca talebinizi analiz etmek, teknik teklif hazırlamak ve proje iletişimini yürütmek amacıyla kullanılır. Kişisel verileriniz hiçbir koşulda reklam ağlarına veya üçüncü taraf veri aracılarında satılmaz ve paylaşılmaz.',
            privacy_s3_title: 'Veritabanı Güvenliği, Oturumlar ve Çerezler',
            privacy_s3_body: 'Veriler şifreli HTTPS/TLS bağlantıları üzerinden güvenli MySQL veritabanlarında parametrik sorgularla saklanır. Ziyaretçiler reklam çerezleriyle izlenmez; HttpOnly/SameSite çerezleri ve CSRF koruması yalnızca yetkili yönetici oturumları içindir.',
            privacy_s4_title: 'Veri Saklama Süresi',
            privacy_s4_body: 'Proje talepleri ve müşteri kayıtları yalnızca hizmet sunumu, aktif sözleşmeler ve yasal yükümlülükler için gerekli süre boyunca saklanır; talep halinde güvenli şekilde silinir.',
            privacy_s5_title: 'KVKK ve GDPR Kapsamındaki Haklarınız',
            privacy_s5_body: 'KVKK ve uluslararası veri koruma standartları uyarınca sistemimizde kayıtlı verilerinize erişme, düzeltme talep etme veya gönderdiğiniz talep/yorumun silinmesini isteme hakkına sahipsiniz.',
            privacy_s6_title: 'Resmi İletişim ve Veri Talepleri',
            privacy_s6_body: 'Kişisel verilerinizle ilgili talepleriniz veya güvenlik sorularınız için aşağıdaki resmi e-posta ya da WhatsApp hattımız üzerinden bizimle iletişime geçebilirsiniz; 24 iş saati içinde yanıt verilir.'
        }
    };

    function detectInitialLang() {
        const params = new URLSearchParams(window.location.search);
        const qLang = (params.get('lang') || '').toLowerCase();
        if (LEGAL_I18N[qLang]) return qLang;

        const saved = (localStorage.getItem('selectedLang') || localStorage.getItem('devnaji_lang') || '').toLowerCase();
        if (LEGAL_I18N[saved]) return saved;

        const browserLang = (navigator.language || 'ar').toLowerCase();
        if (browserLang.startsWith('ar')) return 'ar';
        if (browserLang.startsWith('tr')) return 'tr';
        return 'en';
    }

    function applyLegalLanguage(lang, remember = false) {
        const safeLang = LEGAL_I18N[lang] ? lang : 'ar';
        const dict = LEGAL_I18N[safeLang];
        const pageType = document.body.getAttribute('data-legal-page') || 'terms';

        if (remember) { // only a choice the visitor made; otherwise the device language decides
            localStorage.setItem('selectedLang', safeLang);
            localStorage.setItem('devnaji_lang', safeLang);
        }

        document.documentElement.lang = safeLang;
        document.documentElement.dir = safeLang === 'ar' ? 'rtl' : 'ltr';

        const titleKey = pageType === 'privacy' ? 'privacy_meta_title' : 'terms_meta_title';
        const descKey = pageType === 'privacy' ? 'privacy_meta_desc' : 'terms_meta_desc';
        if (dict[titleKey]) document.title = dict[titleKey];
        const metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc && dict[descKey]) metaDesc.setAttribute('content', dict[descKey]);

        document.querySelectorAll('[data-i18n]').forEach((el) => {
            const key = el.getAttribute('data-i18n');
            if (!dict[key]) return;
            if (dict[key].includes('<span>')) {
                el.innerHTML = dict[key];
            } else {
                el.textContent = dict[key];
            }
        });

        document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
            const value = dict[el.getAttribute('data-i18n-aria')];
            if (value) el.setAttribute('aria-label', value);
        });

        document.getElementById('langCurrent').textContent = safeLang.toUpperCase();
        document.querySelectorAll('[data-lang]').forEach((btn) => {
            btn.setAttribute('aria-current', String(btn.getAttribute('data-lang') === safeLang));
        });
    }

    async function syncPublicContactSettings() {
        try {
            const res = await fetch('/api/v1/settings', { headers: { Accept: 'application/json' } });
            if (!res.ok) return;
            const json = await res.json();
            const s = json && json.data ? json.data : {};
            if (s.contact_email) {
                document.querySelectorAll('[data-dynamic-email]').forEach((a) => {
                    a.href = `mailto:${s.contact_email}`;
                    if (a.hasAttribute('data-show-email')) a.textContent = s.contact_email;
                });
            }
            if (s.whatsapp_number) {
                const digits = String(s.whatsapp_number).replace(/[^0-9]/g, '');
                if (digits) {
                    document.querySelectorAll('[data-dynamic-wa]').forEach((a) => {
                        a.href = `https://wa.me/${digits}`;
                    });
                }
            }
        } catch {
            // Keep static fallback contact links
        }
    }

    function initLanguageMenu() {
        const btn = document.getElementById('langBtn');
        const list = document.getElementById('langList');
        const items = Array.from(list.querySelectorAll('button'));
        const close = (focusBtn) => {
            list.hidden = true;
            btn.setAttribute('aria-expanded', 'false');
            if (focusBtn) btn.focus();
        };
        btn.addEventListener('click', () => {
            const open = list.hidden;
            list.hidden = !open;
            btn.setAttribute('aria-expanded', String(open));
            if (open) (list.querySelector('[aria-current="true"]') || items[0]).focus();
        });
        list.addEventListener('keydown', (e) => {
            const i = items.indexOf(document.activeElement);
            if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
            if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
            if (e.key === 'Escape') close(true);
        });
        document.addEventListener('click', (e) => {
            if (!list.hidden && !e.target.closest('.lang')) close(false);
        });
        items.forEach((item) => item.addEventListener('click', () => {
            const lang = item.getAttribute('data-lang');
            applyLegalLanguage(lang, true);
            const url = new URL(window.location.href);
            url.searchParams.set('lang', lang);
            window.history.replaceState(null, '', url);
            close(true);
        }));
    }

    // The script sits at the end of <body>, so the page is ready to be translated before first paint
    applyLegalLanguage(detectInitialLang());
    document.getElementById('year').textContent = String(new Date().getFullYear());
    initLanguageMenu();
    syncPublicContactSettings();
})();

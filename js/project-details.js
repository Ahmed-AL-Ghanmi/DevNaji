/* Extra facts about published projects, shown in the project window: the problem, main features and status.
   Keyed by the host of the project link, so a project managed in the dashboard picks up its details by itself
   and a project that is not published never shows any. Write only what can be seen on the live site or is
   recorded in the dashboard. status: 'live' or 'growing' (live, with parts still in development). */
window.projectDetails = {
    'alghouli.com': {
        status: 'live',
        en: { problem: 'Customers of a print shop want to see what can be produced, in their own language, before they ask for a price.', features: ['Catalogue of services and products', 'Arabic, English and Turkish', 'A direct path from browsing to getting in touch'] },
        ar: { problem: 'يريد عملاء المطبعة معرفة ما يمكن إنتاجه، وبلغتهم، قبل أن يطلبوا السعر.', features: ['عرض للخدمات والمنتجات', 'العربية والإنجليزية والتركية', 'طريق مباشر من التصفح إلى التواصل'] },
        tr: { problem: 'Matbaa müşterileri fiyat istemeden önce nelerin üretilebildiğini kendi dillerinde görmek ister.', features: ['Hizmet ve ürün kataloğu', 'Arapça, İngilizce ve Türkçe', 'İncelemeden iletişime doğrudan geçiş'] },
    },
    'shammarplatform.com': {
        status: 'live',
        en: { problem: 'A newsroom needs to publish and organise several kinds of content without a developer for every article.', features: ['Dashboard for managing news and reports', 'Sections for news, interviews, investigations, articles and reports', 'Search with category filter and sorting'] },
        ar: { problem: 'تحتاج غرفة الأخبار إلى نشر أنواع مختلفة من المحتوى وتنظيمها دون الرجوع إلى مبرمج مع كل مقال.', features: ['لوحة تحكم لإدارة الأخبار والتقارير', 'أقسام للأخبار والحوارات والتحقيقات والمقالات والتقارير', 'بحث مع التصفية حسب التصنيف والترتيب'] },
        tr: { problem: 'Bir haber ekibi, her yazı için geliştiriciye başvurmadan farklı içerik türlerini yayınlayıp düzenleyebilmelidir.', features: ['Haber ve raporları yönetme paneli', 'Haber, söyleşi, araştırma, makale ve rapor bölümleri', 'Kategori filtresi ve sıralamalı arama'] },
    },
    'amtc.clinic': {
        status: 'live',
        en: { problem: 'People looking for therapy need to understand the services and book a session privately, without a phone call.', features: ['Online booking by specialist, service, date and time', 'Clear overview of the centre’s services', 'Privacy and care policies, with a user guide'] },
        ar: { problem: 'يحتاج من يبحث عن العلاج النفسي إلى فهم الخدمات وحجز جلسته بخصوصية ودون مكالمة هاتفية.', features: ['حجز إلكتروني باختيار الأخصائي والخدمة والتاريخ والوقت', 'عرض واضح لخدمات المركز', 'سياسات الخصوصية والرعاية مع دليل للمستخدم'] },
        tr: { problem: 'Terapi arayan kişiler hizmetleri anlayabilmeli ve telefon etmeden, gizlilik içinde randevu alabilmelidir.', features: ['Uzman, hizmet, tarih ve saate göre online randevu', 'Merkezin hizmetlerine net bir bakış', 'Gizlilik ve bakım politikaları ile kullanım kılavuzu'] },
    },
    'devandinn.com': {
        status: 'live',
        en: { problem: 'A digital agency needs one place to present its services and products and to follow up on requests.', features: ['Service and product lists with filters', 'Separate requests for services and products', 'Dashboard for managing clients and projects'] },
        ar: { problem: 'تحتاج الوكالة الرقمية إلى مكان واحد يعرض خدماتها ومنتجاتها وتتابع فيه الطلبات.', features: ['قوائم خدمات ومنتجات مع التصفية', 'طلبات منفصلة للخدمات والمنتجات', 'لوحة تحكم لإدارة العملاء والمشاريع'] },
        tr: { problem: 'Bir dijital ajans, hizmet ve ürünlerini sunup talepleri takip edebileceği tek bir yere ihtiyaç duyar.', features: ['Filtreli hizmet ve ürün listeleri', 'Hizmet ve ürünler için ayrı talepler', 'Müşteri ve proje yönetim paneli'] },
    },
    'sakgrouptr.com': {
        status: 'growing',
        en: { problem: 'A construction group needs to present its large projects clearly to clients and partners.', features: ['Showcase of real estate and construction projects', 'Asset management dashboard (in development)'] },
        ar: { problem: 'تحتاج مجموعة الإنشاءات إلى عرض مشاريعها الكبرى بوضوح أمام العملاء والشركاء.', features: ['عرض المشاريع العقارية والإنشائية', 'لوحة تحكم لإدارة الأصول (قيد التطوير)'] },
        tr: { problem: 'Bir inşaat grubu, büyük projelerini müşterilerine ve ortaklarına net biçimde sunmak ister.', features: ['Gayrimenkul ve inşaat projeleri vitrini', 'Varlık yönetim paneli (geliştiriliyor)'] },
    },
    'wcfw.clinic': {
        status: 'live',
        en: { problem: 'Families need to learn about the centre and complete a booking in one guided flow.', features: ['Step-by-step booking with specialist, service, date and time', 'Payment receipt upload before confirmation', 'Overview of the centre, its services and its library'] },
        ar: { problem: 'تحتاج الأسر إلى التعرّف على المركز وإتمام الحجز في مسار واحد واضح.', features: ['حجز خطوة بخطوة يشمل الأخصائي والخدمة والتاريخ والوقت', 'رفع إيصال الدفع قبل التأكيد', 'تعريف بالمركز وخدماته ومكتبته'] },
        tr: { problem: 'Aileler merkezi tanıyabilmeli ve randevuyu tek bir yönlendirmeli akışta tamamlayabilmelidir.', features: ['Uzman, hizmet, tarih ve saatle adım adım randevu', 'Onaydan önce ödeme dekontu yükleme', 'Merkezin, hizmetlerinin ve kütüphanesinin tanıtımı'] },
    },
    'istanbul-yodt.com': {
        status: 'live',
        en: { problem: 'New students in Istanbul need reliable answers about universities, paperwork and activities in one place.', features: ['Guides to universities and legal procedures', 'Student activities and services', 'Web app that can be installed on a phone'] },
        ar: { problem: 'يحتاج الطلاب الجدد في إسطنبول إلى إجابات موثوقة عن الجامعات والمعاملات والأنشطة في مكان واحد.', features: ['أدلة للجامعات والمعاملات القانونية', 'الأنشطة والخدمات الطلابية', 'تطبيق ويب يمكن تثبيته على الهاتف'] },
        tr: { problem: 'İstanbul’daki yeni öğrenciler üniversiteler, resmî işlemler ve etkinlikler hakkında tek yerden güvenilir bilgi almak ister.', features: ['Üniversite ve yasal işlem rehberleri', 'Öğrenci etkinlikleri ve hizmetleri', 'Telefona kurulabilen web uygulaması'] },
    },
    // This website has no external link in the dashboard; js/site.js looks it up by this name
    'devnaji.com': {
        status: 'growing',
        en: { problem: 'My projects, enquiries and daily business work were in different places. This site brings them together.', features: ['Arabic, English and Turkish, including right-to-left layout', 'Dashboard with roles for projects, enquiries, clients and tasks', 'Own API and database'] },
        ar: { problem: 'كانت مشاريعي والطلبات وأعمالي اليومية موزّعة في أماكن مختلفة، وهذا الموقع يجمعها.', features: ['العربية والإنجليزية والتركية مع دعم الكتابة من اليمين', 'لوحة تحكم بصلاحيات للمشاريع والطلبات والعملاء والمهام', 'واجهة برمجية وقاعدة بيانات خاصتان به'] },
        tr: { problem: 'Projelerim, talepler ve günlük işlerim farklı yerlerdeydi. Bu site hepsini bir araya getiriyor.', features: ['Sağdan sola düzen dahil Arapça, İngilizce ve Türkçe', 'Projeler, talepler, müşteriler ve görevler için yetkili panel', 'Kendi API’si ve veritabanı'] },
    },
};

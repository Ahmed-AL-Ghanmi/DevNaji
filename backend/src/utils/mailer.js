const nodemailer = require('nodemailer');
const db = require('../database/pool');

function createTransporter() {
    const host = process.env.SMTP_HOST;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!host || !user || !pass) return null;

    const port = parseInt(process.env.SMTP_PORT, 10) || 465;
    const secure = process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === 'true'
        : port === 465;

    return nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
    });
}

async function getNotificationRecipient() {
    try {
        const rows = await db.query(
            "SELECT setting_value FROM site_settings WHERE setting_key = 'notify_email' LIMIT 1"
        );
        if (rows[0]?.setting_value) return rows[0].setting_value.trim();
    } catch {
        // Fallback to env if site_settings table is not yet migrated
    }
    return process.env.NOTIFY_EMAIL || process.env.SMTP_USER || null;
}

async function sendNotificationEmail({ subject, text, html }) {
    try {
        const transporter = createTransporter();
        const to = await getNotificationRecipient();
        if (!transporter || !to) {
            return { sent: false, reason: 'SMTP not configured' };
        }

        const from = process.env.SMTP_FROM || `"DevNaji Platform" <${process.env.SMTP_USER}>`;
        await transporter.sendMail({ from, to, subject, text, html });
        return { sent: true };
    } catch (err) {
        console.error('[MAILER_ERROR]', err.message);
        return { sent: false, reason: err.message };
    }
}

async function sendInquiryAlert(inquiry) {
    const subject = `📩 طلب جديد على موقع DevNaji — ${inquiry.name} (${inquiry.service || 'عام'})`;
    const text = [
        `تم استلام طلب / استفسار جديد من الموقع:`,
        `الاسم: ${inquiry.name}`,
        `البريد: ${inquiry.email}`,
        `الهاتف: ${inquiry.phone || '—'}`,
        `الشركة: ${inquiry.company || '—'}`,
        `الخدمة: ${inquiry.service || '—'}`,
        `الميزانية: ${inquiry.budget || '—'}`,
        `المصدر: ${inquiry.source || 'contact_form'}`,
        ``,
        `الرسالة:`,
        `${inquiry.message}`,
    ].join('\n');

    const html = `
        <div dir="rtl" style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:20px;border:1px solid #e5e7eb;border-radius:12px;">
            <h2 style="color:#06c4ce;margin-top:0;">📩 طلب عميل جديد — DevNaji</h2>
            <p><strong>الاسم:</strong> ${escapeMailHtml(inquiry.name)}</p>
            <p><strong>البريد:</strong> ${escapeMailHtml(inquiry.email)}</p>
            <p><strong>الهاتف:</strong> ${escapeMailHtml(inquiry.phone || '—')}</p>
            <p><strong>الشركة:</strong> ${escapeMailHtml(inquiry.company || '—')}</p>
            <p><strong>الخدمة:</strong> ${escapeMailHtml(inquiry.service || '—')}</p>
            <p><strong>الميزانية:</strong> ${escapeMailHtml(inquiry.budget || '—')}</p>
            <p><strong>المصدر:</strong> ${escapeMailHtml(inquiry.source || 'contact_form')}</p>
            <hr style="border:none;border-top:1px solid #eee;margin:16px 0;" />
            <p><strong>التفاصيل:</strong></p>
            <div style="background:#f9fafb;padding:12px;border-radius:8px;white-space:pre-line;">${escapeMailHtml(inquiry.message)}</div>
        </div>
    `;

    return sendNotificationEmail({ subject, text, html });
}

function escapeMailHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

module.exports = { sendNotificationEmail, sendInquiryAlert };

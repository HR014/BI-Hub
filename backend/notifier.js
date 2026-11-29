/**
 * Malgudi Cranes — Automated RFQ Notification Engine
 * Supports:
 * 1. SMTP Email via Nodemailer (Internal alert to sales@malgudicranes.com + Customer auto-acknowledgment)
 * 2. Optional WhatsApp Business API (Meta Cloud API / Interakt / AiSensy)
 */

const nodemailer = require('nodemailer');

function createTransporter() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });
}

async function sendEmailNotifications(rfq) {
  const transporter = createTransporter();
  if (!transporter) {
    return { emailSent: false, reason: 'SMTP not configured in .env' };
  }

  const salesTo = process.env.SALES_NOTIFY_EMAIL || 'sales@malgudicranes.com';
  const fromAddr = process.env.SMTP_FROM || `"Malgudi Cranes Hub" <${process.env.SMTP_USER}>`;
  const company = rfq['Company Name'] || 'Customer';
  const sr = rfq['Sr no'] ? `Sr #${rfq['Sr no']}` : 'New RFQ';

  // 1. Internal Alert Email to Malgudi Sales Team
  const internalHtml = `
    <div style="font-family:Arial,sans-serif;max-width:620px;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
      <div style="background:#0f172a;color:#fff;padding:16px 22px;border-bottom:3px solid #dc2626;">
        <h2 style="margin:0;font-size:18px;">🚨 New Technical RFQ Received [${sr}]</h2>
        <p style="margin:4px 0 0;font-size:13px;color:#cbd5e1;">Malgudi Cranes &amp; Equipments Pvt. Ltd.</p>
      </div>
      <div style="padding:20px 22px;color:#1e293b;font-size:14px;line-height:1.6;">
        <p><strong>Company:</strong> ${company}</p>
        <p><strong>Contact Person:</strong> ${rfq['Contact Person'] || 'N/A'}</p>
        <p><strong>Phone / WhatsApp:</strong> ${rfq.Phone || 'N/A'}</p>
        <p><strong>Email:</strong> ${rfq.Email || 'N/A'}</p>
        <p><strong>Location:</strong> ${rfq.Location || ''} ${rfq.State ? '(' + rfq.State + ')' : ''}</p>
        <p><strong>Product Type:</strong> ${rfq['Product Type'] || 'Crane'}</p>
        <div style="background:#f8fafc;border-left:4px solid #2563eb;padding:12px;margin:12px 0;">
          <strong>Specifications:</strong><br>${rfq['Capacity / Specs'] || 'Not specified'}
        </div>
        <p><strong>Scope &amp; Remarks:</strong> ${rfq.Remarks || 'None'}</p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: fromAddr,
    to: salesTo,
    subject: `[RFQ ${sr}] ${rfq['Product Type'] || 'Crane'} — ${company}`,
    html: internalHtml
  });

  // 2. Customer Auto-Acknowledgment Email (if customer email provided)
  const custEmail = (rfq.Email || '').trim();
  let customerAckSent = false;
  if (custEmail && custEmail.includes('@')) {
    const custHtml = `
      <div style="font-family:Arial,sans-serif;max-width:620px;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
        <div style="background:#0f172a;color:#fff;padding:16px 22px;border-bottom:3px solid #f59e0b;">
          <h2 style="margin:0;font-size:18px;">Thank You for Your RFQ — Malgudi Cranes</h2>
          <p style="margin:4px 0 0;font-size:12px;color:#cbd5e1;">Reference: ${sr} · ISO 9001:2015 Certified</p>
        </div>
        <div style="padding:20px 22px;color:#1e293b;font-size:14px;line-height:1.6;">
          <p>Dear ${rfq['Contact Person'] || company},</p>
          <p>We thank you for your enquiry for <strong>${rfq['Product Type'] || 'Material Handling Equipment'}</strong>. Our engineering estimation team is reviewing your specifications:</p>
          <div style="background:#f8fafc;border-left:4px solid #10b981;padding:12px;margin:12px 0;">
            ${rfq['Capacity / Specs'] || rfq['Product Type']}
          </div>
          <p>We will revert with our technical GA drawing and formal quotation promptly.</p>
          <p style="margin-top:16px;font-size:13px;color:#475569;">
            <strong>Malgudi Cranes and Equipments Pvt. Ltd.</strong><br>
            Plot No. 238, Sector No. 7, PCNTDA, Bhosari, Pune - 411026<br>
            Sales: +91 89569 47817 | Tech Engg: +91 83800 00859 | sales@malgudicranes.com
          </p>
        </div>
      </div>
    `;
    await transporter.sendMail({
      from: fromAddr,
      to: custEmail,
      subject: `RFQ Received [${sr}] — Malgudi Cranes & Equipments Pvt. Ltd.`,
      html: custHtml
    });
    customerAckSent = true;
  }

  return { emailSent: true, salesTo, customerAckSent };
}

/**
 * Optional WhatsApp Business API Alert (Meta Cloud API / Interakt / AiSensy)
 */
async function sendWhatsAppBusinessAlert(rfq) {
  const apiUrl = process.env.WHATSAPP_API_URL;
  const token = process.env.WHATSAPP_API_TOKEN;
  const targetNumbers = (process.env.WHATSAPP_SALES_NUMBERS || '918956947817').split(',').map(s => s.trim()).filter(Boolean);

  if (!apiUrl || !token) {
    return { whatsappSent: false, reason: 'WhatsApp Business API not configured in .env' };
  }

  const sr = rfq['Sr no'] ? `Sr #${rfq['Sr no']}` : 'New RFQ';
  const textBody = `🚨 *NEW RFQ [${sr}]*\n*Company:* ${rfq['Company Name']}\n*Product:* ${rfq['Product Type']}\n*Specs:* ${rfq['Capacity / Specs']}\n*Contact:* ${rfq['Contact Person'] || ''} (${rfq.Phone})`;

  const results = [];
  for (const num of targetNumbers) {
    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: num,
          type: 'text',
          text: { body: textBody }
        })
      });
      results.push({ to: num, ok: res.ok, status: res.status });
    } catch (e) {
      results.push({ to: num, ok: false, error: e.message });
    }
  }
  return { whatsappSent: true, results };
}

async function sendRfqNotifications(rfq) {
  const out = { email: null, whatsapp: null };
  try {
    out.email = await sendEmailNotifications(rfq);
  } catch (e) {
    console.warn('[Notifier] Email send warning:', e.message);
    out.email = { emailSent: false, error: e.message };
  }
  try {
    out.whatsapp = await sendWhatsAppBusinessAlert(rfq);
  } catch (e) {
    console.warn('[Notifier] WhatsApp API warning:', e.message);
    out.whatsapp = { whatsappSent: false, error: e.message };
  }
  return out;
}

const otpStore = new Map();

async function sendOtpEmail(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Valid email address required');
  }
  const transporter = createTransporter();
  if (!transporter) {
    throw new Error('SMTP not configured in .env');
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  otpStore.set(cleanEmail, { code, expiresAt: Date.now() + 10 * 60 * 1000, attempts: 0 });
  const fromAddr = process.env.SMTP_FROM || `"Malgudi Cranes Hub" <${process.env.SMTP_USER}>`;
  await transporter.sendMail({
    from: fromAddr,
    to: cleanEmail,
    subject: `Your Malgudi BI Hub Login OTP: ${code}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
        <div style="background:#0f172a;color:#fff;padding:16px 20px;border-bottom:3px solid #dc2626;">
          <h2 style="margin:0;font-size:17px;">🔐 Malgudi Cranes BI Hub — Login OTP</h2>
        </div>
        <div style="padding:20px;color:#1e293b;font-size:14px;line-height:1.6;">
          <p>Use the following 6-digit verification code to sign in:</p>
          <div style="font-size:28px;font-weight:800;letter-spacing:6px;background:#f8fafc;border:1px dashed #cbd5e1;padding:12px 16px;text-align:center;border-radius:8px;color:#0f172a;margin:14px 0;">${code}</div>
          <p style="font-size:12px;color:#64748b;">This OTP is valid for 10 minutes. Do not share it with anyone.</p>
        </div>
      </div>`
  });
  return { sent: true, email: cleanEmail };
}

function verifyOtp(email, code) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const entry = otpStore.get(cleanEmail);
  if (!entry) return { verified: false, error: 'No OTP requested or OTP expired' };
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(cleanEmail);
    return { verified: false, error: 'OTP expired. Please request a new one.' };
  }
  entry.attempts += 1;
  if (entry.attempts > 5) {
    otpStore.delete(cleanEmail);
    return { verified: false, error: 'Too many incorrect attempts. Request a new OTP.' };
  }
  if (String(code || '').trim() !== entry.code) {
    return { verified: false, error: 'Invalid OTP code' };
  }
  otpStore.delete(cleanEmail);
  return { verified: true };
}

module.exports = { sendRfqNotifications, sendOtpEmail, verifyOtp };

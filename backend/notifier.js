/**
 * Malgudi Cranes — Automated RFQ Notification Engine
 * Supports:
 * 1. SMTP Email via Nodemailer (Internal alert to the Sales mailbox)
 * 2. Optional WhatsApp Business API (Meta Cloud API / Interakt / AiSensy)
 */

const nodemailer = require('nodemailer');
const { renderRfqSheetPdfBuffer } = require('./rfqPdf');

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

const htmlText = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

function getSheetRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.slice(0, 100).flatMap((row) => {
    if (typeof row?.label !== 'string' || typeof row?.value !== 'string') return [];
    const label = row.label.trim().slice(0, 120);
    const value = row.value.trim().slice(0, 500);
    return label && value ? [{ label, value }] : [];
  });
}

async function sendEmailNotifications(rfq, sheet) {
  const transporter = createTransporter();
  if (!transporter) {
    return { emailSent: false, reason: 'SMTP not configured in .env' };
  }

  const salesTo = process.env.SALES_NOTIFY_EMAIL || 'sales@malgudicranes.com';
  const fromAddr = process.env.SMTP_FROM || `"Malgudi Cranes Hub" <${process.env.SMTP_USER}>`;
  const company = rfq['Company Name'] || 'Customer';
  const sr = rfq['Sr no'] ? `Sr #${rfq['Sr no']}` : 'New RFQ';

  const leadOwner = String(rfq['Lead Owner'] || '').trim() || 'Unassigned';
  const attachments = [];
  try {
    const companyFile = String(company).replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'RFQ';
    const reference = String(rfq['Sr no'] || 'New').replace(/[^a-zA-Z0-9_-]/g, '') || 'New';
    const content = await renderRfqSheetPdfBuffer({
      sr: rfq['Sr no'],
      company,
      contact: rfq['Contact Person'],
      phone: rfq.Phone,
      email: rfq.Email,
      location: rfq.Location,
      state: rfq.State,
      date: rfq.Date,
      owner: leadOwner,
      source: rfq['Lead Source'],
      status: rfq['Inquiry Status'],
      productType: rfq['Product Type'],
      specsSummary: rfq['Capacity / Specs'],
      specRows: getSheetRows(sheet?.specRows),
      scopeRows: getSheetRows(sheet?.scopeRows),
      scopeTitle: typeof sheet?.scopeTitle === 'string' ? sheet.scopeTitle.slice(0, 120) : undefined,
      remarks: rfq.Remarks
    });
    attachments.push({
      filename: 'Malgudi_RFQ_' + reference + '_' + companyFile + '.pdf',
      content,
      contentType: 'application/pdf'
    });
  } catch (error) {
    console.warn('[Notifier] RFQ PDF generation failed:', error.message);
  }

  // Internal alert to the Malgudi Sales team
  const internalHtml = `
    <div style="font-family:Arial,sans-serif;max-width:620px;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
      <div style="background:#0f172a;color:#fff;padding:16px 22px;border-bottom:3px solid #dc2626;">
        <h2 style="margin:0;font-size:18px;">🚨 New Technical RFQ Received [${htmlText(sr)}]</h2>
        <p style="margin:4px 0 0;font-size:13px;color:#cbd5e1;">Malgudi Cranes &amp; Equipments Pvt. Ltd.</p>
      </div>
      <div style="padding:20px 22px;color:#1e293b;font-size:14px;line-height:1.6;">
        <p><strong>Company:</strong> ${htmlText(company)}</p>
        <p><strong>Contact Person:</strong> ${htmlText(rfq['Contact Person'] || 'N/A')}</p>
        <p><strong>Phone / WhatsApp:</strong> ${htmlText(rfq.Phone || 'N/A')}</p>
        <p><strong>Email:</strong> ${htmlText(rfq.Email || 'N/A')}</p>
        <p><strong>Location:</strong> ${htmlText(rfq.Location || '')} ${htmlText(rfq.State ? '(' + rfq.State + ')' : '')}</p>
        <p><strong>Lead Owner:</strong> ${htmlText(leadOwner)}</p>
        <p><strong>Product Type:</strong> ${htmlText(rfq['Product Type'] || 'Crane')}</p>
        <div style="background:#f8fafc;border-left:4px solid #2563eb;padding:12px;margin:12px 0;">
          <strong>Specifications:</strong><br>${htmlText(rfq['Capacity / Specs'] || 'Not specified')}
        </div>
        <p><strong>Scope &amp; Remarks:</strong> ${htmlText(rfq.Remarks || 'None')}</p>
        ${attachments.length ? '' : '<p>The RFQ PDF could not be generated. The RFQ is available in BI Hub.</p>'}
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: fromAddr,
    to: salesTo,
    subject: `[RFQ ${sr}] ${rfq['Product Type'] || 'Crane'} — ${company}`,
    html: internalHtml,
    attachments
  });

  return { emailSent: true, salesTo, attachmentIncluded: attachments.length > 0 };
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

async function sendRfqNotifications(rfq, sheet) {
  const out = { email: null, whatsapp: null };
  try {
    out.email = await sendEmailNotifications(rfq, sheet);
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
  const code = String(require('node:crypto').randomInt(100000, 1000000));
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

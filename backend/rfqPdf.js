const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const SHARED_DIR = path.resolve(__dirname, '../frontend/shared');
const LOGO_PATH = path.join(SHARED_DIR, 'malgudi_logo.jpg');

function formatAutoDate(raw) {
  let dt;
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    dt = new Date(Date.UTC(y, m - 1, d));
  } else if (/^\d{5}(?:\.\d+)?$/.test(s)) {
    dt = new Date(Math.round((Number(s) - 25569) * 86400 * 1000));
  } else if (s) {
    dt = new Date(s);
  }
  if (!dt || isNaN(dt.getTime())) dt = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(dt.getUTCDate()).padStart(2, '0')}-${months[dt.getUTCMonth()]}-${dt.getUTCFullYear()}`;
}

function resolveSharedImagePath(relOrName) {
  const clean = String(relOrName || '')
    .replace(/^\/?shared\//i, '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!clean) return null;
  const candidate = path.resolve(SHARED_DIR, clean);
  if (!candidate.startsWith(SHARED_DIR) || !fs.existsSync(candidate)) return null;
  return candidate;
}

function pickDefaultProductImage(productType, equipType, extra = '') {
  const combined = `${equipType || ''} ${productType || ''} ${extra || ''}`.toLowerCase();
  if (/\bkbk\b|\blcs\b|light crane/.test(combined)) return 'rfq_kbk_1.png';
  if (/monorail/.test(combined)) return 'rfq_monorail_2.jpg';
  if (/jib/.test(combined)) {
    return /motor/i.test(combined) ? 'jib_motorized.png' : 'jib_manual.png';
  }
  if (/hoist/.test(combined) && !/eot|gantry|girder/.test(combined)) return 'hoists/carlstahl_es_chain_hoist.jpg';
  // dgeot_cad.png shows a double girder Goliath crane; use the real DG EOT photo instead.
  if (/double\s*girder|\bdgeot\b/.test(combined)) return 'rfq_dg_eot_1.jpg';
  if (/single\s*girder|\bsgeot\b/.test(combined)) return 'sgeot_cad.jpg';
  if (/gantry|goliath/.test(combined)) return 'gantry_crane.jpg';
  return 'rfq_dg_eot_1.jpg';
}

/**
 * Render an official Malgudi Cranes & Equipments Pvt. Ltd. letterheaded Technical RFQ Sheet PDF.
 * With data.blank the sheet is for filling in by hand: no dates, empty answers, and a tick box
 * for each of a row's `choices`.
 */
function renderRfqSheetPdfBuffer(data = {}) {
  const blank = Boolean(data.blank);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 34, bottom: 20, left: 34, right: 34 },
      bufferPages: true
    });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width;
    const left = 34;
    const right = pageW - 34;
    const contentW = right - left;

    // Tick boxes for blank sheets, wrapped to the cell. Returns the height used.
    const TICK_LINE_H = 13;
    const tickBoxes = (choices, x, top, width, draw) => {
      doc.font('Helvetica').fontSize(8.2);
      let cx = x, line = 0;
      choices.forEach(choice => {
        const w = 12 + doc.widthOfString(choice);
        if (cx > x && cx + w > x + width) { cx = x; line++; }
        if (draw) {
          const cy = top + line * TICK_LINE_H;
          doc.rect(cx, cy, 7.5, 7.5).lineWidth(0.8).strokeColor('#475569').stroke().lineWidth(1);
          doc.fillColor('#0f172a').text(choice, cx + 11, cy, { lineBreak: false });
        }
        cx += w + 12;
      });
      return (line + 1) * TICK_LINE_H;
    };

    // 1. TOP ACCENT STRIPES + COMPANY LETTERHEAD
    doc.rect(0, 0, pageW, 7).fill('#1e3a8a');
    doc.rect(0, 7, pageW, 2.5).fill('#f97316');

    let headerY = 20;
    if (fs.existsSync(LOGO_PATH)) {
      try {
        doc.image(LOGO_PATH, left, headerY, { fit: [72, 50], align: 'center', valign: 'center' });
      } catch {}
    }

    const titleX = left + 80;
    const badgeW = 122;
    const badgeX = right - badgeW;
    const titleW = badgeX - titleX - 8;
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(13)
      .text('MALGUDI CRANES & EQUIPMENTS PVT. LTD.', titleX, headerY, { width: titleW, lineBreak: false });
    doc.fillColor('#475569').font('Helvetica').fontSize(7.3)
      .text('(Formerly known as Malgudi Associates)  |  ISO 9001:2015  |  UDYAM-MH-26-0869153', titleX, headerY + 17, { width: titleW, lineBreak: false });
    doc.fillColor('#334155').font('Helvetica').fontSize(7.3)
      .text('Works & Office: Plot No. 238, Sector No. 7, PCNTDA, Bhosari, Pune - 411026 (Maharashtra)', titleX, headerY + 28, { width: titleW, lineBreak: false });
    doc.fillColor('#1e40af').font('Helvetica-Bold').fontSize(7.1)
      .text('Tel: +91 83800 00859 / +91 89569 47817  |  sales@malgudicranes.com  |  www.malgudicranes.com', titleX, headerY + 39, { width: titleW, lineBreak: false });

    // Right Letterhead Document Badge with Auto-Updated Date
    doc.roundedRect(badgeX, headerY, badgeW, 52, 5).fillAndStroke('#eff6ff', '#93c5fd');
    doc.rect(badgeX, headerY, badgeW, 17).fill('#1e3a8a');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8)
      .text('TECHNICAL RFQ SHEET', badgeX + 4, headerY + 4.5, { width: badgeW - 8, align: 'center', lineBreak: false });

    const autoDateLabel = formatAutoDate(data.date);
    const todayGenerated = formatAutoDate(new Date().toISOString().slice(0, 10));
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.8)
      .text(blank ? 'Date:' : `Date: ${autoDateLabel}`, badgeX + 6, headerY + 22, { width: badgeW - 12, lineBreak: false });
    const refText = blank ? 'RFQ No.:' : data.sr ? `Sr #${data.sr} | Prt: ${todayGenerated}` : `Generated: ${todayGenerated}`;
    doc.fillColor('#475569').font('Helvetica').fontSize(6.9)
      .text(refText, badgeX + 6, headerY + 35, { width: badgeW - 12, lineBreak: false });

    let y = 80;
    doc.moveTo(left, y).lineTo(right, y).lineWidth(1).strokeColor('#cbd5e1').stroke();
    y += 10;

    // 2. CUSTOMER DETAILS (LEFT) + SMALL PRODUCT IMAGE CARD (RIGHT)
    const imgBoxW = 136;
    // A blank sheet for a crane we have no picture of uses the full width
    const showImage = !blank || Boolean(resolveSharedImagePath(data.productImage));
    const custBoxW = showImage ? contentW - imgBoxW - 10 : contentW;
    const upperH = 98;

    doc.roundedRect(left, y, custBoxW, upperH, 5).fillAndStroke('#f8fafc', '#cbd5e1');
    doc.rect(left, y, custBoxW, 18).fill('#e2e8f0');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5)
      .text('CUSTOMER & INQUIRY DETAILS', left + 8, y + 5, { width: custBoxW - 16 });

    const custRows = blank ? [
      ['Company Name', ''], ['Contact Person', ''], ['Phone / Email', ''], ['Site / State', ''], ['Enquiry By', '']
    ] : [
      ['Company Name', String(data.company || '-').toUpperCase()],
      ['Contact Person', data.contact || '-'],
      ['Phone / Email', [data.phone, data.email].filter(Boolean).join('  |  ') || '-'],
      ['Site Location', [data.location, data.state].filter(Boolean).join(', ') || '-'],
      ['Status / Owner', [data.status || 'QUOTATION REQ.', data.owner, data.source].filter(Boolean).join('  ·  ')]
    ];
    let cy = y + 23;
    custRows.forEach(([k, v]) => {
      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(7.8).text(k + ':', left + 8, cy, { width: 78 });
      doc.fillColor('#0f172a').font('Helvetica').fontSize(8).text(String(v), left + 88, cy, { width: custBoxW - 96, ellipsis: true, lineBreak: false });
      if (blank) doc.moveTo(left + 88, cy + 9.5).lineTo(left + custBoxW - 10, cy + 9.5).lineWidth(0.5).strokeColor('#94a3b8').stroke().lineWidth(1);
      cy += 14.5;
    });

    if (showImage) {
      const imgBoxX = left + custBoxW + 10;
      doc.roundedRect(imgBoxX, y, imgBoxW, upperH, 5).fillAndStroke('#ffffff', '#cbd5e1');
      const jibHint = [data.rfqDetails?.jib?.rot, data.specs, data.remarks].filter(Boolean).join(' ');
      const imgRel = data.productImage || pickDefaultProductImage(data.productType, data.equipType, jibHint);
      const resolvedImg = resolveSharedImagePath(imgRel) || resolveSharedImagePath(pickDefaultProductImage(data.productType, data.equipType, jibHint));
      if (resolvedImg) {
        try {
          doc.image(resolvedImg, imgBoxX + 10, y + 6, { fit: [imgBoxW - 20, 68], align: 'center', valign: 'center' });
        } catch {}
      }
      doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(7.5)
        .text(String(data.productType || 'Crane Equipment'), imgBoxX + 6, y + 77, { width: imgBoxW - 12, align: 'center', ellipsis: true });
    }

    y += upperH + 12;

    // 3. TECHNICAL SPECIFICATIONS TABLE (Sr no. | Description | Details)
    const specRows = Array.isArray(data.specRows) && data.specRows.length
      ? data.specRows
      : [
          { label: 'Equipment / Product Type', value: data.productType || '-' },
          { label: 'Capacity & Specifications', value: data.specsSummary || '-' }
        ];

    const colSrW = 42;
    const colDescW = 185;
    const colDetW = contentW - colSrW - colDescW;

    const drawSectionHeader = (title, fillBg = '#dcfce7', textCol = '#14532d') => {
      if (y > 745) { doc.addPage(); y = 34; }
      doc.rect(left, y, contentW, 20).fillAndStroke(fillBg, '#86efac');
      doc.fillColor(textCol).font('Helvetica-Bold').fontSize(9)
        .text(title, left + 8, y + 5.5, { width: contentW - 16 });
      y += 20;
    };

    drawSectionHeader(`TECHNICAL SPECIFICATIONS — ${String(data.productType || 'RFQ').toUpperCase()}`, '#1e3a8a', '#ffffff');

    // Column titles row
    doc.rect(left, y, contentW, 18).fillAndStroke('#dcfce7', '#cbd5e1');
    doc.fillColor('#14532d').font('Helvetica-Bold').fontSize(8);
    doc.text('Sr no.', left + 6, y + 5, { width: colSrW - 10, align: 'center' });
    doc.text('Description', left + colSrW + 8, y + 5, { width: colDescW - 14 });
    doc.text('Details', left + colSrW + colDescW + 8, y + 5, { width: colDetW - 14 });
    doc.moveTo(left + colSrW, y).lineTo(left + colSrW, y + 18).strokeColor('#cbd5e1').stroke();
    doc.moveTo(left + colSrW + colDescW, y).lineTo(left + colSrW + colDescW, y + 18).stroke();
    y += 18;

    specRows.forEach((row, idx) => {
      const valText = String(row.value || (blank ? ' ' : '-'));
      const lblText = String(row.label || '-');
      doc.font('Helvetica-Bold').fontSize(8.2);
      const lblH = doc.heightOfString(lblText, { width: colDescW - 16 });
      doc.font('Helvetica').fontSize(8.2);
      const valH = doc.heightOfString(valText, { width: colDetW - 16 });
      const textH = Math.max(lblH, valH);
      const tickH = row.choices ? tickBoxes(row.choices, 0, 0, colDetW - 16, false) : 0;
      const rowH = Math.max(blank ? 22 : 19, Math.ceil(textH) + 8, tickH + 8);
      if (y + rowH > 775) {
        doc.addPage();
        y = 34;
      }
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      doc.rect(left, y, contentW, rowH).fillAndStroke(bg, '#cbd5e1');
      doc.moveTo(left + colSrW, y).lineTo(left + colSrW, y + rowH).strokeColor('#cbd5e1').stroke();
      doc.moveTo(left + colSrW + colDescW, y).lineTo(left + colSrW + colDescW, y + rowH).stroke();

      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(8)
        .text(String(idx + 1), left + 4, y + 5, { width: colSrW - 8, align: 'center' });
      doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(8.2)
        .text(lblText, left + colSrW + 8, y + 5, { width: colDescW - 16 });
      doc.fillColor('#0f172a').font('Helvetica').fontSize(8.2)
        .text(valText, left + colSrW + colDescW + 8, y + 5, { width: colDetW - 16 });
      if (row.choices) tickBoxes(row.choices, left + colSrW + colDescW + 8, y + 6, colDetW - 16, true);
      y += rowH;
    });

    // 4. SCOPE OF SUPPLY / LCS STRUCTURE SECTION
    const scopeRows = Array.isArray(data.scopeRows) ? data.scopeRows : [];
    if (scopeRows.length) {
      y += 10;
      if (y > 720) { doc.addPage(); y = 34; }
      drawSectionHeader(data.scopeTitle || 'SCOPE OF SUPPLY', '#fed7aa', '#7c2d12');
      const halfW = contentW / 2;
      for (let i = 0; i < scopeRows.length; i += 2) {
        if (y + 20 > 775) { doc.addPage(); y = 34; }
        const pair = [scopeRows[i], scopeRows[i + 1]];
        pair.forEach((cell, cIdx) => {
          const cx = left + (cIdx * halfW);
          doc.rect(cx, y, halfW, 20).fillAndStroke('#ffffff', '#cbd5e1');
          if (cell && blank) {
            doc.fillColor('#334155').font('Helvetica-Bold').fontSize(8)
              .text(cell.label, cx + 8, y + 6, { width: halfW - 125, ellipsis: true, lineBreak: false });
            tickBoxes(['Vendor', 'Customer'], cx + halfW - 112, y + 6, 112, true);
          } else if (cell) {
            doc.fillColor('#334155').font('Helvetica-Bold').fontSize(8)
              .text(cell.label, cx + 8, y + 5.5, { width: halfW - 115, ellipsis: true, lineBreak: false });
            const isVendor = /vendor|our/i.test(String(cell.value || '')) && !/customer/i.test(String(cell.value || ''));
            doc.fillColor(isVendor ? '#15803d' : '#9a3412').font('Helvetica-Bold').fontSize(8)
              .text(String(cell.value || '-'), cx + halfW - 104, y + 5.5, { width: 96, align: 'right', ellipsis: true });
          }
        });
        y += 20;
      }
    }

    // 5. ADDITIONAL REMARKS / NOTES
    const extraRemarks = String(data.remarks || '').trim();
    if (extraRemarks) {
      y += 10;
      const rH = Math.max(32, Math.ceil(doc.heightOfString(extraRemarks, { width: contentW - 16 })) + 22);
      if (y + rH > 775) { doc.addPage(); y = 34; }
      doc.roundedRect(left, y, contentW, rH, 4).fillAndStroke('#fffbeb', '#fde68a');
      doc.fillColor('#92400e').font('Helvetica-Bold').fontSize(7.8).text('REMARKS / ADDITIONAL REQUIREMENTS:', left + 8, y + 6);
      doc.fillColor('#1e293b').font('Helvetica').fontSize(8).text(extraRemarks, left + 8, y + 18, { width: contentW - 16 });
      y += rH;
    }

    if (blank) {
      y += 10;
      const rH = Math.max(60, Math.min(110, 785 - y));
      doc.roundedRect(left, y, contentW, rH, 4).fillAndStroke('#fffbeb', '#fde68a');
      doc.fillColor('#92400e').font('Helvetica-Bold').fontSize(7.8).text('REMARKS / ADDITIONAL REQUIREMENTS:', left + 8, y + 6);
      y += rH;
    }

    // 6. FOOTER ON ALL PAGES
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const savedBottomMargin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const fy = doc.page.height - 26;
      doc.moveTo(left, fy - 4).lineTo(right, fy - 4).lineWidth(0.5).strokeColor('#cbd5e1').stroke();
      doc.fillColor('#64748b').font('Helvetica').fontSize(7)
        .text(
          `Malgudi Cranes & Equipments Pvt. Ltd. · www.malgudicranes.com · ${blank ? '' : `Printed: ${todayGenerated} · `}Page ${i + 1} of ${range.count}`,
          left, fy, { width: contentW, align: 'center', lineBreak: false }
        );
      doc.page.margins.bottom = savedBottomMargin;
    }

    doc.end();
  });
}

module.exports = {
  renderRfqSheetPdfBuffer,
  formatAutoDate,
  pickDefaultProductImage
};

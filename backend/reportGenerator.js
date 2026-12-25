const LeadStages = require('../frontend/shared/lead-stages');
const ProjectPriority = require('../frontend/shared/project-priority');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const SHARED_DIR = path.resolve(__dirname, '../frontend/shared');
const LOGO_PATH = path.join(SHARED_DIR, 'malgudi_logo.jpg');

function fmtInr(val) {
  const n = Number(val) || 0;
  if (!n) return '₹0';
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtInrPlain(val) {
  const n = Number(val) || 0;
  if (!n) return 'Rs. 0';
  if (n >= 10000000) return `Rs. ${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `Rs. ${(n / 100000).toFixed(2)} L`;
  return `Rs. ${n.toLocaleString('en-IN')}`;
}

// Amounts may be stored as text, e.g. "₹43,00,000.00"
function parseAmount(val) {
  const n = Number(typeof val === 'string' ? val.replace(/[₹,\s]/g, '') : val);
  return Number.isFinite(n) ? n : 0;
}

function fmtPrettyDate(raw) {
  const s = String(raw || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || '-';
  const [y, m, d] = s.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')}-${months[m - 1]}-${y}`;
}

function computeReportAnalytics(leads = [], opts = {}) {
  const total = leads.length;
  const isWon = s => s === 'WIN';
  const isLost = s => s === 'LOST';
  const isQuoted = (s) => /quotation\s*shared/i.test(String(s || '').trim()) || isWon(s);
  const isPendingQuote = s => s === 'QUOTATION REQ.';

  let quotedCount = 0, quotedVal = 0, wonCount = 0, orderVal = 0, pendingQuoteCount = 0;
  let openCount = 0, openQuotedVal = 0, lostCount = 0, lostQuotedVal = 0;
  let revisedLeadsCount = 0, totalRevisionsCount = 0, revisedQuotedVal = 0;
  let minDate = '', maxDate = '';
  let topOpenLead = null;

  const stageSummary = {
    'Open / Active (New & In-Progress)': { count: 0, qv: 0, ov: 0 },
    'Quotation Requested (Pending Quote)': { count: 0, qv: 0, ov: 0 },
    'Quotation Shared (Open Pipeline)': { count: 0, qv: 0, ov: 0 },
    'Orders Won (WIN / Project / Dispatched)': { count: 0, qv: 0, ov: 0 },
    'Lost / Regret / Dropped': { count: 0, qv: 0, ov: 0 }
  };

  const statusMap = {};
  const prodMap = {};
  const sourceMap = {};
  const ownerMap = {};
  const stateMap = {};
  const monthMap = {};
  const seenQuoteKeys = new Set();
  const seenOrderKeys = new Set();

  const getQuoteKey = (l, idx) => {
    const rf = String(l['Quotation File'] || l['Quotation File Name'] || '').trim().replace(/^Quote_Sr\d+_\d+_/i, '').toLowerCase();
    if (rf) return `file:${rf}`;
    const rn = String(l['Quotation No'] || '').trim().toLowerCase();
    // Placeholders without a digit ("-", "AS PER OLD PO", "NA") are not real quotation numbers
    if (/\d/.test(rn)) return `qno:${rn}`;
    return `id:${l.id || (String(l.FY || '') + '_' + String(l.Sr || idx))}`;
  };

  for (let idx = 0; idx < leads.length; idx++) {
    const l = leads[idx];
    const st = LeadStages.stage(l) || 'Unspecified';
    const rawQv = parseAmount(l['Quotation Shared Value']);
    const rawOv = parseAmount(l['Order Value']);
    const qKey = getQuoteKey(l, idx);
    const qv = (rawQv > 0 && seenQuoteKeys.has(qKey)) ? 0 : (rawQv > 0 ? (seenQuoteKeys.add(qKey), rawQv) : 0);
    // The same order can be on two leads with different quote files, so also match on quotation number
    const qNo = String(l['Quotation No'] || '').trim().toLowerCase();
    const orderKeys = /\d/.test(qNo) ? [qKey, `qno:${qNo}`] : [qKey];
    const ov = (rawOv > 0 && !orderKeys.some(k => seenOrderKeys.has(k))) ? rawOv : 0;
    if (rawOv > 0) orderKeys.forEach(k => seenOrderKeys.add(k));
    const prod = String(l['Product Type'] || 'Other').trim() || 'Other';
    const src = String(l['Lead Source'] || 'Direct').trim() || 'Direct';
    const owner = String(l['Lead Owner'] || 'SALES').trim() || 'SALES';
    const state = String(l.State || 'Unspecified').trim() || 'Unspecified';
    const dtFull = String(l.Date || '').trim().slice(0, 10);
    const dt = dtFull.slice(0, 7);

    if (/^\d{4}-\d{2}-\d{2}$/.test(dtFull)) {
      if (!minDate || dtFull < minDate) minDate = dtFull;
      if (!maxDate || dtFull > maxDate) maxDate = dtFull;
    }

    if (isQuoted(st)) { quotedCount++; quotedVal += qv; }
    // Track Revised Quotations (R1, R2, ... from Quotation Revision, Quotation No, or Quotation History)
    const revStr = String(l['Quotation Revision'] || '').trim();
    const qnStr = String(l['Quotation No'] || '').trim();
    const revFromField = (revStr.match(/^R([1-9]\d*)$/i) || [])[1];
    const revFromNo = (qnStr.match(/(?:^|[-_\s])R([1-9]\d*)(?:[-_\s]|$)/i) || [])[1];
    const histLen = Array.isArray(l['Quotation History']) ? l['Quotation History'].length : 0;
    const revNum = Math.max(Number(revFromField || 0), Number(revFromNo || 0), histLen);
    if (revNum > 0) {
      revisedLeadsCount++;
      totalRevisionsCount += revNum;
      revisedQuotedVal += qv;
    }
    if (isWon(st)) {
      wonCount++; orderVal += ov;
      stageSummary['Orders Won (WIN / Project / Dispatched)'].count++;
      stageSummary['Orders Won (WIN / Project / Dispatched)'].qv += qv;
      stageSummary['Orders Won (WIN / Project / Dispatched)'].ov += ov;
    } else if (isLost(st)) {
      lostCount++; lostQuotedVal += qv;
      stageSummary['Lost / Regret / Dropped'].count++;
      stageSummary['Lost / Regret / Dropped'].qv += qv;
    } else {
      openCount++; openQuotedVal += qv;
      if (isPendingQuote(st)) {
        pendingQuoteCount++;
        stageSummary['Quotation Requested (Pending Quote)'].count++;
        stageSummary['Quotation Requested (Pending Quote)'].qv += qv;
      } else if (/quotation\s*shared/i.test(st)) {
        stageSummary['Quotation Shared (Open Pipeline)'].count++;
        stageSummary['Quotation Shared (Open Pipeline)'].qv += qv;
        if (!topOpenLead || qv > topOpenLead.qv) {
          topOpenLead = { company: l['Company Name'] || '-', qv, prod };
        }
      } else {
        stageSummary['Open / Active (New & In-Progress)'].count++;
        stageSummary['Open / Active (New & In-Progress)'].qv += qv;
      }
    }

    statusMap[st] = (statusMap[st] || 0) + 1;

    if (!prodMap[prod]) prodMap[prod] = { count: 0, won: 0, qv: 0, ov: 0 };
    prodMap[prod].count++; prodMap[prod].qv += qv;
    if (isWon(st)) { prodMap[prod].won++; prodMap[prod].ov += ov; }

    if (!sourceMap[src]) sourceMap[src] = { count: 0, won: 0, qv: 0, ov: 0 };
    sourceMap[src].count++; sourceMap[src].qv += qv;
    if (isWon(st)) { sourceMap[src].won++; sourceMap[src].ov += ov; }

    if (!ownerMap[owner]) ownerMap[owner] = { count: 0, quoted: 0, won: 0, qv: 0, ov: 0 };
    ownerMap[owner].count++; ownerMap[owner].qv += qv;
    if (isQuoted(st)) ownerMap[owner].quoted++;
    if (isWon(st)) { ownerMap[owner].won++; ownerMap[owner].ov += ov; }

    stateMap[state] = (stateMap[state] || 0) + 1;

    if (/^\d{4}-\d{2}$/.test(dt)) {
      if (!monthMap[dt]) monthMap[dt] = { total: 0, won: 0, ov: 0 };
      monthMap[dt].total++;
      if (isWon(st)) { monthMap[dt].won++; monthMap[dt].ov += ov; }
    }
  }

  const sortDesc = (obj, key) => Object.entries(obj).sort((a, b) => (key ? b[1][key] - a[1][key] : b[1] - a[1]));
  const statusList = sortDesc(statusMap);
  const prodList = sortDesc(prodMap, 'count').slice(0, 8);
  const sourceList = sortDesc(sourceMap, 'count').slice(0, 8);
  const ownerList = sortDesc(ownerMap, 'count').slice(0, 8);
  const stateList = sortDesc(stateMap).slice(0, 8);
  const monthList = Object.entries(monthMap).sort((a, b) => a[0].localeCompare(b[0])).slice(-12);

  const winRateTotal = total ? ((wonCount / total) * 100).toFixed(1) : '0.0';
  const winRateQuoted = quotedCount ? ((wonCount / quotedCount) * 100).toFixed(1) : '0.0';
  const avgDealSize = wonCount ? Math.round(orderVal / wonCount) : 0;

  const effectiveFrom = opts.dateFrom ? fmtPrettyDate(opts.dateFrom) : (minDate ? fmtPrettyDate(minDate) : 'Start');
  const effectiveTo = opts.dateTo ? fmtPrettyDate(opts.dateTo) : (maxDate ? fmtPrettyDate(maxDate) : fmtPrettyDate(new Date().toISOString().slice(0, 10)));

  const topSource = sourceList[0] ? `${sourceList[0][0]} (${sourceList[0][1].count} leads, ${sourceList[0][1].won} won)` : 'N/A';
  const topProduct = prodList[0] ? `${prodList[0][0]} (${prodList[0][1].count} inquiries)` : 'N/A';
  const topOwnerByVal = [...ownerList].sort((a, b) => b[1].ov - a[1].ov)[0];
  const topState = stateList.find(([k]) => k !== 'Unspecified');

  const insights = [
    `Report Period: ${effectiveFrom} to ${effectiveTo} covering ${total} total inquiries (${openCount} Open, ${wonCount} Won, ${lostCount} Lost/Regret).`,
    `Won Orders: ${wonCount} deals worth ${fmtInrPlain(orderVal)} (Avg Deal Size: ${fmtInrPlain(avgDealSize)}).`,
    `Open Pipeline: ${openCount} active inquiries with ${fmtInrPlain(openQuotedVal)} in open quoted value (${pendingQuoteCount} awaiting quote dispatch).`,
    `Revised Quotations: ${revisedLeadsCount} lead(s) with revised quotations (${totalRevisionsCount} total revision(s) shared, value ${fmtInrPlain(revisedQuotedVal)}).`,
    `Conversion Efficiency: ${winRateQuoted}% of quoted leads won (${winRateTotal}% of all inquiries).`,
    `Top Lead Source: ${topSource} | Top Equipment: ${topProduct}.`,
    topOwnerByVal ? `Top Revenue Owner: ${topOwnerByVal[0]} (${topOwnerByVal[1].won} won, ${fmtInrPlain(topOwnerByVal[1].ov)}).` : '',
    topOpenLead ? `Largest Open Quote: ${topOpenLead.company} (${topOpenLead.prod}) at ${fmtInrPlain(topOpenLead.qv)}.` : '',
    topState ? `Top Region: ${topState[0]} (${topState[1]} inquiries).` : ''
  ].filter(Boolean);

  return {
    total, quotedCount, quotedVal, wonCount, orderVal, pendingQuoteCount,
    openCount, openQuotedVal, lostCount, lostQuotedVal, avgDealSize,
    revisedLeadsCount, totalRevisionsCount, revisedQuotedVal,
    winRateTotal, winRateQuoted, effectiveFrom, effectiveTo,
    stageSummary: Object.entries(stageSummary),
    statusList, prodList, sourceList, ownerList, stateList, monthList, insights
  };
}

function renderLeadReportPdfBuffer({ leads = [], fy = '2026-2027', filterSummary = 'All Leads', title = 'Lead Management & Pipeline Report', dateFrom = '', dateTo = '' } = {}) {
  return new Promise((resolve, reject) => {
    const a = computeReportAnalytics(leads, { dateFrom, dateTo });
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 36, bottom: 30, left: 34, right: 34 },
      bufferPages: true
    });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = 34, right = doc.page.width - 34, contentW = right - left;
    let y = 26;

    // 1. HEADER LETTERHEAD
    if (fs.existsSync(LOGO_PATH)) {
      try { doc.image(LOGO_PATH, left, y, { fit: [52, 46] }); } catch {}
    }
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(14)
      .text('MALGUDI CRANES & EQUIPMENTS PVT. LTD.', left + 60, y + 2, { width: 340, lineBreak: false });
    doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(9)
      .text(`${title}  |  Period: ${a.effectiveFrom} to ${a.effectiveTo}`, left + 60, y + 20, { width: 450, lineBreak: false });
    doc.fillColor('#64748b').font('Helvetica').fontSize(7.5)
      .text(`FY: ${fy}  |  Scope: ${filterSummary}  |  Generated: ${fmtPrettyDate(new Date().toISOString().slice(0, 10))}`, left + 60, y + 34, { width: 450, lineBreak: false });

    y += 54;
    doc.moveTo(left, y).lineTo(right, y).lineWidth(1.2).strokeColor('#1e3a8a').stroke();
    y += 12;

    // 2. KPI SUMMARY CARDS (5 cards: Total, Open, Quoted, Won, Conversion)
    const kpis = [
      { lbl: 'TOTAL LEADS', val: String(a.total), sub: `${a.pendingQuoteCount} Pending Quote`, col: '#2563eb' },
      { lbl: 'OPEN PIPELINE', val: String(a.openCount), sub: fmtInrPlain(a.openQuotedVal), col: '#0891b2' },
      { lbl: 'QUOTED VALUE', val: fmtInrPlain(a.quotedVal), sub: `${a.quotedCount} Quotes (${a.revisedLeadsCount} Revised)`, col: '#7c3aed' },
      { lbl: 'ORDERS WON', val: `${a.wonCount} (${fmtInrPlain(a.orderVal)})`, sub: `Avg ${fmtInrPlain(a.avgDealSize)}`, col: '#059669' },
      { lbl: 'WIN RATE', val: `${a.winRateQuoted}%`, sub: `${a.winRateTotal}% of Total`, col: '#d97706' }
    ];
    const cardGap = 6;
    const cardW = (contentW - cardGap * 4) / 5;
    kpis.forEach((k, i) => {
      const cx = left + i * (cardW + cardGap);
      doc.roundedRect(cx, y, cardW, 52, 5).fillAndStroke('#f8fafc', '#cbd5e1');
      doc.rect(cx, y, cardW, 4).fill(k.col);
      doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(6.4).text(k.lbl, cx + 6, y + 9, { width: cardW - 12, lineBreak: false });
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10.5).text(k.val, cx + 6, y + 21, { width: cardW - 12, lineBreak: false, ellipsis: true });
      doc.fillColor('#475569').font('Helvetica').fontSize(6.6).text(k.sub, cx + 6, y + 37, { width: cardW - 12, lineBreak: false, ellipsis: true });
    });
    y += 64;

    // 3. EXECUTIVE INSIGHTS BOX
    doc.roundedRect(left, y, contentW, 20 + a.insights.length * 13, 5).fillAndStroke('#eff6ff', '#bfdbfe');
    doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(8.5).text('KEY INSIGHTS & PIPELINE HIGHLIGHTS', left + 10, y + 6, { lineBreak: false });
    let iy = y + 20;
    a.insights.forEach(line => {
      doc.fillColor('#1e293b').font('Helvetica').fontSize(7.5).text(`•  ${line}`, left + 12, iy, { width: contentW - 24, lineBreak: false, ellipsis: true });
      iy += 13;
    });
    y += 26 + a.insights.length * 13;

    // Helper: KPI Summary Table
    const drawKpiTable = (tblTitle, headers, rows, colWidths) => {
      const needH = 38 + rows.length * 16;
      if (y + needH > doc.page.height - 36) { doc.addPage(); y = 34; }
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9).text(tblTitle, left, y, { lineBreak: false });
      y += 13;
      doc.rect(left, y, contentW, 18).fill('#1e3a8a');
      let cx = left;
      headers.forEach((h, hi) => {
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.2).text(h, cx + 5, y + 5, { width: colWidths[hi] - 8, align: hi > 0 ? 'right' : 'left', lineBreak: false });
        cx += colWidths[hi];
      });
      y += 18;
      rows.forEach((r, ri) => {
        const bg = ri % 2 === 0 ? '#ffffff' : '#f8fafc';
        doc.rect(left, y, contentW, 16).fillAndStroke(bg, '#e2e8f0');
        let rx = left;
        r.forEach((cell, ci) => {
          doc.fillColor('#1e293b').font(ci === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.2)
            .text(String(cell), rx + 5, y + 4.5, { width: colWidths[ci] - 8, align: ci > 0 ? 'right' : 'left', ellipsis: true, lineBreak: false });
          rx += colWidths[ci];
        });
        y += 16;
      });
      y += 12;
    };

    // 4. PIPELINE STAGE KPI TABLE (Open, Quoted, Won, Lost — No. & Value)
    drawKpiTable(
      '1. PIPELINE STAGE KPI SUMMARY (OPEN, QUOTED, WON & LOST)',
      ['Pipeline Stage', 'Count', '% Share', 'Quoted Value', 'Order Value'],
      [
        ...a.stageSummary.map(([name, s]) => [
          name,
          s.count,
          a.total ? `${((s.count / a.total) * 100).toFixed(1)}%` : '0.0%',
          fmtInrPlain(s.qv),
          fmtInrPlain(s.ov)
        ]),
        [
          `Revised Quotations Shared (${a.totalRevisionsCount} rev.)`,
          a.revisedLeadsCount,
          a.quotedCount ? `${((a.revisedLeadsCount / a.quotedCount) * 100).toFixed(1)}% of Q` : '0.0%',
          fmtInrPlain(a.revisedQuotedVal),
          '-'
        ]
      ],
      [215, 55, 65, 96, 96]
    );

    // 5. SALES OWNER PERFORMANCE TABLE
    drawKpiTable(
      '2. SALES OWNER PERFORMANCE KPI',
      ['Lead Owner', 'Total Leads', 'Quoted', 'Won', 'Win %', 'Order Value'],
      a.ownerList.map(([name, o]) => [
        name,
        o.count,
        o.quoted,
        o.won,
        o.count ? `${((o.won / o.count) * 100).toFixed(1)}%` : '0.0%',
        fmtInrPlain(o.ov)
      ]),
      [167, 70, 65, 55, 65, 105]
    );

    // Helper: Horizontal Bar Chart Box
    const barChartHeight = (rowCount) => 26 + Math.max(1, rowCount) * 15 + 6;
    const drawBarChart = (boxX, boxY, boxW, chartTitle, rows, barColor = '#2563eb') => {
      const boxH = barChartHeight(rows.length);
      doc.roundedRect(boxX, boxY, boxW, boxH, 5).fillAndStroke('#ffffff', '#cbd5e1');
      doc.rect(boxX, boxY, boxW, 18).fill('#f1f5f9');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8).text(chartTitle, boxX + 8, boxY + 5, { width: boxW - 16, lineBreak: false });
      const maxVal = Math.max(1, ...rows.map(r => r.val));
      let ry = boxY + 24;
      const lblW = Math.min(105, boxW * 0.42);
      const trackW = boxW - lblW - 56;
      rows.forEach(r => {
        doc.fillColor('#334155').font('Helvetica').fontSize(7.1).text(String(r.label), boxX + 8, ry + 1, { width: lblW - 4, lineBreak: false, ellipsis: true });
        doc.roundedRect(boxX + lblW + 6, ry + 2, trackW, 8, 3).fill('#e2e8f0');
        const fillW = Math.max(3, (r.val / maxVal) * trackW);
        doc.roundedRect(boxX + lblW + 6, ry + 2, fillW, 8, 3).fill(barColor);
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.1).text(String(r.valText || r.val), boxX + lblW + trackW + 10, ry + 1, { width: 40, align: 'right', lineBreak: false });
        ry += 15;
      });
      return boxH;
    };

    // 6. CHARTS ROW 1 & 2
    const halfW = (contentW - 10) / 2;
    if (y + barChartHeight(Math.max(a.statusList.length, a.prodList.length)) > doc.page.height - 36) { doc.addPage(); y = 34; }
    const h1 = drawBarChart(left, y, halfW, 'INQUIRY STATUS BREAKDOWN', a.statusList.map(([k, v]) => ({ label: k, val: v })), '#2563eb');
    const h2 = drawBarChart(left + halfW + 10, y, halfW, 'TOP PRODUCTS / EQUIPMENT', a.prodList.map(([k, v]) => ({ label: k, val: v.count })), '#7c3aed');
    y += Math.max(h1, h2) + 10;

    if (y + barChartHeight(Math.max(a.sourceList.length, a.stateList.length)) > doc.page.height - 36) { doc.addPage(); y = 34; }
    const h3 = drawBarChart(left, y, halfW, 'LEAD SOURCES', a.sourceList.map(([k, v]) => ({ label: k, val: v.count })), '#059669');
    const h4 = drawBarChart(left + halfW + 10, y, halfW, 'TOP STATES / REGIONS', a.stateList.map(([k, v]) => ({ label: k, val: v })), '#d97706');
    y += Math.max(h3, h4) + 10;

    // 7. PRODUCT & LEAD SOURCE VALUE KPI TABLES
    drawKpiTable(
      '3. PRODUCT / EQUIPMENT REVENUE & CONVERSION KPI',
      ['Product Type', 'Inquiries', 'Won', 'Quoted Value', 'Order Value'],
      a.prodList.map(([name, p]) => [name, p.count, p.won, fmtInrPlain(p.qv), fmtInrPlain(p.ov)]),
      [197, 65, 55, 105, 105]
    );

    drawKpiTable(
      '4. LEAD SOURCE ROI & CONVERSION KPI',
      ['Lead Source', 'Leads', 'Won', 'Win %', 'Quoted Value', 'Order Value'],
      a.sourceList.map(([name, s]) => [
        name, s.count, s.won,
        s.count ? `${((s.won / s.count) * 100).toFixed(1)}%` : '0.0%',
        fmtInrPlain(s.qv), fmtInrPlain(s.ov)
      ]),
      [167, 55, 50, 55, 100, 100]
    );

    // 8. MONTHLY TREND CHART
    if (a.monthList.length) {
      if (y + 135 > doc.page.height - 40) { doc.addPage(); y = 34; }
      const mBoxH = 120;
      doc.roundedRect(left, y, contentW, mBoxH, 5).fillAndStroke('#ffffff', '#cbd5e1');
      doc.rect(left, y, contentW, 18).fill('#f1f5f9');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8).text('MONTHLY INQUIRIES (BLUE) VS ORDERS WON (GREEN)', left + 8, y + 5, { lineBreak: false });
      const maxM = Math.max(1, ...a.monthList.map(([, m]) => m.total));
      const chartLeft = left + 14;
      const chartBaseY = y + mBoxH - 22;
      const maxBarH = 66;
      const slotW = (contentW - 28) / a.monthList.length;
      a.monthList.forEach(([mo, m], i) => {
        const bx = chartLeft + i * slotW + slotW * 0.18;
        const bw = Math.max(6, Math.min(20, slotW * 0.3));
        const bh1 = Math.max(2, (m.total / maxM) * maxBarH);
        const bh2 = m.won ? Math.max(2, (m.won / maxM) * maxBarH) : 0;
        doc.rect(bx, chartBaseY - bh1, bw, bh1).fill('#3b82f6');
        if (bh2) doc.rect(bx + bw + 2, chartBaseY - bh2, bw, bh2).fill('#10b981');
        doc.fillColor('#475569').font('Helvetica').fontSize(6.5).text(mo.slice(2), chartLeft + i * slotW, chartBaseY + 4, { width: slotW, align: 'center', lineBreak: false });
        doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(6.3).text(`${m.total}${m.won ? '/' + m.won : ''}`, chartLeft + i * slotW, chartBaseY - bh1 - 9, { width: slotW, align: 'center', lineBreak: false });
      });
    }

    // Footer on every page
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0; // footer sits in the margin; stops pdfkit adding blank pages
      doc.fillColor('#64748b').font('Helvetica').fontSize(7)
        .text(`Malgudi Cranes & Equipments Pvt. Ltd. — Period: ${a.effectiveFrom} to ${a.effectiveTo}  |  Page ${i + 1} of ${range.count}`,
          left, doc.page.height - 22, { width: contentW, align: 'center', lineBreak: false });
    }

    doc.end();
  });
}

function renderLeadReportWordHtml({ leads = [], fy = '2026-2027', filterSummary = 'All Leads', title = 'Lead Management & Pipeline Report', dateFrom = '', dateTo = '' } = {}) {
  const a = computeReportAnalytics(leads, { dateFrom, dateTo });
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  const barTable = (heading, rows, color) => {
    const maxV = Math.max(1, ...rows.map(r => r.val));
    return `
      <h3 style="color:#1e3a8a;margin:16px 0 6px;font-size:12pt;">${esc(heading)}</h3>
      <table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse;border-color:#cbd5e1;font-size:9.5pt;">
        <tr style="background:#f1f5f9;"><th align="left">Category</th><th align="left" width="55%">Distribution</th><th align="right" width="80">Count</th></tr>
        ${rows.map(r => {
          const pct = Math.max(4, Math.round((r.val / maxV) * 100));
          return `<tr>
            <td><b>${esc(r.label)}</b></td>
            <td><div style="background:#e2e8f0;width:100%;height:12px;"><div style="background:${color};width:${pct}%;height:12px;"></div></div></td>
            <td align="right"><b>${r.val}</b></td>
          </tr>`;
        }).join('')}
      </table>
    `;
  };

  const kpiTable = (heading, headers, rows) => `
    <h3 style="color:#1e3a8a;margin:18px 0 6px;font-size:12pt;">${esc(heading)}</h3>
    <table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse;border-color:#cbd5e1;font-size:9.5pt;">
      <tr style="background:#1e3a8a;color:#ffffff;">${headers.map((h, i) => `<th align="${i === 0 ? 'left' : 'right'}">${esc(h)}</th>`).join('')}</tr>
      ${rows.map((r, ri) => `<tr style="background:${ri % 2 === 0 ? '#ffffff' : '#f8fafc'};">${r.map((c, ci) => `<td align="${ci === 0 ? 'left' : 'right'}">${ci === 0 ? `<b>${esc(c)}</b>` : esc(c)}</td>`).join('')}</tr>`).join('')}
    </table>
  `;

  return `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; color: #0f172a; margin: 24px; }
  table { border-collapse: collapse; }
</style>
</head>
<body>
  <div style="border-bottom:3px solid #1e3a8a;padding-bottom:10px;margin-bottom:16px;">
    <h1 style="margin:0;color:#1e3a8a;font-size:18pt;">MALGUDI CRANES &amp; EQUIPMENTS PVT. LTD.</h1>
    <p style="margin:4px 0 0;color:#1e3a8a;font-size:11.5pt;"><b>${esc(title)}</b> &nbsp;|&nbsp; <b>Report Period:</b> ${esc(a.effectiveFrom)} to ${esc(a.effectiveTo)}</p>
    <p style="margin:2px 0 0;color:#475569;font-size:10pt;">FY: ${esc(fy)} &nbsp;|&nbsp; Scope: ${esc(filterSummary)} &nbsp;|&nbsp; Generated: ${esc(fmtPrettyDate(new Date().toISOString().slice(0, 10)))}</p>
  </div>

  <table width="100%" cellspacing="6" cellpadding="10" style="margin-bottom:14px;">
    <tr>
      <td width="20%" style="background:#eff6ff;border:1px solid #bfdbfe;"><div style="font-size:8pt;color:#475569;">TOTAL LEADS</div><div style="font-size:15pt;font-weight:bold;color:#1e3a8a;">${a.total}</div><div style="font-size:8.5pt;">${a.pendingQuoteCount} Pending Quote</div></td>
      <td width="20%" style="background:#ecfeff;border:1px solid #a5f3fc;"><div style="font-size:8pt;color:#475569;">OPEN PIPELINE</div><div style="font-size:15pt;font-weight:bold;color:#0e7490;">${a.openCount}</div><div style="font-size:8.5pt;">${fmtInr(a.openQuotedVal)}</div></td>
      <td width="20%" style="background:#f5f3ff;border:1px solid #ddd6fe;"><div style="font-size:8pt;color:#475569;">QUOTED VALUE</div><div style="font-size:15pt;font-weight:bold;color:#6d28d9;">${fmtInr(a.quotedVal)}</div><div style="font-size:8.5pt;">${a.quotedCount} Quotes (${a.revisedLeadsCount} Revised)</div></td>
      <td width="20%" style="background:#ecfdf5;border:1px solid #a7f3d0;"><div style="font-size:8pt;color:#475569;">ORDERS WON</div><div style="font-size:15pt;font-weight:bold;color:#047857;">${a.wonCount} (${fmtInr(a.orderVal)})</div><div style="font-size:8.5pt;">Avg ${fmtInr(a.avgDealSize)}</div></td>
      <td width="20%" style="background:#fffbeb;border:1px solid #fde68a;"><div style="font-size:8pt;color:#475569;">WIN RATE</div><div style="font-size:15pt;font-weight:bold;color:#b45309;">${a.winRateQuoted}%</div><div style="font-size:8.5pt;">${a.winRateTotal}% of Total</div></td>
    </tr>
  </table>

  <div style="background:#f8fafc;border:1px solid #cbd5e1;border-left:4px solid #2563eb;padding:12px;margin-bottom:16px;">
    <h3 style="margin:0 0 6px;color:#1e3a8a;font-size:12pt;">Key Insights &amp; Pipeline Highlights</h3>
    <ul style="margin:0;padding-left:18px;font-size:10pt;line-height:1.5;">
      ${a.insights.map(x => `<li>${esc(x)}</li>`).join('')}
    </ul>
  </div>

  ${kpiTable('1. Pipeline Stage KPI Summary (Open, Quoted, Won & Lost)', ['Pipeline Stage', 'Count', '% Share', 'Quoted Value', 'Order Value'],
    [
      ...a.stageSummary.map(([name, s]) => [name, s.count, a.total ? `${((s.count / a.total) * 100).toFixed(1)}%` : '0.0%', fmtInr(s.qv), fmtInr(s.ov)]),
      [`Revised Quotations Shared (${a.totalRevisionsCount} rev.)`, a.revisedLeadsCount, a.quotedCount ? `${((a.revisedLeadsCount / a.quotedCount) * 100).toFixed(1)}% of Q` : '0.0%', fmtInr(a.revisedQuotedVal), '-']
    ])}

  ${kpiTable('2. Sales Owner Performance KPI', ['Lead Owner', 'Total Leads', 'Quoted', 'Won', 'Win %', 'Order Value'],
    a.ownerList.map(([name, o]) => [name, o.count, o.quoted, o.won, o.count ? `${((o.won / o.count) * 100).toFixed(1)}%` : '0.0%', fmtInr(o.ov)]))}

  ${kpiTable('3. Product / Equipment Revenue & Conversion KPI', ['Product Type', 'Inquiries', 'Won', 'Quoted Value', 'Order Value'],
    a.prodList.map(([name, p]) => [name, p.count, p.won, fmtInr(p.qv), fmtInr(p.ov)]))}

  ${kpiTable('4. Lead Source ROI & Conversion KPI', ['Lead Source', 'Leads', 'Won', 'Win %', 'Quoted Value', 'Order Value'],
    a.sourceList.map(([name, s]) => [name, s.count, s.won, s.count ? `${((s.won / s.count) * 100).toFixed(1)}%` : '0.0%', fmtInr(s.qv), fmtInr(s.ov)]))}

  ${barTable('Inquiry Status Breakdown', a.statusList.map(([k, v]) => ({ label: k, val: v })), '#2563eb')}
  ${barTable('Top States / Regions', a.stateList.map(([k, v]) => ({ label: k, val: v })), '#d97706')}
</body>
</html>`;
}

function computeProjectReportAnalytics(projects = [], today = ProjectPriority.today()) {
  const completed = project => ['COMPLETED', 'DELIVERED', 'DISPATCHED'].includes(
    String(project.statusOverride || project.status || '').trim().toUpperCase()
  ) || project.workflowPhase === 'Closed';
  const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '').slice(0, 10));
  const activeProjects = projects.filter(project => !completed(project));
  const overdueProjects = activeProjects.filter(project =>
    validDate(project.expectedDelivery) && String(project.expectedDelivery).slice(0, 10) < today
  );
  const dueSoonProjects = activeProjects.filter(project => {
    const delivery = String(project.expectedDelivery || '').slice(0, 10);
    if (!validDate(delivery) || delivery < today) return false;
    const limit = new Date(`${today}T00:00:00.000Z`);
    limit.setUTCDate(limit.getUTCDate() + 30);
    return delivery <= limit.toISOString().slice(0, 10);
  });
  const missingDeliveryCount = projects.filter(project => !validDate(project.expectedDelivery)).length;
  const progressValues = projects.map(project => Number(project.progress)).filter(Number.isFinite);
  const averageProgress = progressValues.length
    ? Math.round(progressValues.reduce((sum, value) => sum + value, 0) / progressValues.length)
    : 0;
  const countBy = selector => {
    const map = new Map();
    projects.forEach(project => {
      const key = String(selector(project) || 'Unspecified').trim() || 'Unspecified';
      map.set(key, (map.get(key) || 0) + 1);
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const statusList = countBy(project => project.statusOverride || project.status || 'Unspecified');
  const productList = countBy(project => project.productType);
  const urgentCount = activeProjects.filter(project => ProjectPriority.priority(project, today).rank === 1).length;
  const insights = [
    `${projects.length} projects are in this report: ${activeProjects.length} active and ${projects.length - activeProjects.length} completed.`,
    overdueProjects.length
      ? `${overdueProjects.length} active project(s) are past the expected dispatch date. Prioritize a delivery review.`
      : 'No active projects are past their expected dispatch date.',
    dueSoonProjects.length ? `${dueSoonProjects.length} active project(s) are due within the next 30 days.` : '',
    missingDeliveryCount ? `${missingDeliveryCount} project(s) have no expected dispatch date recorded.` : '',
    urgentCount ? `${urgentCount} active project(s) are overdue or due within seven days.` : '',
    productList[0] ? `Most represented product: ${productList[0][0]} (${productList[0][1]} project${productList[0][1] === 1 ? '' : 's'}).` : ''
  ].filter(Boolean);

  return {
    total: projects.length,
    active: activeProjects.length,
    completed: projects.length - activeProjects.length,
    overdue: overdueProjects.length,
    dueSoon: dueSoonProjects.length,
    averageProgress,
    statusList,
    productList,
    insights
  };
}

function renderProjectReportPdfBuffer({ projects = [], filterSummary = 'All Projects', includeData = false } = {}) {
  return new Promise((resolve, reject) => {
    const analytics = computeProjectReportAnalytics(projects);
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margins: { top: 28, bottom: 30, left: 30, right: 30 },
      bufferPages: true
    });
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = 30;
    const right = doc.page.width - 30;
    const contentW = right - left;
    const bottom = doc.page.height - 34;
    const generated = fmtPrettyDate(new Date().toISOString().slice(0, 10));
    const showValue = projects.some(project => project.projectValueInr != null);

    const drawHeader = (scope, subtitle = '') => {
      let textX = left;
      if (fs.existsSync(LOGO_PATH)) {
        doc.image(LOGO_PATH, left, 20, { fit: [46, 42] });
        textX += 54;
      }
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(13)
        .text('MALGUDI CRANES & EQUIPMENTS PVT. LTD.', textX, 20, { width: right - textX, lineBreak: false });
      doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(9)
        .text('Project Execution Report', textX, 38, { width: right - textX, lineBreak: false });
      doc.fillColor('#64748b').font('Helvetica').fontSize(7.5)
        .text(`Scope: ${filterSummary}  |  ${scope}  |  Generated: ${generated}`, textX, 52, { width: right - textX, lineBreak: false, ellipsis: true });
      if (subtitle) {
        doc.fillColor('#334155').font('Helvetica-Bold').fontSize(8)
          .text(subtitle, left, 72, { width: contentW, lineBreak: false });
      }
      doc.moveTo(left, subtitle ? 88 : 68).lineTo(right, subtitle ? 88 : 68).lineWidth(1.2).strokeColor('#1e3a8a').stroke();
      return subtitle ? 98 : 78;
    };

    let y = drawHeader(includeData ? 'Insights + Project Data' : 'Insights Only');
    const kpis = [
      { label: 'TOTAL PROJECTS', value: analytics.total, color: '#2563eb' },
      { label: 'ACTIVE', value: analytics.active, color: '#0891b2' },
      { label: 'COMPLETED', value: analytics.completed, color: '#059669' },
      { label: 'OVERDUE', value: analytics.overdue, color: '#dc2626' },
      { label: 'AVG. PROGRESS', value: `${analytics.averageProgress}%`, color: '#7c3aed' }
    ];
    const gap = 7;
    const cardW = (contentW - gap * (kpis.length - 1)) / kpis.length;
    kpis.forEach((card, index) => {
      const x = left + index * (cardW + gap);
      doc.roundedRect(x, y, cardW, 47, 5).fillAndStroke('#f8fafc', '#cbd5e1');
      doc.rect(x, y, cardW, 4).fill(card.color);
      doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(6.5)
        .text(card.label, x + 7, y + 10, { width: cardW - 14, lineBreak: false });
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(14)
        .text(String(card.value), x + 7, y + 23, { width: cardW - 14, lineBreak: false });
    });
    y += 59;

    const insightH = 25 + analytics.insights.length * 13;
    doc.roundedRect(left, y, contentW, insightH, 5).fillAndStroke('#eff6ff', '#bfdbfe');
    doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(8.5)
      .text('KEY INSIGHTS & DELIVERY HIGHLIGHTS', left + 10, y + 7, { lineBreak: false });
    analytics.insights.forEach((line, index) => {
      doc.fillColor('#1e293b').font('Helvetica').fontSize(7.4)
        .text(`•  ${line}`, left + 12, y + 21 + index * 13, { width: contentW - 24, lineBreak: false, ellipsis: true });
    });
    y += insightH + 10;

    const drawBreakdown = (x, boxY, width, title, rows, color) => {
      const visibleRows = rows.slice(0, 7);
      const boxH = 25 + Math.max(1, visibleRows.length) * 17;
      doc.roundedRect(x, boxY, width, boxH, 5).fillAndStroke('#ffffff', '#cbd5e1');
      doc.rect(x, boxY, width, 18).fill('#f1f5f9');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5)
        .text(title, x + 8, boxY + 5, { width: width - 16, lineBreak: false });
      const max = Math.max(1, ...visibleRows.map(([, count]) => count));
      visibleRows.forEach(([label, count], index) => {
        const rowY = boxY + 24 + index * 17;
        const labelW = Math.min(115, width * 0.38);
        const barW = width - labelW - 36;
        doc.fillColor('#334155').font('Helvetica').fontSize(6.8)
          .text(label, x + 8, rowY, { width: labelW - 4, lineBreak: false, ellipsis: true });
        doc.roundedRect(x + labelW + 4, rowY + 2, barW, 7, 3).fill('#e2e8f0');
        doc.roundedRect(x + labelW + 4, rowY + 2, Math.max(3, (count / max) * barW), 7, 3).fill(color);
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(6.8)
          .text(String(count), x + width - 24, rowY, { width: 16, align: 'right', lineBreak: false });
      });
      return boxH;
    };

    if (y + 130 > bottom) {
      doc.addPage();
      y = drawHeader(includeData ? 'Insights + Project Data' : 'Insights Only', 'PROJECT OVERVIEW');
    }
    const breakdownGap = 12;
    const breakdownW = (contentW - breakdownGap) / 2;
    const statusH = drawBreakdown(left, y, breakdownW, 'PROJECT STATUS', analytics.statusList, '#2563eb');
    const productH = drawBreakdown(left + breakdownW + breakdownGap, y, breakdownW, 'PRODUCT MIX', analytics.productList, '#7c3aed');
    y += Math.max(statusH, productH) + 10;

    if (includeData) {
      doc.addPage();
      y = drawHeader('Insights + Project Data', 'PROJECT REGISTER DATA');
      const columns = [
        { label: 'PROJECT / CUSTOMER', width: 145 },
        { label: 'PRODUCT', width: 84 },
        { label: 'TEAM / DEPT.', width: 85 },
        { label: 'PO DATE', width: 58 },
        { label: 'DISPATCH', width: 65 },
        { label: 'STATUS / STAGE', width: 90 },
        { label: 'PRIORITY', width: 52 },
        { label: 'PROGRESS', width: 48 },
        { label: 'PO / QUOTATION', width: 93 },
        ...(showValue ? [{ label: 'VALUE (INR)', width: 61 }] : [])
      ];
      const tableW = columns.reduce((sum, column) => sum + column.width, 0);
      const drawTableHeader = () => {
        doc.rect(left, y, tableW, 20).fill('#1e3a8a');
        let x = left;
        columns.forEach(column => {
          doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(6.1)
            .text(column.label, x + 3, y + 6, { width: column.width - 6, lineBreak: false, ellipsis: true });
          x += column.width;
        });
        y += 20;
      };
      drawTableHeader();
      projects.forEach((project, index) => {
        if (y + 31 > bottom) {
          doc.addPage();
          y = drawHeader('Insights + Project Data', 'PROJECT REGISTER DATA — CONTINUED');
          drawTableHeader();
        }
        const rowY = y;
        const rowH = 31;
        if (index % 2 === 1) doc.rect(left, rowY, tableW, rowH).fill('#f8fafc');
        doc.moveTo(left, rowY + rowH).lineTo(left + tableW, rowY + rowH).lineWidth(0.35).strokeColor('#cbd5e1').stroke();
        const projectInfo = [
          { main: project.projectName || '-', sub: `${project.id || ''} · ${project.clientName || ''}` },
          { main: project.productType || '-' },
          { main: project.assignedTeam || projectDepartmentForReport(project) },
          { main: fmtPrettyDate(project.poDate) },
          { main: fmtPrettyDate(project.expectedDelivery) },
          { main: project.statusOverride || project.status || '-' },
          { main: ProjectPriority.priority(project).label },
          { main: `${Math.max(0, Math.min(100, Number(project.progress) || 0))}%` },
          { main: [project.poNo, project.quoteRef].filter(Boolean).join(' / ') || '-' },
          ...(showValue ? [{ main: project.projectValueInr == null ? '-' : fmtInrPlain(project.projectValueInr) }] : [])
        ];
        let x = left;
        projectInfo.forEach((cell, cellIndex) => {
          const width = columns[cellIndex].width;
          doc.fillColor('#0f172a').font(cellIndex === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(cellIndex === 0 ? 6.2 : 6.1)
            .text(cell.main, x + 3, rowY + 4, { width: width - 6, lineBreak: false, ellipsis: true });
          if (cell.sub) {
            doc.fillColor('#64748b').font('Helvetica').fontSize(5.5)
              .text(cell.sub, x + 3, rowY + 16, { width: width - 6, lineBreak: false, ellipsis: true });
          }
          x += width;
        });
        y += rowH;
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index++) {
      doc.switchToPage(index);
      doc.fillColor('#64748b').font('Helvetica').fontSize(7)
        .text(`Malgudi Cranes & Equipments Pvt. Ltd.  |  Page ${index + 1} of ${range.count}`,
          left, doc.page.height - 20, { width: contentW, align: 'center', lineBreak: false });
    }
    doc.end();
  });
}

function projectDepartmentForReport(project) {
  if (project.workflowDepartments?.length) return project.workflowDepartments.join(' / ');
  const status = String(project.statusOverride || project.status || '').toUpperCase();
  if (['COMPLETED', 'DELIVERED', 'DISPATCHED'].includes(status) || project.workflowPhase === 'Closed') return 'Completed';
  if (project.boughtOut || status === 'IN_PURCHASE') return 'Purchase';
  if (status.includes('DESIGN') || status.includes('DWG')) return 'Design';
  if (status.includes('PRODUCTION')) return 'Production';
  if (status.includes('DISPATCH')) return 'Dispatch';
  return project.assignedTeam || 'Projects';
}

function renderProjectReportWordHtml({ projects = [], filterSummary = 'All Projects', includeData = false } = {}) {
  const analytics = computeProjectReportAnalytics(projects);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const summaryTable = (heading, rows) => `
    <h3>${esc(heading)}</h3>
    <table class="summary-table"><tr><th>Category</th><th>Projects</th></tr>
      ${rows.slice(0, 10).map(([label, count]) => `<tr><td>${esc(label)}</td><td>${count}</td></tr>`).join('')}
    </table>`;
  const showValue = projects.some(project => project.projectValueInr != null);
  const dataTable = includeData ? `
    <h2>Project Register Data</h2>
    <table class="project-table">
      <thead><tr>
        <th>Project / Customer</th><th>Product</th><th>Team / Department</th><th>PO Date</th>
        <th>Expected Dispatch</th><th>Status / Stage</th><th>Priority</th><th>Progress</th><th>PO / Quotation</th>
        ${showValue ? '<th>Value (INR)</th>' : ''}
      </tr></thead>
      <tbody>${projects.map(project => `<tr>
        <td><b>${esc(project.projectName || '-')}</b><br><span>${esc(project.id || '')} · ${esc(project.clientName || '')}</span></td>
        <td>${esc(project.productType || '-')}</td>
        <td>${esc(project.assignedTeam || projectDepartmentForReport(project))}</td>
        <td>${esc(fmtPrettyDate(project.poDate))}</td>
        <td>${esc(fmtPrettyDate(project.expectedDelivery))}</td>
        <td>${esc(project.statusOverride || project.status || '-')}</td>
        <td>${esc(ProjectPriority.priority(project).label)}</td>
        <td>${Math.max(0, Math.min(100, Number(project.progress) || 0))}%</td>
        <td>${esc([project.poNo, project.quoteRef].filter(Boolean).join(' / ') || '-')}</td>
        ${showValue ? `<td>${project.projectValueInr == null ? '-' : esc(fmtInrPlain(project.projectValueInr))}</td>` : ''}
      </tr>`).join('')}</tbody>
    </table>` : '';

  return `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>Project Execution Report</title>
<style>
  @page { size: landscape; margin: 18mm; }
  body { font-family: Calibri, Arial, sans-serif; color: #0f172a; margin: 24px; }
  h2 { color: #1e3a8a; font-size: 15pt; margin: 20px 0 8px; }
  h3 { color: #1e3a8a; font-size: 11pt; margin: 14px 0 6px; }
  .header { border-bottom: 3px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 14px; }
  .header h1 { margin: 0; color: #0f172a; font-size: 18pt; }
  .header p { margin: 4px 0 0; color: #475569; font-size: 9.5pt; }
  .kpis { width: 100%; margin: 10px 0; border-collapse: separate; border-spacing: 6px; }
  .kpis td { padding: 10px; border: 1px solid #cbd5e1; background: #f8fafc; width: 20%; }
  .kpis span { display: block; color: #64748b; font-size: 8pt; font-weight: bold; }
  .kpis strong { display: block; color: #1e3a8a; font-size: 16pt; margin-top: 3px; }
  .insights { background: #eff6ff; border: 1px solid #bfdbfe; border-left: 4px solid #2563eb; padding: 12px; }
  .insights ul { margin: 6px 0 0; padding-left: 18px; line-height: 1.5; }
  .summary-table, .project-table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
  .summary-table th, .summary-table td, .project-table th, .project-table td { border: 1px solid #cbd5e1; padding: 5px; text-align: left; vertical-align: top; }
  .summary-table th, .project-table th { background: #1e3a8a; color: #fff; }
  .project-table { font-size: 7.5pt; }
  .project-table tbody tr:nth-child(even) { background: #f8fafc; }
  .project-table span { color: #64748b; font-size: 7pt; }
</style></head>
<body>
  <div class="header">
    <h1>MALGUDI CRANES &amp; EQUIPMENTS PVT. LTD.</h1>
    <p><b>Project Execution Report</b> | Scope: ${esc(filterSummary)} | Generated: ${esc(generatedDate())}</p>
    <p>Report type: ${includeData ? 'Insights + Project Data' : 'Insights Only'}</p>
  </div>
  <table class="kpis"><tr>
    <td><span>TOTAL PROJECTS</span><strong>${analytics.total}</strong></td>
    <td><span>ACTIVE</span><strong>${analytics.active}</strong></td>
    <td><span>COMPLETED</span><strong>${analytics.completed}</strong></td>
    <td><span>OVERDUE</span><strong>${analytics.overdue}</strong></td>
    <td><span>AVG. PROGRESS</span><strong>${analytics.averageProgress}%</strong></td>
  </tr></table>
  <div class="insights"><b>Key Insights &amp; Delivery Highlights</b><ul>
    ${analytics.insights.map(line => `<li>${esc(line)}</li>`).join('')}
  </ul></div>
  ${summaryTable('Project Status Breakdown', analytics.statusList)}
  ${summaryTable('Product Mix', analytics.productList)}
  ${dataTable}
</body></html>`;
}

function generatedDate() {
  return fmtPrettyDate(new Date().toISOString().slice(0, 10));
}

module.exports = {
  computeReportAnalytics,
  computeProjectReportAnalytics,
  renderLeadReportPdfBuffer,
  renderLeadReportWordHtml,
  renderProjectReportPdfBuffer,
  renderProjectReportWordHtml
};

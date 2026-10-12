import PDFDocument from 'pdfkit';

const amount = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const money = (value) => amount(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '-' : parsed.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
};
const outstanding = (cheque) => amount(cheque.outstandingAmount ??
  (amount(cheque.amount) + amount(cheque.bounceFine) - amount(cheque.totalRecovered)));
const partyName = (cheque) => cheque.customerName || cheque.retailerName || cheque.wholesalerId?.name || cheque.retailerId?.name || '-';
const driverName = (cheque) => cheque.driverId?.name || cheque.driverName || '-';

/**
 * Render selected bounce cases in UI order. Parent balances are totalled once;
 * recovery amounts are shown as history and are never added to those totals.
 */
export const createBouncedRecoveryPDF = (cheques, recoveryMap = {}, generatedAt = new Date()) => {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margins: { top: 36, left: 36, right: 36, bottom: 18 }, bufferPages: true,
    info: { Title: 'Bounced Cheques & Recovery Report', Author: 'Mahavir Enterprises' } });
  const margin = 36;
  const width = doc.page.width - margin * 2;
  const bottom = doc.page.height - 42;
  const navy = '#1e293b';
  const muted = '#64748b';
  let y = 0;

  const text = (value, x, top, cellWidth, { bold = false, size = 8, color = navy, align = 'left' } = {}) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(color)
      .text(String(value ?? '-'), x, top, { width: cellWidth, align, lineGap: 2 });
  };
  const height = (value, cellWidth, bold = false, size = 8) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size);
    return doc.heightOfString(String(value ?? '-'), { width: cellWidth, lineGap: 2 });
  };
  const banner = (continued = false) => {
    doc.rect(margin, 26, width, 45).fill(navy);
    text('MAHAVIR ENTERPRISES', margin + 12, 34, width - 24, { bold: true, size: 17, color: '#ffffff' });
    text('Bounced Cheques & Recovery Report' + (continued ? ' | Continued' : ''), margin + 12, 56, width - 24, { size: 9, color: '#e2e8f0' });
    text(`Generated: ${date(generatedAt)} | ${cheques.length} selected cheque cases | All amounts in INR (Rs.)`, margin, 80, width, { size: 8, color: muted });
    y = 99;
  };
  const newPage = () => { doc.addPage(); banner(true); };
  const ensureSpace = (required) => { if (y + required > bottom) newPage(); };

  // Measured, wrapping rows with repeated headers when a table continues.
  const table = (columns, rows, title = '') => {
    const headerHeight = 27;
    const header = () => {
      if (title) {
        text(title, margin, y, width, { bold: true, size: 10 });
        y += 20;
      }
      doc.rect(margin, y, width, headerHeight).fill(navy);
      let x = margin;
      columns.forEach((column) => {
        text(column.label, x + 6, y + 6, column.width - 12, { bold: true, size: 7.5, color: '#ffffff', align: column.align || 'left' });
        x += column.width;
      });
      y += headerHeight;
    };
    const rowHeight = (row) => Math.max(30, ...columns.map((column, index) => height(row.cells[index], column.width - 12, !!row.bold) + 14));
    ensureSpace(headerHeight + (title ? 20 : 0) + (rows[0] ? rowHeight(rows[0]) : 30));
    header();
    rows.forEach((row, index) => {
      const rowH = rowHeight(row);
      if (y + rowH > bottom) { newPage(); header(); }
      doc.rect(margin, y, width, rowH).fill(row.fill || (index % 2 === 0 ? '#f1f5f9' : '#ffffff'));
      doc.moveTo(margin, y + rowH).lineTo(margin + width, y + rowH).lineWidth(0.4).stroke('#cbd5e1');
      let x = margin;
      columns.forEach((column, cellIndex) => {
        text(row.cells[cellIndex], x + 6, y + 7, column.width - 12, { bold: !!row.bold || column.money, color: column.money ? (column.due ? '#b91c1c' : navy) : navy, align: column.align || 'left' });
        x += column.width;
      });
      y += rowH;
    });
    y += 16;
  };

  const totals = cheques.reduce((sum, cheque) => ({
    original: sum.original + amount(cheque.amount), fine: sum.fine + amount(cheque.bounceFine),
    recovered: sum.recovered + amount(cheque.totalRecovered), due: sum.due + outstanding(cheque)
  }), { original: 0, fine: 0, recovered: 0, due: 0 });
  banner();
  [ ['Original Amount', totals.original], ['Bounce Fines', totals.fine], ['Recorded Recovered', totals.recovered], ['Outstanding', totals.due] ].forEach(([label, value], index) => {
    const gap = 10;
    const cardWidth = (width - gap * 3) / 4;
    const x = margin + (cardWidth + gap) * index;
    doc.rect(x, y, cardWidth, 51).fill('#f1f5f9');
    text(label.toUpperCase(), x + 10, y + 8, cardWidth - 20, { size: 7, bold: true, color: muted });
    text(`Rs. ${money(value)}`, x + 10, y + 25, cardWidth - 20, { size: 14, bold: true, color: index === 3 ? '#b91c1c' : navy });
  });
  y += 62;
  text('Summary totals cover selected parent cheques only. Recovery entries below are history and are not added again.', margin, y, width, { size: 8, color: muted });
  y += 23;

  const summaryColumns = [
    { label: '#', width: 26 }, { label: 'Bounce Date /\nCheque No.', width: 92 },
    { label: 'Customer / Bank', width: 175 }, { label: 'Amount', width: 88, money: true, align: 'right' },
    { label: 'Fine', width: 68, money: true, align: 'right' }, { label: 'Recovered', width: 94, money: true, align: 'right' },
    { label: 'Outstanding', width: 96, money: true, due: true, align: 'right' },
    { label: 'Recovery Status /\nDriver', width: width - 639 }
  ];
  const caseStatus = (cheque) => {
    const rebounced = (recoveryMap[String(cheque._id)] || []).some((item) => item.bounceRecoveryMethod === 'Cheque' && item.status === 'Bounced');
    return rebounced ? 'Re-bounced recovery' : outstanding(cheque) <= 0 ? 'Recovered' : amount(cheque.totalRecovered) > 0 ? 'Partial recovery' : 'Pending recovery';
  };
  table(summaryColumns, [
    ...cheques.map((cheque, index) => ({ cells: [String(index + 1), `${date(cheque.bouncedAt)}\n${cheque.chequeNumber}`, `${partyName(cheque)}\n${cheque.bankName || '-'}`,
      money(cheque.amount), money(cheque.bounceFine), money(cheque.totalRecovered), money(outstanding(cheque)), `${caseStatus(cheque)}\n${driverName(cheque)}`] })),
    { bold: true, fill: '#e2e8f0', cells: ['', 'TOTAL', `${cheques.length} selected cheques`, money(totals.original), money(totals.fine), money(totals.recovered), money(totals.due), ''] }
  ], 'SELECTED BOUNCED CHEQUES');

  // Each selected case is followed by all linked recovery levels, even when
  // the user never expanded the corresponding row in the dashboard.
  const recoveryColumns = [
    { label: 'Date', width: 84 }, { label: 'Method / Cheque / Parent', width: 146 },
    { label: 'Bank / Remarks', width: 197 }, { label: 'Amount', width: 88, money: true, align: 'right' },
    { label: 'Fine', width: 68, money: true, align: 'right' }, { label: 'Due', width: 86, money: true, due: true, align: 'right' },
    { label: 'Status / Driver', width: width - 669 }
  ];
  for (const [index, cheque] of cheques.entries()) {
    const rows = [];
    const seen = new Set([String(cheque._id)]);
    const visit = (parent, level = 0) => {
      for (const recovery of recoveryMap[String(parent._id)] || []) {
        if (seen.has(String(recovery._id))) continue;
        seen.add(String(recovery._id));
        rows.push({ cells: [date(recovery.recoveryDate || recovery.depositDate),
          `${level ? `Level ${level + 1}: ` : ''}${recovery.bounceRecoveryMethod || 'Recovery'}\n${recovery.chequeNumber || '-'}\nAgainst: ${parent.chequeNumber || '-'}`,
          `${recovery.bankName || '-'}${recovery.remarks ? `\n${recovery.remarks}` : ''}`, money(recovery.recoveryAmount ?? recovery.amount),
          recovery.status === 'Bounced' ? money(recovery.bounceFine) : '-', recovery.status === 'Bounced' ? money(outstanding(recovery)) : '-',
          `${recovery.bounceRecoveryMethod === 'Cheque' ? recovery.status || 'Pending' : 'Received'}\n${driverName(recovery)}`] });
        visit(recovery, level + 1);
      }
    };
    visit(cheque);
    const detail = `Customer: ${partyName(cheque)} | Bank: ${cheque.bankName || '-'} | Driver: ${driverName(cheque)}\nBounce reason: ${cheque.bounceReason || '-'}${cheque.remarks ? `\nRemarks: ${cheque.remarks}` : ''}`;
    const detailHeight = height(detail, width - 20, false, 8) + 16;
    ensureSpace(25 + detailHeight + 95);
    text(`${index + 1}. CHEQUE ${cheque.chequeNumber} | ${date(cheque.bouncedAt)}`, margin, y, width, { size: 11, bold: true });
    y += 24;
    doc.rect(margin, y, width, detailHeight).fill('#f8fafc');
    text(detail, margin + 10, y + 8, width - 20);
    y += detailHeight + 10;
    if (rows.length) table(recoveryColumns, rows, `RECOVERY HISTORY - CHEQUE ${cheque.chequeNumber}`);
    else {
      text('No recovery payments recorded for this cheque.', margin + 10, y, width - 20, { color: muted });
      y += 32;
    }
  }

  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index++) {
    doc.switchToPage(index);
    const footerY = doc.page.height - 28;
    doc.moveTo(margin, footerY - 7).lineTo(margin + width, footerY - 7).lineWidth(0.4).stroke('#cbd5e1');
    text('Mahavir Enterprises | Bounced & Recovery | INR (Rs.)', margin, footerY, width / 2, { size: 7, color: muted });
    text(`Page ${index + 1} of ${range.count}`, margin + width / 2, footerY, width / 2, { size: 7, color: muted, align: 'right' });
  }
  return doc;
};

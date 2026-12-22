// The invoice export follows the mobile report's party sections and five
// financial columns. Keep all drawing monochrome and all balances signed.
const number = (value) => Number.parseFloat(value) || 0;
const currency = (value) => {
  const rounded = Math.round((number(value) + Number.EPSILON) * 100) / 100;
  return `Rs. ${rounded.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
const formatDate = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '-' : parsed.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric'
  });
};

/** Create a PDF from the full filtered invoice set; the caller controls saving. */
export const createInvoiceReportPDF = async (invoices, { filters = {}, generatedAt = new Date(), unlinkedBalance } = {}) => {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setProperties({ title: 'Mahavir Enterprise - Party-wise Invoice Report', author: 'Mahavir Enterprise' });
  const margin = 12;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const pageHeight = doc.internal.pageSize.getHeight();
  const bottom = pageHeight - 18;
  const lineHeight = 4.2;
  const widths = [53, 27, 37, 34, width - 151];
  const xs = widths.map((_, index) => margin + widths.slice(0, index).reduce((sum, value) => sum + value, 0));
  const groups = new Map();
  invoices.forEach((invoice) => {
    const id = invoice.reportPartyId || invoice.customerId;
    const key = id || 'name:' + (invoice.customerName || 'Unknown');
    if (!groups.has(key)) groups.set(key, { id, name: invoice.customerName || 'Unknown', rows: [] });
    groups.get(key).rows.push(invoice);
  });
  const parties = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
  const sum = (rows, key) => rows.reduce((total, row) => total + number(row[key]), 0);
  const totals = { invoice: sum(invoices, 'invoiceAmount'), received: sum(invoices, 'creditReceivedAmount'), balance: sum(invoices, 'balanceAmount') };
  const showNet = Number.isFinite(unlinkedBalance);
  const outstanding = totals.balance + (showNet ? unlinkedBalance : 0);
  const period = filters.startDate && filters.endDate ? `${formatDate(filters.startDate)} to ${formatDate(filters.endDate)}`
    : filters.startDate ? `From ${formatDate(filters.startDate)}` : filters.endDate ? `Through ${formatDate(filters.endDate)}` : 'All dates';
  const reportTitle = filters.paymentStatus === 'outstanding' ? 'Unpaid invoices' : filters.paymentStatus === 'paid' ? 'Paid invoices'
    : filters.paymentStatus === 'advance' ? 'Advance balances' : 'Invoice report';
  const metadata = [
    `Period: ${period}`,
    filters.salesmanSearch && `Salesman: ${filters.salesmanSearch}`,
    filters.partyType && `Party type: ${filters.partyType}`,
    filters.search && `Search: ${filters.search}`,
    filters.managerSearch?.length && `MGR: ${Array.isArray(filters.managerSearch) ? filters.managerSearch.join(', ') : filters.managerSearch}`,
    filters.paymentMode && `Payment mode: ${filters.paymentMode}`,
    filters.amountSearch && `Amount: ${filters.amountSearch}`,
    (filters.bankPaymentStartDate || filters.bankPaymentEndDate) && `Receipt period: ${formatDate(filters.bankPaymentStartDate)} to ${formatDate(filters.bankPaymentEndDate)}`
  ].filter(Boolean).join(' | ');
  let y = 0;

  const font = (size = 10, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(0);
  };
  const wrap = (value, cellWidth, size = 10, bold = false) => {
    font(size, bold);
    return doc.splitTextToSize(String(value), cellWidth);
  };
  const write = (lines, x, top, { size = 10, bold = false, align = 'left', step = lineHeight } = {}) => {
    font(size, bold);
    (Array.isArray(lines) ? lines : [String(lines)]).forEach((line, index) => doc.text(line, x, top + index * step, { align }));
  };
  const rule = (top, thickness = 0.2) => {
    doc.setDrawColor(0); doc.setLineWidth(thickness); doc.line(margin, top, margin + width, top);
  };
  const tableHeader = () => {
    doc.setFillColor(0); doc.rect(margin, y, width, 9, 'F');
    ['INVOICE #', 'DATE', 'INVOICE AMOUNT', 'RECEIVED', 'OUTSTANDING'].forEach((label, index) => {
      font(8, true); doc.setTextColor(255);
      doc.text(label, index < 2 ? xs[index] + 2 : xs[index] + widths[index] - 2, y + 5.7, { align: index < 2 ? 'left' : 'right' });
    });
    y += 9;
  };
  const continuationPage = () => {
    doc.addPage();
    write('MAHAVIR ENTERPRISE', margin, 15, { size: 10, bold: true });
    write(`${reportTitle} | ${formatDate(generatedAt)}`, margin + width, 15, { size: 8, align: 'right' });
    rule(19, 0.5);
    y = 24;
    tableHeader();
  };

  // Brand and opening summary are arranged like the mobile collection report.
  doc.setFillColor(0); doc.rect(margin, 12, 10, 10, 'F');
  font(16, true); doc.setTextColor(255); doc.text('M', margin + 5, 19.6, { align: 'center' });
  write('MAHAVIR ERP', margin + 14, 16.5, { size: 10, bold: true });
  write('Credit Management', margin + 14, 21, { size: 8 });
  write('PARTY-WISE INVOICE REPORT', margin + width, 16, { size: 8, align: 'right' });
  write(formatDate(generatedAt), margin + width, 21, { size: 9, bold: true, align: 'right' });
  write(reportTitle, margin, 33, { size: 20, bold: true });
  const metaLines = wrap(metadata, width, 8.5);
  write(metaLines, margin, 40, { size: 8.5, step: 3.8 });
  y = 43 + metaLines.length * 3.8;
  rule(y, 0.75);
  y += 6;
  const gap = 3;
  const cardWidth = (width - 3 * gap) / 4;
  [ ['PARTIES', String(parties.length)], ['INVOICES', String(invoices.length)], ['INVOICE VALUE', currency(totals.invoice)], [showNet ? 'NET OUTSTANDING' : 'INVOICE BALANCE', currency(outstanding)] ]
    .forEach(([label, value], index) => {
      const x = margin + index * (cardWidth + gap);
      doc.setDrawColor(0); doc.setLineWidth(0.25); doc.rect(x, y, cardWidth, 19);
      doc.setLineWidth(index === 3 ? 0.8 : 0.4); doc.line(x, y, x + cardWidth, y);
      write(label, x + 3, y + 5.8, { size: 7.5 });
      let size = 12;
      font(size, true);
      while (doc.getTextWidth(value) > cardWidth - 6 && size > 8) { size -= 0.5; font(size, true); }
      write(value, x + 3, y + 13.5, { size, bold: true });
    });
  y += 26;
  if (showNet && unlinkedBalance) {
    write(`Invoice balance ${currency(totals.balance)} | Unlinked entries ${currency(unlinkedBalance)}`, margin, y, { size: 9 });
    y += 6;
  }
  tableHeader();

  const invoiceCells = (invoice) => {
    const balance = number(invoice.balanceAmount);
    const status = invoice.partyConflict ? 'REVIEW PARTIES'
      : Math.abs(balance) < 0.005 ? 'PAID' : balance < 0 ? 'ADVANCE' : 'DUE';
    const salesman = invoice.salesmanName || '-';
    const cells = [
      wrap(invoice.invoiceNumber || '-', widths[0] - 4, 9.5),
      wrap(formatDate(invoice.date || invoice.createdAt), widths[1] - 4, 9),
      wrap(currency(invoice.invoiceAmount), widths[2] - 4, 9.5),
      wrap(currency(invoice.creditReceivedAmount), widths[3] - 4, 9.5),
      wrap(currency(invoice.balanceAmount), widths[4] - 4, 9.5, true)
    ];
    const secondary = [wrap(`Salesman: ${salesman}`, widths[0] - 4, 7.5), [], [],
      invoice.creditReceivedDate ? wrap(`On ${formatDate(invoice.creditReceivedDate)}`, widths[3] - 4, 7.5) : [], [status]];
    const primaryHeight = Math.max(...cells.map((lines) => lines.length)) * lineHeight;
    const secondaryHeight = Math.max(...secondary.map((lines) => lines.length)) * 3.4;
    return { cells, secondary, primaryHeight, height: 4 + primaryHeight + secondaryHeight };
  };
  const partyHeading = (name, rows, continued = false) => {
    const titleLines = wrap(`${name}${continued ? ' (continued)' : ''}`, width - 6, 11.5, true);
    const types = [...new Set(rows.map((invoice) => invoice.customerType).filter(Boolean))].join(', ');
    const balance = sum(rows, 'balanceAmount');
    const sub = `${rows.length} invoice${rows.length === 1 ? '' : 's'}${types ? ` | ${types}` : ''} | Outstanding ${currency(balance)}`;
    const subLines = wrap(sub, width - 6, 8);
    const boxHeight = 5 + titleLines.length * 4.5 + subLines.length * 3.6 + 3;
    doc.setDrawColor(0); doc.setLineWidth(0.4); doc.setFillColor(245); doc.rect(margin, y, width, boxHeight, 'FD');
    write(titleLines, margin + 3, y + 5, { size: 11.5, bold: true, step: 4.5 });
    write(subLines, margin + 3, y + 5 + titleLines.length * 4.5, { size: 8, step: 3.6 });
    y += boxHeight;
  };

  for (const { id, name, rows } of parties) {
    const party = id ? `${name} (#${String(id).slice(-6)})` : name;
    rows.sort((a, b) => new Date(a.date || a.createdAt || 0) - new Date(b.date || b.createdAt || 0));
    const layouts = rows.map(invoiceCells);
    const headingHeight = 8 + wrap(party, width - 6, 11.5, true).length * 4.5 + 3.6;
    const subtotalHeight = 10;
    const groupHeight = headingHeight + layouts.reduce((total, layout) => total + layout.height, 0) + subtotalHeight + 5;
    // Keep small parties together. Large parties repeat their identity on each
    // page, and the final invoice always stays beside its subtotal.
    if ((groupHeight <= bottom - 33 && y + groupHeight > bottom) ||
      y + headingHeight + layouts[0].height + (rows.length === 1 ? subtotalHeight : 0) > bottom) continuationPage();
    partyHeading(party, rows);
    layouts.forEach((layout, index) => {
      const needed = layout.height + (index === layouts.length - 1 ? subtotalHeight : 0);
      if (y + needed > bottom) { continuationPage(); partyHeading(party, rows, true); }
      layout.cells.forEach((lines, column) => {
        const x = column < 2 ? xs[column] + 2 : xs[column] + widths[column] - 2;
        const align = column < 2 ? 'left' : 'right';
        write(lines, x, y + 4.5, { size: column === 1 ? 9 : 9.5, bold: column === 4, align });
        write(layout.secondary[column], x, y + 4.5 + layout.primaryHeight, { size: 7.5, align, step: 3.4 });
      });
      y += layout.height;
      rule(y, 0.1);
    });
    doc.setDrawColor(0); doc.setLineWidth(0.4); doc.setFillColor(245); doc.rect(margin, y, width, subtotalHeight, 'FD');
    write('PARTY TOTAL', margin + 3, y + 6.2, { size: 8, bold: true });
    [sum(rows, 'invoiceAmount'), sum(rows, 'creditReceivedAmount'), sum(rows, 'balanceAmount')].forEach((value, index) => {
      write(currency(value), xs[index + 2] + widths[index + 2] - 2, y + 6.2, { size: 9.5, bold: true, align: 'right' });
    });
    y += subtotalHeight + 5;
  }

  if (y + 25 > bottom) { continuationPage(); y += 4; }
  rule(y, 0.75);
  write(`REPORT TOTAL | ${parties.length} parties | ${invoices.length} invoices`, margin, y + 6, { size: 10, bold: true });
  const finalLabel = ['Invoice value', 'Invoice receipts', showNet ? 'Net outstanding' : 'Invoice balance'];
  [totals.invoice, totals.received, outstanding].forEach((value, index) => {
    const x = margin + index * (width / 3);
    write(finalLabel[index], x, y + 13, { size: 8 });
    write(currency(value), x, y + 19, { size: 11, bold: true });
  });
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    rule(pageHeight - 12, 0.2);
    write(`Mahavir Enterprise | Credit Management | INR (Rs.) | ${formatDate(generatedAt)}`, margin, pageHeight - 7.5, { size: 7 });
    write(`Page ${page} of ${pages}`, margin + width, pageHeight - 7.5, { size: 7, align: 'right' });
  }
  return doc;
};

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { creditDate } from './creditAnalytics.js';
import { formatDateDMY } from './excelDate.js';

const rupees = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = amount => `Rs. ${rupees.format(amount)}`;
const date = value => formatDateDMY(creditDate(value), '-');

export function downloadCreditBillPDF(bill, asOf) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', putOnlyUsedFonts: true });
  const margin = 16;
  doc.setProperties({ title: `Credit Bill ${bill.invoiceNumber}`, author: 'Mahavir Enterprise' });

  autoTable(doc, {
    margin,
    startY: 16,
    theme: 'plain',
    styles: { font: 'helvetica', textColor: [30, 41, 59], cellPadding: 4, overflow: 'linebreak' },
    body: [
      [{ content: 'MAHAVIR ENTERPRISE', colSpan: 2, styles: { textColor: [71, 85, 105], fontSize: 10, fontStyle: 'bold' } }],
      [{ content: 'Credit Bill Summary', colSpan: 2, styles: { fontSize: 19, fontStyle: 'bold' } }],
      ['Invoice number', bill.invoiceNumber],
      ['Party', bill.customerName],
      ['Party type', bill.customerType || '-'],
      ['Credit date', date(bill.date)],
      ['Age', bill.age == null ? '-' : `${bill.age} days`],
      ['Balance as of', date(asOf)],
      ['Last received', date(bill.creditReceivedDate)]
    ],
    columnStyles: { 0: { cellWidth: 53, textColor: [71, 85, 105] } }
  });

  autoTable(doc, {
    margin,
    startY: doc.lastAutoTable.finalY + 7,
    theme: 'plain',
    styles: { cellPadding: 4, textColor: [30, 41, 59] },
    columnStyles: { 0: { cellWidth: 53 }, 1: { halign: 'right' } },
    body: [
      ['Credit given', money(bill.invoiceAmount)],
      ['Amount received', money(bill.receivedAmount)],
      ['Balance due', money(bill.balanceAmount)].map(content => ({
        content, styles: { fillColor: [241, 245, 249], fontStyle: 'bold' }
      }))
    ]
  });

  const reference = String(bill.invoiceNumber || '').replace(/[^a-z0-9._-]+/gi, '-').slice(0, 80);
  doc.save(`Credit-Bill-${reference || 'summary'}.pdf`);
}

import * as XLSX from 'xlsx';
import { creditDate } from './creditAnalytics.js';
import { formatDateDMY } from './excelDate.js';

const dateCell = date => formatDateDMY(creditDate(date));

export function downloadCreditAnalytics(reportRows, view, asOf, ageBand = '') {
  const isBills = view === 'bills';
  const rows = isBills ? reportRows.map(bill => ({
    'Invoice No.': bill.invoiceNumber,
    'Credit Date': dateCell(bill.date),
    'Age (days)': bill.age,
    'Party': bill.customerName,
    'Party Type': bill.customerType,
    'Credit Given': bill.invoiceAmount,
    'Received': bill.receivedAmount,
    'Balance Due': bill.balanceAmount,
    'Last Received Date': dateCell(bill.creditReceivedDate),
    'Salesman': bill.salesmanName,
    'MGR / Route': bill.managerName,
    'Remarks': bill.remarks,
    'Review': bill.partyConflict ? 'Review party assignment' : ''
  })) : reportRows.map(party => ({
    'Party': party.customerName,
    'Party Type': party.customerType,
    'Bills': party.billCount,
    'Credit Given': party.creditGiven,
    'Received': party.received,
    'Open Bill Balance': party.openBalance,
    'Bills Over 7 Days': party.agedCount,
    'Balance Over 7 Days': party.agedBalance
  }));
  if (!rows.length) return;

  const totals = rows.reduce((sum, row) => {
    sum.total += row['Credit Given'];
    sum.received += row.Received;
    sum.balance += isBills ? row['Balance Due'] : row['Open Bill Balance'];
    sum.aged += row['Balance Over 7 Days'] || 0;
    sum.bills += row.Bills || 0;
    sum.agedBills += row['Bills Over 7 Days'] || 0;
    return sum;
  }, { total: 0, received: 0, balance: 0, aged: 0, bills: 0, agedBills: 0 });
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!autofilter'] = { ref: worksheet['!ref'] };
  worksheet['!cols'] = (isBills ? [21, 14, 12, 34, 15, 16, 15, 16, 19, 23, 24, 45, 27]
    : [34, 17, 12, 17, 15, 20, 18, 21]).map(wch => ({ wch }));
  XLSX.utils.sheet_add_json(worksheet, [isBills ? {
    'Party': 'TOTAL', 'Credit Given': totals.total, 'Received': totals.received, 'Balance Due': totals.balance
  } : {
    'Party': 'TOTAL', 'Bills': totals.bills, 'Credit Given': totals.total, 'Received': totals.received,
    'Open Bill Balance': totals.balance, 'Bills Over 7 Days': totals.agedBills, 'Balance Over 7 Days': totals.aged
  }], { header: Object.keys(rows[0]), skipHeader: true, origin: -1 });

  const book = XLSX.utils.book_new();
  const reportName = isBills ? (ageBand ? 'Outstanding Bills' : 'Bills Over 7 Days') : 'Credit by Party';
  const filename = isBills ? (ageBand ? 'Outstanding' : 'Follow-up') : 'By-Party';
  XLSX.utils.book_append_sheet(book, worksheet, reportName);
  XLSX.writeFile(book, `Credit-${filename}-${asOf}.xlsx`);
}

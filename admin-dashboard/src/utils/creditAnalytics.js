const istDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
});
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
export const CREDIT_FOLLOW_UP_DAYS = 7;

export function creditDate(value) {
  if (!value) return '';
  if (typeof value === 'string' && isoDatePattern.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : istDate.format(date);
}

const money = value => Number(value) || 0;
const isOpen = value => Math.round(value * 100) > 0;

export const agingBands = [
  { label: '0–7 days', min: 0, max: CREDIT_FOLLOW_UP_DAYS },
  { label: '8–15 days', min: CREDIT_FOLLOW_UP_DAYS + 1, max: 15 },
  { label: '16–30 days', min: 16, max: 30 },
  { label: '31–60 days', min: 31, max: 60 },
  { label: '61+ days', min: 61, max: Infinity }
];

export const isInAgeBand = (age, band) => age != null && age >= band.min && age <= band.max;

export function summarizeCreditParties(bills) {
  const parties = new Map();
  for (const bill of bills) {
    const party = parties.get(bill.partyKey) || {
      partyKey: bill.partyKey, customerName: bill.customerName, customerType: bill.customerType,
      billCount: 0, creditGiven: 0, received: 0, openBalance: 0, agedBalance: 0, agedCount: 0
    };
    party.billCount++;
    party.creditGiven += bill.invoiceAmount;
    party.received += bill.receivedAmount;
    if (bill.isOpen) party.openBalance += bill.balanceAmount;
    if (bill.needsFollowUp) {
      party.agedBalance += bill.balanceAmount;
      party.agedCount++;
    }
    if (!parties.has(bill.partyKey)) parties.set(bill.partyKey, party);
  }
  return [...parties.values()].sort((a, b) => b.agedBalance - a.agedBalance || b.openBalance - a.openBalance ||
    a.customerName.localeCompare(b.customerName));
}

export function buildCreditAnalytics(invoices, asOf) {
  const today = Date.parse(asOf);
  const totals = { creditGiven: 0, received: 0, openBalance: 0, agedBalance: 0 };
  const aging = agingBands.map(band => ({ ...band, count: 0, balance: 0 }));
  const undated = { label: 'Date unavailable', count: 0, balance: 0 };
  const bills = invoices.map((invoice, index) => {
    const date = creditDate(invoice.createdAt) || creditDate(invoice.date);
    const elapsed = (today - Date.parse(date)) / DAY_MS;
    const age = Number.isFinite(elapsed) ? Math.max(0, elapsed) : null;
    const customerName = String(invoice.customerName || '').trim() || 'Unknown party';
    const customerType = invoice.customerType || '';
    const partyKey = String(invoice.reportPartyId || invoice.customerId || `${customerType}:${customerName.toLowerCase()}`);
    const invoiceAmount = money(invoice.invoiceAmount);
    const receivedAmount = money(invoice.creditReceivedAmount);
    const balanceAmount = money(invoice.balanceAmount ?? invoiceAmount - receivedAmount);
    const open = isOpen(balanceAmount);
    const needsFollowUp = open && age != null && age > CREDIT_FOLLOW_UP_DAYS;
    totals.creditGiven += invoiceAmount;
    totals.received += receivedAmount;
    if (open) {
      totals.openBalance += balanceAmount;
      const bucket = aging.find(band => isInAgeBand(age, band)) || undated;
      bucket.count++;
      bucket.balance += balanceAmount;
    }
    if (needsFollowUp) totals.agedBalance += balanceAmount;
    return {
      ...invoice, key: invoice.reportBillId || index, date, age, customerName, customerType, partyKey,
      invoiceAmount, receivedAmount, balanceAmount, isOpen: open, needsFollowUp
    };
  });
  const openBills = bills.filter(bill => bill.isOpen);
  return { totals, parties: summarizeCreditParties(bills), openBills, aging: undated.count ? [...aging, undated] : aging };
}

export function compareCreditBills(a, b, order) {
  if ((a.age == null) !== (b.age == null)) return a.age == null ? 1 : -1;
  const ageDifference = order === 'newest' ? a.age - b.age : b.age - a.age;
  return ageDifference || b.balanceAmount - a.balanceAmount || String(a.invoiceNumber).localeCompare(String(b.invoiceNumber));
}

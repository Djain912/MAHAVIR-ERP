import CreditLedger from '../models/CreditLedger.js';
import CreditManagement from '../models/CreditManagement.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import CounterSaleCustomer from '../models/CounterSaleCustomer.js';

// Only explicit customer links establish identity. A shared name or phone is not proof.
export function partyLinks(counters, masters) {
  const links = new Map();
  for (const row of counters) {
    if (row.originalCustomerId) links.set(String(row._id), String(row.originalCustomerId));
  }
  for (const row of masters) {
    const counter = row.counterSaleCustomerId;
    if (counter && !links.has(String(counter))) links.set(String(counter), String(row._id));
  }
  return links;
}

export const partyKey = (links, id, name) => id
  ? links.get(String(id)) || String(id)
  : 'name:' + (name || '').trim().toLowerCase();

export async function loadPartyLinks() {
  const [counters, retailers, wholesalers] = await Promise.all([
    CounterSaleCustomer.find().select('originalCustomerId').lean(),
    Retailer.find({ counterSaleCustomerId: { $ne: null } }).select('counterSaleCustomerId').lean(),
    Wholesaler.find({ counterSaleCustomerId: { $ne: null } }).select('counterSaleCustomerId').lean()
  ]);
  return partyLinks(counters, [...retailers, ...wholesalers]);
}

const amountFor = (...types) => ({
  $sum: { $cond: [{ $in: ['$transactionType', types] }, { $abs: '$amount' }, 0] }
});

export const creditSums = {
  totalGiven: amountFor('CREDIT_GIVEN'),
  totalReceived: amountFor('CREDIT_RECEIVED', 'BILL_CANCELLED'),
  bounceReversals: amountFor('CHEQUE_BOUNCE'),
  applied: amountFor('ADVANCE_APPLIED'),
  adjustments: { $sum: { $cond: [{ $eq: ['$transactionType', 'ADJUSTMENT'] }, '$amount', 0] } }
};

export const netReceived = row => row.totalReceived - row.bounceReversals - row.applied - (row.adjustments ?? 0);
export const roundMoney = value => Math.round(value * 100) / 100;

// The bill owns its linked receipts, even when a counter order still points
// at the original party. A reused invoice number is not a unique bill.
const ownership = {
  billCount: { $sum: { $cond: [{ $eq: ['$transactionType', 'CREDIT_GIVEN'] }, 1, 0] } },
  owner: { $max: { $cond: [
    { $eq: ['$transactionType', 'CREDIT_GIVEN'] },
    { date: '$createdAt', entry: '$_id', id: '$customerId', name: '$customerName', type: '$customerType' }, null
  ] } }
};

export function uniqueOwner(bill) {
  if (!bill?._id || bill.billCount !== 1 || !bill.owner?.id) return null;
  return { customerId: bill.owner.id, customerName: bill.owner.name, customerType: bill.owner.type };
}

export async function invoiceOwner(invoiceNumber) {
  if (typeof invoiceNumber !== 'string' || !invoiceNumber.trim()) return null;
  const bills = await CreditLedger.find({ invoiceNumber: invoiceNumber.trim(), transactionType: 'CREDIT_GIVEN' })
    .select('customerId customerName customerType -_id').limit(2).lean();
  if (bills.length !== 1 || !bills[0].customerId) return null;
  const { customerId, customerName, customerType } = bills[0];
  return { customerId, customerName, customerType };
}

// Only infer a historical split when the entire reference reconciles. Each
// distinct full payment needs a unique bill, with one independently dated
// bank receipt misposted to a party whose own bill was already covered.
export function matchSharedBills(entries) {
  const bills = entries.filter(e => e.transactionType === 'CREDIT_GIVEN');
  const receipts = entries.filter(e => e.transactionType === 'CREDIT_RECEIVED');
  if (bills.length < 2 || bills.length !== receipts.length || entries.length !== bills.length * 2) return null;
  const owners = new Set(bills.map(b => String(b.customerId)));
  if (owners.size !== bills.length || bills.some(b => !b.customerId || !(b.amount > 0))) return null;
  const cents = amount => Math.round(Math.abs(amount) * 100);
  const byAmount = new Map(bills.map(b => [cents(b.amount), b]));
  if (byAmount.size !== bills.length) return null;
  const day = date => Math.floor((new Date(date).getTime() + 19800000) / 86400000);
  const matches = [];
  for (const receipt of receipts) {
    const bill = byAmount.get(cents(receipt.amount));
    if (!bill || !(receipt.amount < 0) || !owners.has(String(receipt.customerId))) return null;
    const inferred = String(receipt.customerId) !== String(bill.customerId);
    if (inferred) {
      if (!['ICICI', 'UNION'].includes(receipt.paymentMode) || !receipt.transactionDate) return null;
      const bankDay = day(receipt.transactionDate);
      const sameOwner = bills.find(b => String(b.customerId) === String(receipt.customerId));
      if (!(day(bill.createdAt) <= bankDay &&
          (bankDay === day(bill.createdAt) || bankDay < day(sameOwner.createdAt)))) return null;
    }
    matches.push({ bill, receipt, inferred });
    byAmount.delete(cents(receipt.amount));
  }
  return matches.filter(pair => pair.inferred).length <= 1 ? matches : null;
}

// The stages below only project reporting fields. Never save a proposed
// historical match. Resolve the complete reference before applying filters.
export async function ledgerPartyStages(customerIds, invoiceNumbers) {
  const references = invoiceNumbers || (customerIds &&
    (await CreditLedger.distinct('invoiceNumber', { customerId: { $in: customerIds } })).filter(Boolean));
  const mixed = await CreditLedger.aggregate([
    { $match: { invoiceNumber: references ? { $in: references } : { $exists: true, $nin: [null, ''] } } },
    { $group: { _id: '$invoiceNumber', ...ownership, ids: { $addToSet: { $ifNull: ['$customerId', null] } } } },
    { $match: { billCount: { $gt: 0 }, 'owner.id': { $ne: null }, 'ids.1': { $exists: true } } }
  ]);
  const branches = [];
  const shared = mixed.filter(b => b.billCount > 1).map(b => b._id);
  if (shared.length) {
    const entries = await CreditLedger.find({ invoiceNumber: { $in: shared } })
      .select('invoiceNumber customerId customerType customerName transactionType amount paymentMode transactionDate createdAt').lean();
    const groups = new Map(shared.map(ref => [ref, []]));
    for (const entry of entries) groups.get(entry.invoiceNumber)?.push(entry);
    for (const group of groups.values()) {
      for (const { bill, receipt, inferred } of matchSharedBills(group) || []) {
        branches.push({
          case: { $in: ['$_id', [bill._id, receipt._id]] },
          then: { $literal: {
            reportBillId: bill._id, customerId: bill.customerId, customerName: bill.customerName,
            customerType: bill.customerType, receiptInferred: inferred
          } }
        });
      }
    }
  }
  for (const bill of mixed.filter(uniqueOwner)) {
    branches.push({
      case: { $and: [
        { $eq: ['$invoiceNumber', { $literal: bill._id }] },
        { $ne: ['$customerId', bill.owner.id] }
      ] },
      then: { $literal: { ...uniqueOwner(bill), invoicePartyApplied: true } }
    });
  }
  const stages = [];
  const byParty = { customerId: { $in: customerIds } };
  if (customerIds && branches.length) {
    stages.push({ $match: { $or: [byParty, { invoiceNumber: { $in: mixed.map(b => b._id) } }] } });
  }
  if (branches.length) {
    stages.push({ $replaceWith: { $mergeObjects: ['$$ROOT', { $switch: { branches, default: {} } }] } });
  }
  if (customerIds) stages.push({ $match: byParty });
  return stages;
}

export const invoiceGroup = {
  _id: { $ifNull: ['$reportBillId', '$invoiceNumber'] },
  invoiceNumber: { $first: '$invoiceNumber' },
  reportBillId: { $first: '$reportBillId' },
  receiptInferred: { $max: '$receiptInferred' },
  invoicePartyApplied: { $max: '$invoicePartyApplied' },
  ...ownership,
  ...creditSums,
  parties: { $addToSet: { id: '$customerId', name: '$customerName' } },
  hasInvoice: { $max: { $eq: ['$transactionType', 'CREDIT_GIVEN'] } },
  lastPaymentDate: { $max: { $cond: [{ $eq: ['$transactionType', 'CREDIT_RECEIVED'] }, '$createdAt', null] } }
};

export function invoiceTotals(row, links) {
  const paidAmount = netReceived(row);
  const parties = new Set(row.parties.map(p => partyKey(links, p.id, p.name)));
  return {
    totalAmount: row.totalGiven,
    paidAmount,
    remainingBalance: row.totalGiven - paidAmount,
    ...(row.invoicePartyApplied && { invoicePartyApplied: true }),
    ...(parties.size > 1 && (uniqueOwner(row) ? { invoicePartyApplied: true } : { partyConflict: true }))
  };
}

export function buildPartyRows({ records, retailers, wholesalers, counters, totals }, filters = {}) {
  const masters = [...retailers, ...wholesalers];
  const links = partyLinks(counters, masters);
  const people = new Map(masters.map(p => [String(p._id), p]));
  const counterMap = new Map(counters.map(p => [String(p._id), p]));
  const parties = new Map();
  function add(id, name, type, record) {
    const key = partyKey(links, id, name);
    if (parties.has(key)) return parties.get(key);
    const person = people.get(key);
    const counter = counterMap.get(key);
    const row = {
      ...record,
      _id: record?._id || key,
      partyId: person || (id ? key : null),
      partyName: record?.partyName || person?.name || counter?.name || name || 'Unknown',
      partyType: record?.partyType || counter?.customerType || type || 'Other',
      partyCode: record?.partyCode || person?.code || person?.retailerCode || person?.wholesalerCode || '',
      contactNumber: record?.contactNumber || person?.phone || counter?.phone || '',
      creditLimit: record?.creditLimit ?? person?.creditLimit ?? 0,
      totalCreditGiven: 0, totalPaymentReceived: 0, outstandingBalance: 0,
      advanceBalance: 0, transactionCount: 0, lastCreditDate: null, lastPaymentDate: null
    };
    parties.set(key, row);
    return row;
  }
  for (const r of records) {
    const row = add(r.partyId, r.partyName, r.partyType, r);
    if (r.outstandingBalance) row.storedBalance = r.outstandingBalance;
  }
  for (const [type, list] of [['Retailer', retailers], ['Wholesaler', wholesalers]]) {
    for (const p of list) if (p.active) add(p._id, p.name, type);
  }
  for (const t of totals) {
    const row = add(t._id.id, t.name, t.type);
    row.totalCreditGiven += t.totalGiven;
    row.totalPaymentReceived += netReceived(t);
    row.advanceBalance += t.unallocated - t.applied;
    row.transactionCount += t.count;
    for (const field of ['lastCreditDate', 'lastPaymentDate']) {
      if (t[field] && (!row[field] || t[field] > row[field])) row[field] = t[field];
    }
  }
  const search = filters.search?.trim().toLowerCase();
  const result = [];
  for (const row of parties.values()) {
    row.outstandingBalance = row.totalCreditGiven - row.totalPaymentReceived;
    row.advanceBalance = Math.max(0, row.advanceBalance);
    if (row.transactionCount) delete row.storedBalance;
    if (row.creditStatus !== 'Blocked') {
      row.creditStatus = roundMoney(row.outstandingBalance) > 0
        ? (row.creditStatus === 'Overdue' ? 'Overdue' : 'Active')
        : (roundMoney(row.outstandingBalance) < 0 ? 'Advance' : 'Cleared');
    }
    if (filters.partyType && row.partyType !== filters.partyType) continue;
    if (filters.creditStatus && row.creditStatus !== filters.creditStatus) continue;
    if (filters.minOutstanding && row.outstandingBalance < Number(filters.minOutstanding)) continue;
    if (search && ![row.partyName, row.partyCode, row.partyId?.name, row.partyId?.businessName]
      .some(v => String(v || '').toLowerCase().includes(search))) continue;
    result.push(row);
  }
  return { rows: result, links };
}

export async function partyReport(filters) {
  const fields = 'name shopName businessName phone route address active counterSaleCustomerId creditLimit code retailerCode wholesalerCode';
  const [records, retailers, wholesalers, counters, totals] = await Promise.all([
    CreditManagement.find().select('-transactions').lean(),
    Retailer.find().select(fields).lean(),
    Wholesaler.find().select(fields).lean(),
    CounterSaleCustomer.find().select('name phone originalCustomerId customerType').lean(),
    ledgerPartyStages().then(stages => CreditLedger.aggregate([...stages, { $group: {
      _id: { id: '$customerId', fallback: { $cond: [{ $ifNull: ['$customerId', false] }, null, '$customerName'] } },
      name: { $first: '$customerName' }, type: { $first: '$customerType' },
      ...creditSums,
      count: { $sum: 1 },
      unallocated: { $sum: { $cond: [{ $and: [
        { $eq: ['$transactionType', 'CREDIT_RECEIVED'] },
        { $eq: [{ $ifNull: ['$invoiceNumber', ''] }, ''] }
      ] }, { $abs: '$amount' }, 0] } },
      lastCreditDate: { $max: { $cond: [{ $eq: ['$transactionType', 'CREDIT_GIVEN'] }, '$createdAt', null] } },
      lastPaymentDate: invoiceGroup.lastPaymentDate
    } }]))
  ]);
  return buildPartyRows({ records, retailers, wholesalers, counters, totals }, filters);
}

export function summarizeParties(rows) {
  const totals = {
    totalRecords: rows.length, totalOutstanding: 0, totalCreditGiven: 0, totalPaymentReceived: 0,
    grossOutstanding: 0, creditBalances: 0,
    active: { count: 0, outstanding: 0 }, overdue: { count: 0, outstanding: 0 },
    blocked: { count: 0, outstanding: 0 }, cleared: { count: 0, outstanding: 0 }
  };
  for (const row of rows) {
    const balance = row.outstandingBalance;
    totals.totalOutstanding += balance;
    totals.totalCreditGiven += row.totalCreditGiven;
    totals.totalPaymentReceived += row.totalPaymentReceived;
    totals.grossOutstanding += Math.max(0, balance);
    totals.creditBalances += Math.max(0, -balance);
    const bucket = roundMoney(balance) <= 0 ? totals.cleared
      : row.creditStatus === 'Blocked' ? totals.blocked
      : row.creditStatus === 'Overdue' ? totals.overdue : totals.active;
    bucket.count++;
    bucket.outstanding += balance;
  }
  return totals;
}

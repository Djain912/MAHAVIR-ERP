/**
 * Executive analytics service.
 *
 * Every figure in this service is calculated from persisted ERP records. Final
 * sales, returns and collection metrics use Fully Segregated CashCollection
 * records because those contain the admin-approved settlement edits. Current
 * balances (credit, cheque and stock) use their dedicated live ledgers/models.
 */

import CashCollection from '../models/CashCollection.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import Expense from '../models/Expense.js';
import ChequeManagement from '../models/ChequeManagement.js';
import CreditManagement from '../models/CreditManagement.js';
import CreditLedger from '../models/CreditLedger.js';
import Product from '../models/Product.js';
import Driver from '../models/Driver.js';
import DriverLoad from '../models/DriverLoad.js';
import Attendance from '../models/Attendance.js';
import CounterSaleCustomer from '../models/CounterSaleCustomer.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const LOW_STOCK_THRESHOLD = 50;
const RETURN_SPECIAL_ITEM_PATTERN = /(crate|crt)|\bepc\b|rgb.*bot/i;

const number = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const firstNonZero = (...values) => {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed !== 0) return parsed;
  }
  return 0;
};

const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round((number(value) + Number.EPSILON) * factor) / factor;
};

const percent = (part, total) => total > 0 ? round((part / total) * 100, 1) : 0;

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const monthLabelFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  month: 'short',
  year: 'numeric'
});

const toDateKey = (value = new Date()) => dateFormatter.format(new Date(value));

const parseDateKey = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return null;
  const [year, month, day] = String(value).split('-').map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) return null;
  return { year, month, day };
};

const dateKeyFromUtcDate = (date) => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const shiftDateKey = (dateKey, days) => {
  const parts = parseDateKey(dateKey);
  if (!parts) throw new Error(`Invalid date: ${dateKey}`);
  return dateKeyFromUtcDate(new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days)));
};

const startOfIstDate = (dateKey) => {
  const parts = parseDateKey(dateKey);
  if (!parts) throw new Error(`Invalid date: ${dateKey}`);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day) - IST_OFFSET_MS);
};

const endOfIstDate = (dateKey) => new Date(startOfIstDate(shiftDateKey(dateKey, 1)).getTime() - 1);

const startOfUtcCalendarDate = (dateKey) => {
  const parts = parseDateKey(dateKey);
  if (!parts) throw new Error(`Invalid date: ${dateKey}`);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
};

const endOfUtcCalendarDate = (dateKey) => new Date(startOfUtcCalendarDate(dateKey).getTime() + DAY_MS - 1);

const enumerateDateKeys = (startKey, endKey) => {
  const keys = [];
  for (let key = startKey; key <= endKey; key = shiftDateKey(key, 1)) keys.push(key);
  return keys;
};

const monthKey = (value) => toDateKey(value).slice(0, 7);

const monthLabel = (key) => {
  const [year, month] = key.split('-').map(Number);
  return monthLabelFormatter.format(new Date(Date.UTC(year, month - 1, 15, 12)));
};

const monthStartKey = (dateKey) => `${dateKey.slice(0, 7)}-01`;

const shiftMonthKey = (dateKey, months) => {
  const parts = parseDateKey(dateKey);
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1 + months, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-01`;
};

export const normalizeAnalyticsRange = (startDate, endDate, defaultDays = 30) => {
  const todayKey = toDateKey();
  const endKey = endDate || todayKey;
  const startKey = startDate || shiftDateKey(endKey, -(defaultDays - 1));
  if (!parseDateKey(startKey) || !parseDateKey(endKey)) {
    throw new Error('Dates must use YYYY-MM-DD format');
  }
  if (startKey > endKey) throw new Error('Start date cannot be after end date');
  const dayCount = Math.round((startOfIstDate(endKey) - startOfIstDate(startKey)) / DAY_MS) + 1;
  if (dayCount > 1100) throw new Error('Analytics date range cannot exceed 1100 days');
  return {
    startDate: startKey,
    endDate: endKey,
    start: startOfIstDate(startKey),
    end: endOfIstDate(endKey),
    dayCount
  };
};

const previousRange = (range) => {
  const endDate = shiftDateKey(range.startDate, -1);
  const startDate = shiftDateKey(endDate, -(range.dayCount - 1));
  return normalizeAnalyticsRange(startDate, endDate);
};

const inRange = (value, range) => {
  if (!value) return false;
  const timestamp = new Date(value).getTime();
  return timestamp >= range.start.getTime() && timestamp <= range.end.getTime();
};

const itemTotal = (item = {}) => {
  if (item.total !== undefined && item.total !== null && Number.isFinite(Number(item.total))) {
    return number(item.total);
  }
  return number(item.quantity) * number(item.price ?? item.pricePerUnit ?? item.mrp);
};

const sumItemTotals = (items = []) => items.reduce((sum, item) => sum + itemTotal(item), 0);

const extractPackSize = (value) => {
  if (typeof value === 'number' && value > 0) return Math.floor(value);
  const match = String(value || '').match(/\d+/);
  return match ? Math.max(1, parseInt(match[0], 10)) : 1;
};

const boxesPiecesToTotalPieces = (value, packSize = 1) => {
  const quantity = number(value);
  if (!quantity) return 0;
  const sign = quantity < 0 ? -1 : 1;
  const absolute = Math.abs(quantity);
  const boxes = Math.floor(absolute);
  const pieces = Math.round((absolute - boxes) * 100);
  return sign * ((boxes * extractPackSize(packSize)) + pieces);
};

const totalPiecesToBoxesPieces = (pieces, packSize = 1) => {
  const total = Math.round(number(pieces));
  if (!total) return 0;
  const sign = total < 0 ? -1 : 1;
  const absolute = Math.abs(total);
  const pack = extractPackSize(packSize);
  return sign * (Math.floor(absolute / pack) + ((absolute % pack) / 100));
};

const calculateStockValue = (product) => {
  const pack = extractPackSize(product.packSize);
  const totalPieces = boxesPiecesToTotalPieces(product.quantity, pack);
  const boxRate = firstNonZero(product.purchaseRate, product.pricePerUnit, product.mrp);
  return round((totalPieces / pack) * boxRate);
};

const getSectionItems = (collection, section) => {
  if (section === 'picklist') return collection.picklistCollection?.billCancelItems || [];
  if (section === 'manual') return collection.manualProductsCollection?.billCancelItems || [];
  if (section === 'counter') {
    const direct = collection.counterSalesCollection?.billCancelItems || [];
    if (direct.length) return direct;
    return (collection.counterSalesCollection?.orders || []).flatMap(order => order.billCancelItems || []);
  }
  return [];
};

const deriveSectionAdjustment = (section, type) => {
  const items = type === 'billCancel' ? section?.billCancelItems : section?.productsAdded;
  const stored = type === 'billCancel' ? section?.totalBillCancelAmount : section?.totalProductsAddedAmount;
  if (Array.isArray(items) && items.length > 0) return sumItemTotals(items);
  return number(stored);
};

const extractSettlementFinancials = (collection) => {
  const picklist = collection.picklistCollection || {};
  const manual = collection.manualProductsCollection || {};
  const counter = collection.counterSalesCollection || {};
  const load = collection.driverLoadId || {};

  let retailGross = firstNonZero(
    picklist.expectedAmount,
    load.pickListTotals?.totalCollected,
    load.pickListTotals?.totalMrpValue
  );
  const manualGross = firstNonZero(manual.expectedAmount, load.manualProductsTotals?.totalValue);
  const counterGross = firstNonZero(counter.totalExpected, load.counterSalesTotals?.totalAmount);

  if (!retailGross && !manualGross && !counterGross) {
    retailGross = firstNonZero(collection.grandTotals?.totalExpected, collection.expectedCash, collection.expectedCollection);
  }

  const retailCancel = deriveSectionAdjustment(picklist, 'billCancel');
  const manualCancel = deriveSectionAdjustment(manual, 'billCancel');
  const counterCancel = (() => {
    const items = getSectionItems(collection, 'counter');
    return items.length ? sumItemTotals(items) : number(counter.totalBillCancelAmount);
  })();
  const retailAdded = deriveSectionAdjustment(picklist, 'productsAdded');
  const manualAdded = deriveSectionAdjustment(manual, 'productsAdded');
  const counterAdded = deriveSectionAdjustment(counter, 'productsAdded');

  const salesCash = firstNonZero(
    collection.grandTotals?.totalCashCollected,
    collection.totalCashCollected,
    number(picklist.cashCollection?.totalCash) + number(manual.cashCollection?.totalCash) + number(counter.totalCashCollected)
  );
  const salesCheque = firstNonZero(
    collection.grandTotals?.totalChequeCollected,
    collection.totalChequeReceived,
    number(picklist.chequeAmount) + number(manual.chequeAmount) + number(counter.totalChequeCollected)
  );
  const online = firstNonZero(collection.grandTotals?.totalOnlineCollected, collection.totalOnlineReceived);
  const creditGiven = firstNonZero(
    collection.grandTotals?.totalCreditGiven,
    collection.totalCreditGiven,
    number(picklist.creditAmount) + number(manual.creditAmount) + number(counter.totalCreditGiven)
  );
  const common = collection.commonCollection || {};
  const recoveryCash = number(common.creditReceivedCash ?? collection.creditReceivedCash) +
    number(common.bounceReceivedCash ?? collection.bounceReceivedCash) +
    number(common.counterSalesCash ?? collection.counterSalesCash);
  const recoveryCheque = number(common.creditReceivedCheque ?? collection.creditReceivedCheque) +
    number(common.bounceReceivedCheque ?? collection.bounceReceivedCheque) +
    number(common.counterSalesCheque ?? collection.counterSalesCheque);
  const cash = salesCash + recoveryCash;
  const cheque = salesCheque + recoveryCheque;
  const receipts = cash + cheque + online;

  const retailNet = retailGross - retailCancel + retailAdded;
  const manualNet = manualGross - manualCancel + manualAdded;
  const counterNet = counterGross - counterCancel + counterAdded;
  const grossSales = retailGross + manualGross + counterGross;
  const netSales = retailNet + manualNet + counterNet;

  const varianceStored = collection.grandTotals?.variance;
  const variance = varianceStored !== undefined && varianceStored !== null
    ? number(varianceStored)
    : number(collection.variance);

  return {
    retailGross,
    manualGross,
    counterGross,
    retailCancel,
    manualCancel,
    counterCancel,
    retailAdded,
    manualAdded,
    counterAdded,
    retailNet,
    manualNet,
    counterNet,
    grossSales,
    netSales,
    salesCash,
    salesCheque,
    recoveryCash,
    recoveryCheque,
    cash,
    cheque,
    online,
    receipts,
    creditGiven,
    variance,
    expense: firstNonZero(collection.grandTotals?.totalDailyExpense, common.dailyExpenseAmount, collection.dailyExpenseAmount)
  };
};

const settlementSelect = [
  'collectionDate', 'driverId', 'driverName', 'driverLoadId', 'status', 'segregationStatus',
  'isCancelled', 'isCreditPaymentCollection', 'isCounterSaleCollection', 'grandTotals',
  'expectedCash', 'expectedCollection', 'totalCashCollected', 'totalChequeReceived',
  'totalOnlineReceived', 'totalCreditGiven', 'variance', 'dailyExpenseAmount',
  'creditReceivedCash', 'creditReceivedCheque', 'bounceReceivedCash', 'bounceReceivedCheque',
  'counterSalesCash', 'counterSalesCheque', 'commonCollection', 'picklistCollection',
  'manualProductsCollection', 'counterSalesCollection', 'billCancelItems', 'totalBillCancelAmount',
  'createdAt', 'updatedAt'
].join(' ');

// The Home overview needs section totals and return-item adjustments, but not
// the large allocation/order/product arrays carried by a full settlement.
// Selecting nested paths keeps six-month dashboard reads compact.
const overviewSettlementSelect = [
  'collectionDate', 'driverLoadId', 'segregationStatus', 'grandTotals',
  'expectedCash', 'expectedCollection', 'totalCashCollected', 'totalChequeReceived',
  'totalOnlineReceived', 'totalCreditGiven', 'variance', 'dailyExpenseAmount',
  'creditReceivedCash', 'creditReceivedCheque', 'bounceReceivedCash', 'bounceReceivedCheque',
  'counterSalesCash', 'counterSalesCheque', 'billCancelItems', 'totalBillCancelAmount',
  'updatedAt',
  'commonCollection.creditReceivedCash', 'commonCollection.creditReceivedCheque',
  'commonCollection.bounceReceivedCash', 'commonCollection.bounceReceivedCheque',
  'commonCollection.counterSalesCash', 'commonCollection.counterSalesCheque',
  'commonCollection.dailyExpenseAmount',
  'picklistCollection.expectedAmount', 'picklistCollection.totalBillCancelAmount',
  'picklistCollection.billCancelItems', 'picklistCollection.productsAdded',
  'picklistCollection.totalProductsAddedAmount', 'picklistCollection.cashCollection.totalCash',
  'picklistCollection.chequeAmount', 'picklistCollection.creditAmount',
  'manualProductsCollection.expectedAmount', 'manualProductsCollection.totalBillCancelAmount',
  'manualProductsCollection.billCancelItems', 'manualProductsCollection.productsAdded',
  'manualProductsCollection.totalProductsAddedAmount', 'manualProductsCollection.cashCollection.totalCash',
  'manualProductsCollection.chequeAmount', 'manualProductsCollection.creditAmount',
  'counterSalesCollection.totalExpected', 'counterSalesCollection.totalBillCancelAmount',
  'counterSalesCollection.billCancelItems', 'counterSalesCollection.orders.billCancelItems',
  'counterSalesCollection.productsAdded', 'counterSalesCollection.totalProductsAddedAmount',
  'counterSalesCollection.totalCashCollected', 'counterSalesCollection.totalChequeCollected',
  'counterSalesCollection.totalCreditGiven'
].join(' ');

const loadSettlements = async (range, finalizedOnly = true, { includeLoadItems = false } = {}) => {
  const filter = {
    collectionDate: { $gte: range.start, $lte: range.end },
    isCancelled: { $ne: true },
    isCreditPaymentCollection: { $ne: true },
    isCounterSaleCollection: { $ne: true }
  };
  if (finalizedOnly) filter.segregationStatus = 'Fully Segregated';

  const loadFields = [
    'loadNumber', 'scheduledDate', 'status', 'pickListTotals', 'manualProductsTotals',
    'counterSalesTotals', 'grandTotals'
  ];
  if (includeLoadItems) loadFields.push('pickListItems', 'manualProducts', 'counterSaleOrders');

  return CashCollection.find(filter)
    .select(settlementSelect)
    .populate('driverId', 'name phone')
    .populate('driverLoadId', loadFields.join(' '))
    .sort({ collectionDate: 1 })
    .lean();
};

const loadOverviewSettlements = async (range) => CashCollection.find({
  collectionDate: { $gte: range.start, $lte: range.end },
  isCancelled: { $ne: true },
  isCreditPaymentCollection: { $ne: true },
  isCounterSaleCollection: { $ne: true }
})
  .select(overviewSettlementSelect)
  .populate('driverLoadId', 'pickListTotals manualProductsTotals counterSalesTotals grandTotals')
  .sort({ collectionDate: 1 })
  .lean();

const getOrderEventDate = (order) => order.approvedAt || order.createdAt;

const loadApprovedOrders = async (range) => {
  return CounterSaleOrder.find({
    status: 'Approved',
    $or: [
      { approvedAt: { $gte: range.start, $lte: range.end } },
      {
        $and: [
          { $or: [{ approvedAt: null }, { approvedAt: { $exists: false } }] },
          { createdAt: { $gte: range.start, $lte: range.end } }
        ]
      }
    ]
  })
    .select('orderNumber customerId customerName customerType items totalAmount paidAmount paymentStatus paymentDetails assignedDriver assignedDriverName approvedAt createdAt deliveredAt deliveryStatus')
    .populate('assignedDriver', 'name phone')
    .lean();
};

const buildFilledDailySeries = (range, records, dateAccessor, valueAccessor) => {
  const map = new Map(enumerateDateKeys(range.startDate, range.endDate).map(date => [date, { date }]));
  records.forEach(record => {
    const key = toDateKey(dateAccessor(record));
    if (!map.has(key)) return;
    Object.assign(map.get(key), valueAccessor(record, map.get(key)));
  });
  return [...map.values()];
};

const buildStockSnapshot = (products) => {
  const rows = products.map(product => ({
    productId: product._id?.toString(),
    name: product.brandFullName || product.name || product.code || 'Unnamed product',
    code: product.code || '',
    type: product.type || '',
    quantity: number(product.quantity),
    packSize: extractPackSize(product.packSize),
    rate: firstNonZero(product.purchaseRate, product.pricePerUnit, product.mrp),
    value: calculateStockValue(product)
  }));
  const lowStock = rows
    .filter(item => item.quantity < LOW_STOCK_THRESHOLD)
    .sort((a, b) => a.quantity - b.quantity);
  return {
    totalValue: round(rows.reduce((sum, item) => sum + item.value, 0)),
    totalProducts: rows.length,
    lowStockCount: lowStock.length,
    threshold: LOW_STOCK_THRESHOLD,
    topByValue: [...rows].sort((a, b) => b.value - a.value).slice(0, 8),
    lowStock: lowStock.slice(0, 12)
  };
};

const buildChequeSnapshot = (cheques, trendStartKey, trendEndKey = toDateKey()) => {
  const statuses = ['Pending', 'Deposited', 'Cleared', 'Bounced', 'Cancelled'];
  const byStatus = Object.fromEntries(statuses.map(status => [status.toLowerCase(), { status, count: 0, amount: 0 }]));
  cheques.forEach(cheque => {
    const key = String(cheque.status || 'Pending').toLowerCase();
    if (!byStatus[key]) byStatus[key] = { status: cheque.status || 'Pending', count: 0, amount: 0 };
    byStatus[key].count += 1;
    byStatus[key].amount += number(cheque.amount);
  });

  const monthKeys = [];
  const endMonthKey = monthStartKey(trendEndKey);
  for (let index = 0; index < 6; index += 1) monthKeys.unshift(shiftMonthKey(endMonthKey, -index).slice(0, 7));
  const monthlyMap = new Map(monthKeys.map(key => [key, { month: key, label: monthLabel(key), bounced: 0, bouncedAmount: 0, cleared: 0 }]));
  cheques.forEach(cheque => {
    if (cheque.status === 'Bounced' || cheque.bouncedAt) {
      const key = monthKey(cheque.bouncedAt || cheque.depositDate || cheque.createdAt);
      if (monthlyMap.has(key)) {
        monthlyMap.get(key).bounced += 1;
        monthlyMap.get(key).bouncedAmount += number(cheque.amount);
      }
    }
    if (cheque.status === 'Cleared' || cheque.clearedAt) {
      const key = monthKey(cheque.clearedAt || cheque.depositDate || cheque.createdAt);
      if (monthlyMap.has(key)) monthlyMap.get(key).cleared += 1;
    }
  });
  return {
    statuses: Object.values(byStatus),
    monthlyTrend: [...monthlyMap.values()],
    trendStartDate: trendStartKey
  };
};

const ledgerDate = (entry) => entry.transactionDate || entry.invoiceDate || entry.createdAt;

const groupCreditInvoices = (entries, asOf = new Date()) => {
  const groups = new Map();
  entries.forEach(entry => {
    if (!entry.invoiceNumber) return;
    const customerKey = entry.customerId?.toString() || String(entry.customerName || '').trim().toLowerCase();
    const key = `${customerKey}|${entry.invoiceNumber}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        invoiceNumber: entry.invoiceNumber,
        customerId: entry.customerId?.toString() || '',
        customerName: entry.customerName || 'Unknown',
        customerType: entry.customerType || 'Other',
        entries: []
      });
    }
    groups.get(key).entries.push(entry);
  });

  const invoices = [];
  for (const group of groups.values()) {
    group.entries.sort((a, b) => new Date(ledgerDate(a)) - new Date(ledgerDate(b)));
    const creditEntries = group.entries.filter(entry => entry.transactionType === 'CREDIT_GIVEN');
    if (!creditEntries.length) continue;
    const openedAt = new Date(creditEntries[0].invoiceDate || ledgerDate(creditEntries[0]));
    const given = group.entries.filter(entry => entry.transactionType === 'CREDIT_GIVEN').reduce((sum, entry) => sum + Math.abs(number(entry.amount)), 0);
    const received = group.entries.filter(entry => entry.transactionType === 'CREDIT_RECEIVED').reduce((sum, entry) => sum + Math.abs(number(entry.amount)), 0);
    const cancelled = group.entries.filter(entry => entry.transactionType === 'BILL_CANCELLED').reduce((sum, entry) => sum + Math.abs(number(entry.amount)), 0);
    const advanceApplied = group.entries.filter(entry => entry.transactionType === 'ADVANCE_APPLIED').reduce((sum, entry) => sum + Math.abs(number(entry.amount)), 0);
    const bounced = group.entries.filter(entry => entry.transactionType === 'CHEQUE_BOUNCE').reduce((sum, entry) => sum + Math.abs(number(entry.amount)), 0);
    const outstanding = Math.max(0, given + bounced - received - cancelled - advanceApplied);
    let running = 0;
    let closedAt = null;
    let hasCredit = false;
    group.entries.forEach(entry => {
      const amount = Math.abs(number(entry.amount));
      if (entry.transactionType === 'CREDIT_GIVEN' || entry.transactionType === 'CHEQUE_BOUNCE') {
        running += amount;
        hasCredit = true;
      } else if (['CREDIT_RECEIVED', 'BILL_CANCELLED', 'ADVANCE_APPLIED'].includes(entry.transactionType)) {
        running -= amount;
        if (hasCredit && running <= 0) closedAt = new Date(ledgerDate(entry));
      }
    });
    const ageDays = Math.max(0, Math.floor((new Date(asOf) - openedAt) / DAY_MS));
    invoices.push({
      invoiceNumber: group.invoiceNumber,
      customerId: group.customerId,
      customerName: group.customerName,
      customerType: group.customerType,
      openedAt,
      closedAt: outstanding <= 0 ? closedAt : null,
      ageDays,
      given: round(given),
      received: round(received),
      cancelled: round(cancelled),
      bounced: round(bounced),
      outstanding: round(outstanding),
      transactionCount: group.entries.length
    });
  }
  return invoices;
};

const canonicalizeCreditEntries = (entries, customerLinks, accounts) => {
  const linkMap = new Map(
    customerLinks
      .filter(link => link.originalCustomerId)
      .map(link => [link._id.toString(), link.originalCustomerId.toString()])
  );
  const accountByPartyId = new Map(accounts.map(account => [account.partyId?.toString(), account]));
  return entries.map(entry => {
    const rawId = entry.customerId?.toString() || '';
    const canonicalId = linkMap.get(rawId) || rawId;
    const account = accountByPartyId.get(canonicalId);
    // These are local lean read results. Canonicalize in place so a dashboard
    // request does not duplicate the entire ledger array in memory.
    entry.customerId = canonicalId || null;
    entry.customerName = account?.partyName || entry.customerName;
    entry.customerType = account?.partyType || entry.customerType;
    return entry;
  });
};

const buildLedgerAccountBalances = (entries, accounts) => {
  const accountByPartyId = new Map(accounts.map(account => [account.partyId?.toString(), account]));
  const groups = new Map();
  entries.forEach(entry => {
    const id = entry.customerId?.toString() || '';
    const key = id || `name:${normalizeProductText(entry.customerName)}`;
    if (!groups.has(key)) {
      const account = accountByPartyId.get(id);
      groups.set(key, {
        key,
        partyId: id,
        creditId: account?._id?.toString() || '',
        partyName: account?.partyName || entry.customerName || 'Unknown',
        partyType: account?.partyType || entry.customerType || 'Other',
        creditLimit: number(account?.creditLimit),
        daysPastDue: number(account?.daysPastDue),
        creditStatus: account?.creditStatus || 'Active',
        lastCreditDate: account?.lastCreditDate || null,
        lastPaymentDate: account?.lastPaymentDate || null,
        paymentTermsDays: number(account?.paymentTermsDays) || 30,
        given: 0,
        received: 0,
        cancelled: 0,
        bounced: 0,
        advanceApplied: 0
      });
    }
    const row = groups.get(key);
    const amount = Math.abs(number(entry.amount));
    if (entry.transactionType === 'CREDIT_GIVEN') row.given += amount;
    else if (entry.transactionType === 'CREDIT_RECEIVED') row.received += amount;
    else if (entry.transactionType === 'BILL_CANCELLED') row.cancelled += amount;
    else if (entry.transactionType === 'CHEQUE_BOUNCE') row.bounced += amount;
    else if (entry.transactionType === 'ADVANCE_APPLIED') row.advanceApplied += amount;
  });
  return [...groups.values()].map(row => {
    const net = row.given + row.bounced - row.received - row.cancelled - row.advanceApplied;
    return {
      ...row,
      outstanding: round(Math.max(0, net)),
      advanceBalance: round(Math.max(0, -net)),
      totalCreditGiven: round(row.given),
      totalPaymentReceived: round(row.received + row.cancelled + row.advanceApplied - row.bounced)
    };
  });
};

const buildCreditSnapshot = (accounts, ledgerEntries, customerLinks = [], asOf = new Date()) => {
  const canonicalEntries = canonicalizeCreditEntries(ledgerEntries, customerLinks, accounts);
  const ledgerAccounts = buildLedgerAccountBalances(canonicalEntries, accounts);
  const positiveAccounts = ledgerAccounts.filter(account => account.outstanding > 0);
  const totalOutstanding = positiveAccounts.reduce((sum, account) => sum + account.outstanding, 0);
  const totalAdvance = ledgerAccounts.reduce((sum, account) => sum + account.advanceBalance, 0);
  const liveByPartyId = new Map(ledgerAccounts.map(account => [account.partyId, account.outstanding]));
  const cachedBalanceMismatchCount = accounts.filter(account => {
    const partyId = account.partyId?.toString() || '';
    const live = liveByPartyId.get(partyId) || 0;
    return Math.abs(number(account.outstandingBalance) - live) > 1;
  }).length;
  const invoices = groupCreditInvoices(canonicalEntries, asOf);
  const openInvoices = invoices.filter(invoice => invoice.outstanding > 0);
  const closedInvoices = invoices.filter(invoice => invoice.outstanding <= 0 && invoice.closedAt);
  const termsByPartyId = new Map(ledgerAccounts.map(account => [account.partyId, account.paymentTermsDays]));
  openInvoices.forEach(invoice => {
    invoice.paymentTermsDays = termsByPartyId.get(invoice.customerId) || 30;
    invoice.overdueDays = Math.max(0, invoice.ageDays - invoice.paymentTermsDays);
    invoice.isOverdue = invoice.overdueDays > 0;
  });
  const overduePartyIds = new Set(openInvoices.filter(invoice => invoice.isOverdue).map(invoice => invoice.customerId));
  const buckets = {
    '0-30': { key: '0-30', label: '0-30 Days', amount: 0, count: 0 },
    '31-60': { key: '31-60', label: '31-60 Days', amount: 0, count: 0 },
    '61-90': { key: '61-90', label: '61-90 Days', amount: 0, count: 0 },
    '90+': { key: '90+', label: '90+ Days', amount: 0, count: 0 }
  };
  openInvoices.forEach(invoice => {
    const key = invoice.ageDays <= 30 ? '0-30' : invoice.ageDays <= 60 ? '31-60' : invoice.ageDays <= 90 ? '61-90' : '90+';
    buckets[key].amount += invoice.outstanding;
    buckets[key].count += 1;
  });
  const classified = openInvoices.reduce((sum, invoice) => sum + invoice.outstanding, 0);
  const unclassified = Math.max(0, totalOutstanding - classified);
  const ageing = Object.values(buckets).map(bucket => ({
    ...bucket,
    amount: round(bucket.amount),
    percent: percent(bucket.amount, totalOutstanding)
  }));
  if (unclassified > 0.01) {
    ageing.push({ key: 'unclassified', label: 'Legacy / Unclassified', amount: round(unclassified), count: 0, percent: percent(unclassified, totalOutstanding) });
  }
  const paymentDays = closedInvoices.map(invoice => Math.max(0, Math.round((invoice.closedAt - invoice.openedAt) / DAY_MS)));
  const openAgeDays = openInvoices.map(invoice => invoice.ageDays);
  return {
    totalOutstanding: round(totalOutstanding),
    totalAdvance: round(totalAdvance),
    cachedBalanceMismatchCount,
    activeAccounts: positiveAccounts.length,
    overdueAccounts: positiveAccounts.filter(account => overduePartyIds.has(account.partyId)).length,
    ageing,
    ageingCoverage: percent(Math.min(classified, totalOutstanding), totalOutstanding),
    averageDaysToPay: paymentDays.length ? round(paymentDays.reduce((sum, days) => sum + days, 0) / paymentDays.length, 1) : null,
    averageOpenAgeDays: openAgeDays.length ? round(openAgeDays.reduce((sum, days) => sum + days, 0) / openAgeDays.length, 1) : null,
    topOutstanding: positiveAccounts
      .sort((a, b) => b.outstanding - a.outstanding)
      .slice(0, 10)
      .map(account => ({
        creditId: account.creditId,
        partyId: account.partyId,
        partyName: account.partyName,
        partyType: account.partyType,
        outstanding: account.outstanding,
        creditLimit: round(account.creditLimit),
        daysPastDue: openInvoices
          .filter(invoice => invoice.customerId === account.partyId)
          .reduce((maximum, invoice) => Math.max(maximum, invoice.overdueDays || 0), 0),
        lastCreditDate: account.lastCreditDate || null,
        lastPaymentDate: account.lastPaymentDate || null
      })),
    ledgerAccounts,
    canonicalEntries,
    openInvoices,
    closedInvoices
  };
};

export const getOverviewAnalytics = async (asOfDate) => {
  const asOfKey = asOfDate || toDateKey();
  if (!parseDateKey(asOfKey)) throw new Error('asOf must use YYYY-MM-DD format');
  const todayRange = normalizeAnalyticsRange(asOfKey, asOfKey);
  const last7Range = normalizeAnalyticsRange(shiftDateKey(asOfKey, -6), asOfKey);
  const monthRange = normalizeAnalyticsRange(monthStartKey(asOfKey), asOfKey);
  const sixMonthStart = shiftMonthKey(monthStartKey(asOfKey), -5);
  const sixMonthRange = normalizeAnalyticsRange(sixMonthStart, asOfKey);
  const attendanceStart = startOfUtcCalendarDate(asOfKey);
  const attendanceEnd = endOfUtcCalendarDate(asOfKey);

  const [
    collections,
    products,
    creditAccounts,
    creditLedgerEntries,
    counterSaleCustomers,
    cheques,
    expenses,
    loads,
    activeDrivers,
    attendance,
    allOrders
  ] = await Promise.all([
    loadOverviewSettlements(sixMonthRange),
    Product.find({ active: true }).select('brandFullName name code type quantity packSize purchaseRate pricePerUnit mrp').lean(),
    CreditManagement.find({}).select('partyId partyName partyType outstandingBalance advanceBalance creditLimit creditStatus daysPastDue paymentTermsDays lastCreditDate lastPaymentDate').lean(),
    CreditLedger.find({}).select('customerId customerName customerType transactionType amount invoiceNumber invoiceDate transactionDate createdAt').lean(),
    CounterSaleCustomer.find({ originalCustomerId: { $ne: null } }).select('originalCustomerId originalCustomerType').lean(),
    ChequeManagement.find({}).select('status amount depositDate createdAt clearedAt bouncedAt source').lean(),
    Expense.find({ date: { $gte: monthRange.start, $lte: monthRange.end } }).select('date category amount paymentMode paidTo status').lean(),
    DriverLoad.find({
      $or: [
        { scheduledDate: { $gte: todayRange.start, $lte: todayRange.end } },
        { status: { $in: ['Assigned', 'InProgress'] } }
      ]
    }).select('scheduledDate status grandTotals').lean(),
    Driver.find({ active: true, role: 'Driver' }).select('_id name').lean(),
    Attendance.find({ date: { $gte: attendanceStart, $lte: attendanceEnd }, employeeType: 'Driver' }).select('employeeId status shift').lean(),
    CounterSaleOrder.find({
      $or: [
        { status: 'Pending' },
        {
          status: 'Approved',
          $or: [
            { approvedAt: { $gte: monthRange.start, $lte: monthRange.end } },
            {
              $and: [
                { $or: [{ approvedAt: null }, { approvedAt: { $exists: false } }] },
                { createdAt: { $gte: monthRange.start, $lte: monthRange.end } }
              ]
            }
          ]
        }
      ]
    }).select('status totalAmount paidAmount paymentStatus customerType approvedAt createdAt').lean()
  ]);

  const finalized = collections.filter(collection => collection.segregationStatus === 'Fully Segregated');
  const finalizedToday = finalized.filter(collection => inRange(collection.collectionDate, todayRange));
  const allToday = collections.filter(collection => inRange(collection.collectionDate, todayRange));
  const pendingToday = allToday.filter(collection => collection.segregationStatus !== 'Fully Segregated');
  const finalizedLast7 = finalized.filter(collection => inRange(collection.collectionDate, last7Range));
  const finalizedMonth = finalized.filter(collection => inRange(collection.collectionDate, monthRange));

  const todayTotals = finalizedToday.reduce((acc, collection) => {
    const values = extractSettlementFinancials(collection);
    acc.receipts += values.receipts;
    acc.cash += values.cash;
    acc.cheque += values.cheque;
    acc.online += values.online;
    acc.credit += values.creditGiven;
    acc.netSales += values.netSales;
    acc.variance += values.variance;
    return acc;
  }, { receipts: 0, cash: 0, cheque: 0, online: 0, credit: 0, netSales: 0, variance: 0 });

  const cashFlow = buildFilledDailySeries(
    last7Range,
    finalizedLast7,
    collection => collection.collectionDate,
    (collection, current) => {
      const values = extractSettlementFinancials(collection);
      return {
        cash: number(current.cash) + values.cash,
        cheque: number(current.cheque) + values.cheque,
        online: number(current.online) + values.online,
        credit: number(current.credit) + values.creditGiven,
        receipts: number(current.receipts) + values.receipts,
        sales: number(current.sales) + values.netSales
      };
    }
  );

  const monthlyMap = new Map();
  for (let index = 0; index < 6; index += 1) {
    const key = shiftMonthKey(monthStartKey(asOfKey), -(5 - index)).slice(0, 7);
    monthlyMap.set(key, { month: key, label: monthLabel(key), retail: 0, counter: 0, total: 0 });
  }
  finalized.forEach(collection => {
    const key = monthKey(collection.collectionDate);
    if (!monthlyMap.has(key)) return;
    const values = extractSettlementFinancials(collection);
    monthlyMap.get(key).retail += values.retailNet + values.manualNet;
    monthlyMap.get(key).counter += values.counterNet;
    monthlyMap.get(key).total += values.netSales;
  });

  const stock = buildStockSnapshot(products);
  const chequeSnapshot = buildChequeSnapshot(cheques, sixMonthStart, asOfKey);
  const credit = buildCreditSnapshot(creditAccounts, creditLedgerEntries, counterSaleCustomers, todayRange.end);
  const approvedExpenses = expenses.filter(expense => expense.status !== 'Rejected');
  const expenseByCategoryMap = new Map();
  approvedExpenses.forEach(expense => {
    const category = expense.category || 'Others';
    expenseByCategoryMap.set(category, number(expenseByCategoryMap.get(category)) + number(expense.amount));
  });
  const expenseMonthTotal = approvedExpenses.reduce((sum, expense) => sum + number(expense.amount), 0);
  const expenseBreakdown = [...expenseByCategoryMap.entries()]
    .map(([category, amount]) => ({ category, amount: round(amount), percent: percent(amount, expenseMonthTotal) }))
    .sort((a, b) => b.amount - a.amount);
  const todayExpenses = approvedExpenses.filter(expense => inRange(expense.date, todayRange)).reduce((sum, expense) => sum + number(expense.amount), 0);

  const todayLoads = loads.filter(load => inRange(load.scheduledDate, todayRange));
  const dispatchStatusMap = new Map();
  todayLoads.forEach(load => dispatchStatusMap.set(load.status || 'Unknown', number(dispatchStatusMap.get(load.status || 'Unknown')) + 1));
  const activeDispatches = loads.filter(load => ['Assigned', 'InProgress'].includes(load.status)).length;
  const completedToday = todayLoads.filter(load => ['Completed', 'Settled'].includes(load.status)).length;

  const presentDriverIds = new Set(
    attendance
      .filter(record => ['Present', 'Half-Day'].includes(record.status))
      .map(record => record.employeeId?.toString())
      .filter(Boolean)
  );

  const approvedOrdersToday = allOrders.filter(order => order.status === 'Approved' && inRange(getOrderEventDate(order), todayRange));
  const approvedOrdersMonth = allOrders.filter(order => order.status === 'Approved' && inRange(getOrderEventDate(order), monthRange));
  const pendingOrders = allOrders.filter(order => order.status === 'Pending');
  const counterToday = approvedOrdersToday.reduce((sum, order) => sum + number(order.totalAmount), 0);
  const counterMonth = approvedOrdersMonth.reduce((sum, order) => sum + number(order.totalAmount), 0);

  const returnItems = finalizedMonth.flatMap(collection => {
    const sections = ['picklist', 'manual', 'counter'];
    const hasSectionItems = sections.some(section => getSectionItems(collection, section).length > 0);
    const sourceItems = sections.flatMap(section => getSectionItems(collection, section).map(item => ({ item, section })));
    if (!hasSectionItems) return (collection.billCancelItems || []).map(item => ({ item, section: 'picklist' }));
    return sourceItems;
  });
  const positiveReturnItems = returnItems.filter(({ item }) => itemTotal(item) > 0 && !RETURN_SPECIAL_ITEM_PATTERN.test(String(item.productName || item.productCode || '')));
  const returnValue = positiveReturnItems.reduce((sum, { item }) => sum + itemTotal(item), 0);
  const monthSales = finalizedMonth.reduce((sum, collection) => sum + extractSettlementFinancials(collection).netSales, 0);
  const monthRetail = finalizedMonth.reduce((sum, collection) => {
    const values = extractSettlementFinancials(collection);
    return sum + values.retailNet + values.manualNet;
  }, 0);

  return {
    asOf: asOfKey,
    generatedAt: new Date(),
    basis: {
      collections: 'Finalized driver settlements only',
      currentBalances: 'Credit Ledger net balances plus live cheque and product records',
      timezone: 'Asia/Kolkata'
    },
    quality: {
      finalizedToday: finalizedToday.length,
      pendingToday: pendingToday.length,
      finalizedMonth: finalizedMonth.length,
      lastFinalizedAt: finalized.length ? finalized[finalized.length - 1].updatedAt || finalized[finalized.length - 1].collectionDate : null,
      creditAgeingCoverage: credit.ageingCoverage,
      creditCachedBalanceMismatches: credit.cachedBalanceMismatchCount
    },
    kpis: {
      todayCollection: round(todayTotals.receipts),
      collectionEfficiency: percent(todayTotals.receipts, todayTotals.netSales),
      cashCollected: round(todayTotals.cash),
      chequeReceived: round(todayTotals.cheque),
      chequeReceivedCount: cheques.filter(cheque => inRange(cheque.createdAt || cheque.depositDate, todayRange)).length,
      creditGiven: round(todayTotals.credit),
      outstandingCredit: credit.totalOutstanding,
      variance: round(todayTotals.variance),
      stockValue: stock.totalValue,
      stockItems: stock.totalProducts,
      lowStockCount: stock.lowStockCount,
      lowStockThreshold: stock.threshold,
      activeDispatches,
      completedDispatches: completedToday,
      counterSales: round(counterToday),
      pendingCounterOrders: pendingOrders.length,
      todayExpenses: round(todayExpenses),
      activeDrivers: presentDriverIds.size,
      totalDrivers: activeDrivers.length
    },
    cheques: chequeSnapshot,
    cashFlow,
    monthlySales: [...monthlyMap.values()].map(row => ({ ...row, retail: round(row.retail), counter: round(row.counter), total: round(row.total) })),
    stock,
    dispatches: {
      active: activeDispatches,
      completedToday,
      todayCount: todayLoads.length,
      byStatus: [...dispatchStatusMap.entries()].map(([status, count]) => ({ status, count }))
    },
    credit: {
      totalOutstanding: credit.totalOutstanding,
      totalAdvance: credit.totalAdvance,
      activeAccounts: credit.activeAccounts,
      overdueAccounts: credit.overdueAccounts,
      averageDaysToPay: credit.averageDaysToPay,
      averageOpenAgeDays: credit.averageOpenAgeDays,
      ageing: credit.ageing,
      topOutstanding: credit.topOutstanding,
      cachedBalanceMismatchCount: credit.cachedBalanceMismatchCount
    },
    expenses: {
      monthTotal: round(expenseMonthTotal),
      breakdown: expenseBreakdown
    },
    analyticsCards: {
      contribution: {
        retail: round(monthRetail),
        counter: round(counterMonth),
        counterShare: percent(counterMonth, monthRetail + counterMonth)
      },
      returns: {
        value: round(returnValue),
        itemCount: positiveReturnItems.length,
        rate: percent(returnValue, monthSales + returnValue)
      },
      sales: { net: round(monthSales), records: finalizedMonth.length },
      expenses: { total: round(expenseMonthTotal), categories: expenseBreakdown.length },
      credit: { outstanding: credit.totalOutstanding, averageDaysToPay: credit.averageDaysToPay },
      sku: { activeProducts: stock.totalProducts, lowStock: stock.lowStockCount }
    }
  };
};

export const getSalesAnalytics = async (startDate, endDate) => {
  const range = normalizeAnalyticsRange(startDate, endDate);
  const priorRange = previousRange(range);
  const [settlements, priorSettlements, allRecords] = await Promise.all([
    loadSettlements(range, true),
    loadSettlements(priorRange, true),
    loadSettlements(range, false)
  ]);
  const daily = buildFilledDailySeries(
    range,
    settlements,
    collection => collection.collectionDate,
    (collection, current) => {
      const values = extractSettlementFinancials(collection);
      return {
        grossSales: number(current.grossSales) + values.grossSales,
        retail: number(current.retail) + values.retailNet + values.manualNet,
        counter: number(current.counter) + values.counterNet,
        netSales: number(current.netSales) + values.netSales,
        cash: number(current.cash) + values.cash,
        cheque: number(current.cheque) + values.cheque,
        online: number(current.online) + values.online,
        credit: number(current.credit) + values.creditGiven,
        receipts: number(current.receipts) + values.receipts,
        variance: number(current.variance) + values.variance,
        settlements: number(current.settlements) + 1
      };
    }
  ).map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, key === 'date' || key === 'settlements' ? value : round(value)])));

  const totals = settlements.reduce((acc, collection) => {
    const values = extractSettlementFinancials(collection);
    Object.keys(acc).forEach(key => { acc[key] += number(values[key]); });
    return acc;
  }, {
    grossSales: 0, netSales: 0, retailNet: 0, manualNet: 0, counterNet: 0,
    retailCancel: 0, manualCancel: 0, counterCancel: 0, retailAdded: 0,
    manualAdded: 0, counterAdded: 0, cash: 0, cheque: 0, online: 0,
    creditGiven: 0, receipts: 0, variance: 0, expense: 0
  });
  const priorNetSales = priorSettlements.reduce((sum, collection) => sum + extractSettlementFinancials(collection).netSales, 0);
  const monthlyMap = new Map();
  const driverMap = new Map();
  settlements.forEach(collection => {
    const values = extractSettlementFinancials(collection);
    const key = monthKey(collection.collectionDate);
    if (!monthlyMap.has(key)) monthlyMap.set(key, { month: key, label: monthLabel(key), retail: 0, counter: 0, total: 0, receipts: 0, credit: 0 });
    const month = monthlyMap.get(key);
    month.retail += values.retailNet + values.manualNet;
    month.counter += values.counterNet;
    month.total += values.netSales;
    month.receipts += values.receipts;
    month.credit += values.creditGiven;

    const driverId = collection.driverId?._id?.toString() || collection.driverId?.toString() || 'unknown';
    if (!driverMap.has(driverId)) {
      driverMap.set(driverId, { driverId, driverName: collection.driverId?.name || collection.driverName || 'Unknown', sales: 0, receipts: 0, credit: 0, variance: 0, settlements: 0 });
    }
    const driver = driverMap.get(driverId);
    driver.sales += values.netSales;
    driver.receipts += values.receipts;
    driver.credit += values.creditGiven;
    driver.variance += values.variance;
    driver.settlements += 1;
  });
  const activeDays = daily.filter(day => day.settlements > 0);
  const bestDay = activeDays.length ? [...activeDays].sort((a, b) => b.netSales - a.netSales)[0] : null;
  const pendingRecords = allRecords.filter(record => record.segregationStatus !== 'Fully Segregated').length;

  return {
    range: { startDate: range.startDate, endDate: range.endDate, dayCount: range.dayCount },
    generatedAt: new Date(),
    basis: 'Finalized driver settlements only',
    quality: { finalizedRecords: settlements.length, pendingRecords },
    summary: {
      grossSales: round(totals.grossSales),
      netSales: round(totals.netSales),
      retailSales: round(totals.retailNet + totals.manualNet),
      counterSales: round(totals.counterNet),
      billCancelAdjustments: round(totals.retailCancel + totals.manualCancel + totals.counterCancel),
      productsAdded: round(totals.retailAdded + totals.manualAdded + totals.counterAdded),
      receipts: round(totals.receipts),
      creditGiven: round(totals.creditGiven),
      realizationRate: percent(totals.receipts, totals.netSales),
      averageDailySales: round(totals.netSales / Math.max(1, activeDays.length)),
      salesChange: priorNetSales > 0 ? round(((totals.netSales - priorNetSales) / priorNetSales) * 100, 1) : null,
      priorPeriodSales: round(priorNetSales),
      variance: round(totals.variance),
      bestDay
    },
    daily,
    monthly: [...monthlyMap.values()].map(row => ({
      ...row,
      retail: round(row.retail), counter: round(row.counter), total: round(row.total),
      receipts: round(row.receipts), credit: round(row.credit)
    })),
    sourceMix: [
      { source: 'Retail picklist + manual', amount: round(totals.retailNet + totals.manualNet), percent: percent(totals.retailNet + totals.manualNet, totals.netSales) },
      { source: 'Counter', amount: round(totals.counterNet), percent: percent(totals.counterNet, totals.netSales) }
    ],
    paymentMix: [
      { method: 'Cash', amount: round(totals.cash) },
      { method: 'Cheque', amount: round(totals.cheque) },
      { method: 'Online', amount: round(totals.online) },
      { method: 'Credit Given', amount: round(totals.creditGiven) }
    ],
    drivers: [...driverMap.values()]
      .map(driver => ({ ...driver, sales: round(driver.sales), receipts: round(driver.receipts), credit: round(driver.credit), variance: round(driver.variance), realizationRate: percent(driver.receipts, driver.sales) }))
      .sort((a, b) => b.sales - a.sales)
  };
};

export const getContributionAnalytics = async (startDate, endDate) => {
  const range = normalizeAnalyticsRange(startDate, endDate);
  const [settlements, orders, pendingOrders] = await Promise.all([
    loadSettlements(range, true),
    loadApprovedOrders(range),
    CounterSaleOrder.countDocuments({ status: 'Pending' })
  ]);
  const dayMap = new Map(enumerateDateKeys(range.startDate, range.endDate).map(date => [date, { date, retail: 0, counter: 0, total: 0 }]));
  const driverMap = new Map();
  let retailGross = 0;
  let retailAdjustments = 0;
  let retailAdded = 0;
  let retailNet = 0;
  let counterAdjustments = 0;
  let counterAdded = 0;

  settlements.forEach(collection => {
    const values = extractSettlementFinancials(collection);
    const day = dayMap.get(toDateKey(collection.collectionDate));
    const settlementRetail = values.retailNet + values.manualNet;
    retailGross += values.retailGross + values.manualGross;
    retailAdjustments += values.retailCancel + values.manualCancel;
    retailAdded += values.retailAdded + values.manualAdded;
    retailNet += settlementRetail;
    counterAdjustments += values.counterCancel;
    counterAdded += values.counterAdded;
    if (day) {
      day.retail += settlementRetail;
      day.counter += -values.counterCancel + values.counterAdded;
      day.total += settlementRetail - values.counterCancel + values.counterAdded;
    }
    const id = collection.driverId?._id?.toString() || 'unknown';
    if (!driverMap.has(id)) driverMap.set(id, { driverId: id, driverName: collection.driverId?.name || collection.driverName || 'Unknown', retail: 0, counter: 0, total: 0 });
    const driver = driverMap.get(id);
    driver.retail += settlementRetail;
    driver.counter += -values.counterCancel + values.counterAdded;
    driver.total += settlementRetail - values.counterCancel + values.counterAdded;
  });

  const customerTypeMap = new Map();
  let counterGross = 0;
  let counterPaid = 0;
  orders.forEach(order => {
    const amount = number(order.totalAmount);
    counterGross += amount;
    counterPaid += number(order.paidAmount);
    const date = toDateKey(getOrderEventDate(order));
    const day = dayMap.get(date);
    if (day) {
      day.counter += amount;
      day.total += amount;
    }
    const type = order.customerType || 'Other';
    if (!customerTypeMap.has(type)) customerTypeMap.set(type, { type, orders: 0, amount: 0 });
    customerTypeMap.get(type).orders += 1;
    customerTypeMap.get(type).amount += amount;

    const id = order.assignedDriver?._id?.toString() || order.assignedDriver?.toString() || 'counter';
    const name = order.assignedDriver?.name || order.assignedDriverName || 'Counter / unassigned';
    if (!driverMap.has(id)) driverMap.set(id, { driverId: id, driverName: name, retail: 0, counter: 0, total: 0 });
    driverMap.get(id).counter += amount;
    driverMap.get(id).total += amount;
  });

  const counterNet = counterGross - counterAdjustments + counterAdded;
  const total = retailNet + counterNet;
  const daily = [...dayMap.values()].map(row => ({ ...row, retail: round(row.retail), counter: round(row.counter), total: round(row.total) }));
  const activeRetailDays = new Set(settlements.map(collection => toDateKey(collection.collectionDate))).size;
  const activeCounterDays = new Set(orders.map(order => toDateKey(getOrderEventDate(order)))).size;

  return {
    range: { startDate: range.startDate, endDate: range.endDate, dayCount: range.dayCount },
    generatedAt: new Date(),
    basis: {
      retail: 'Finalized picklist and manual-product settlements',
      counter: 'Approved counter-sale orders, adjusted by finalized bill cancellations',
      timezone: 'Asia/Kolkata'
    },
    quality: { finalizedRetailSettlements: settlements.length, approvedCounterOrders: orders.length, pendingCounterOrders: pendingOrders },
    summary: {
      totalSales: round(total),
      retailSales: round(retailNet),
      counterSales: round(counterNet),
      retailShare: percent(retailNet, total),
      counterShare: percent(counterNet, total),
      retailGross: round(retailGross),
      counterGross: round(counterGross),
      retailAdjustments: round(retailAdjustments),
      counterAdjustments: round(counterAdjustments),
      retailAverageDay: round(retailNet / Math.max(1, activeRetailDays)),
      counterAverageOrder: round(counterNet / Math.max(1, orders.length)),
      counterPaid: round(counterPaid),
      counterOutstanding: round(Math.max(0, counterGross - counterPaid))
    },
    daily,
    sourceMix: [
      { source: 'Retail', amount: round(retailNet), percent: percent(retailNet, total), transactions: settlements.length },
      { source: 'Counter', amount: round(counterNet), percent: percent(counterNet, total), transactions: orders.length }
    ],
    counterCustomerMix: [...customerTypeMap.values()].map(row => ({ ...row, amount: round(row.amount), percent: percent(row.amount, counterGross) })).sort((a, b) => b.amount - a.amount),
    drivers: [...driverMap.values()].map(row => ({ ...row, retail: round(row.retail), counter: round(row.counter), total: round(row.total), counterShare: percent(row.counter, row.total) })).sort((a, b) => b.total - a.total)
  };
};

const normalizeProductText = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
const normalizeProductCode = (value) => String(value || '').trim().toUpperCase();

const buildProductLookup = (products) => {
  const byId = new Map();
  const byCode = new Map();
  const byName = new Map();
  products.forEach(product => {
    byId.set(product._id.toString(), product);
    const code = normalizeProductCode(product.code);
    if (code && !byCode.has(code)) byCode.set(code, product);
    [product.brandFullName, product.name, `${product.name || ''} ${product.size || ''}`].forEach(name => {
      const normalized = normalizeProductText(name);
      if (normalized && !byName.has(normalized)) byName.set(normalized, product);
    });
  });
  return { byId, byCode, byName };
};

const resolveProduct = (item, lookup) => {
  const rawId = item?.productId?._id || item?.productId;
  if (rawId && lookup.byId.has(rawId.toString())) return lookup.byId.get(rawId.toString());
  const codeCandidates = [item?.productCode, item?.itemCode, item?.fullItemCode]
    .map(normalizeProductCode)
    .filter(Boolean);
  for (const code of codeCandidates) {
    if (lookup.byCode.has(code)) return lookup.byCode.get(code);
    const prefixMatch = [...lookup.byCode.entries()].find(([storedCode]) => storedCode === code || storedCode.startsWith(`${code}/`) || code.startsWith(`${storedCode}/`));
    if (prefixMatch) return prefixMatch[1];
  }
  const name = normalizeProductText(item?.productName || item?.itemName || item?.name);
  return lookup.byName.get(name) || null;
};

const flattenBillCancelRecords = (settlements) => {
  const records = [];
  settlements.forEach(collection => {
    const sections = [
      { key: 'picklist', label: 'Retail picklist' },
      { key: 'manual', label: 'Manual retail' },
      { key: 'counter', label: 'Counter' }
    ];
    const sectionRecords = sections.flatMap(section => getSectionItems(collection, section.key).map(item => ({ item, section: section.label })));
    const sourceRecords = sectionRecords.length
      ? sectionRecords
      : (collection.billCancelItems || []).map(item => ({ item, section: 'Retail picklist (legacy)' }));
    sourceRecords.forEach(({ item, section }) => {
      const signedValue = itemTotal(item);
      const productText = item.productName || item.productCode || 'Unknown product';
      records.push({
        collectionId: collection._id?.toString(),
        date: collection.collectionDate,
        driverId: collection.driverId?._id?.toString() || collection.driverId?.toString() || 'unknown',
        driverName: collection.driverId?.name || collection.driverName || 'Unknown',
        section,
        item,
        productName: item.productName || productText,
        productCode: item.productCode || '',
        quantity: number(item.quantity),
        signedValue,
        isSpecialAdjustment: RETURN_SPECIAL_ITEM_PATTERN.test(productText),
        isPositiveReturn: signedValue > 0 && number(item.quantity) > 0 && !RETURN_SPECIAL_ITEM_PATTERN.test(productText)
      });
    });
  });
  return records;
};

export const getReturnsAnalytics = async (startDate, endDate) => {
  const range = normalizeAnalyticsRange(startDate, endDate);
  const [settlements, products] = await Promise.all([
    loadSettlements(range, true),
    Product.find({}).select('brandFullName name size code packSize type').lean()
  ]);
  const lookup = buildProductLookup(products);
  const records = flattenBillCancelRecords(settlements).map(record => ({
    ...record,
    product: resolveProduct(record.item, lookup)
  }));
  const positiveReturns = records.filter(record => record.isPositiveReturn);
  const specialAdjustments = records.filter(record => record.isSpecialAdjustment || record.signedValue < 0 || record.quantity < 0);
  const grossSales = settlements.reduce((sum, collection) => sum + extractSettlementFinancials(collection).grossSales, 0);
  const positiveReturnValue = positiveReturns.reduce((sum, record) => sum + record.signedValue, 0);
  const positiveReturnQuantity = positiveReturns.reduce((sum, record) => sum + record.quantity, 0);
  const signedAdjustmentValue = records.reduce((sum, record) => sum + record.signedValue, 0);

  const dailyMap = new Map(enumerateDateKeys(range.startDate, range.endDate).map(date => [date, { date, grossSales: 0, returnValue: 0, returnQuantity: 0, itemCount: 0, settlementCount: 0, adjustmentValue: 0 }]));
  settlements.forEach(collection => {
    const row = dailyMap.get(toDateKey(collection.collectionDate));
    if (!row) return;
    row.grossSales += extractSettlementFinancials(collection).grossSales;
    row.settlementCount += 1;
  });
  records.forEach(record => {
    const row = dailyMap.get(toDateKey(record.date));
    if (!row) return;
    row.adjustmentValue += record.signedValue;
    if (record.isPositiveReturn) {
      row.returnValue += record.signedValue;
      row.returnQuantity += record.quantity;
      row.itemCount += 1;
    }
  });

  const productMap = new Map();
  positiveReturns.forEach(record => {
    const product = record.product;
    const key = product?._id?.toString() || normalizeProductCode(record.productCode) || normalizeProductText(record.productName);
    if (!productMap.has(key)) {
      productMap.set(key, {
        productId: product?._id?.toString() || '',
        productName: product?.brandFullName || product?.name || record.productName,
        productCode: product?.code || record.productCode || '',
        type: product?.type || '',
        packSize: extractPackSize(product?.packSize),
        returnQuantity: 0,
        returnPieces: 0,
        returnValue: 0,
        occurrences: 0,
        drivers: new Set()
      });
    }
    const row = productMap.get(key);
    row.returnQuantity += record.quantity;
    row.returnPieces += boxesPiecesToTotalPieces(record.quantity, row.packSize);
    row.returnValue += record.signedValue;
    row.occurrences += 1;
    row.drivers.add(record.driverId);
  });

  const driverMap = new Map();
  settlements.forEach(collection => {
    const id = collection.driverId?._id?.toString() || collection.driverId?.toString() || 'unknown';
    const sales = extractSettlementFinancials(collection).grossSales;
    if (!driverMap.has(id)) driverMap.set(id, { driverId: id, driverName: collection.driverId?.name || collection.driverName || 'Unknown', grossSales: 0, returnValue: 0, returnQuantity: 0, itemCount: 0, settlementIds: new Set() });
    driverMap.get(id).grossSales += sales;
  });
  positiveReturns.forEach(record => {
    if (!driverMap.has(record.driverId)) driverMap.set(record.driverId, { driverId: record.driverId, driverName: record.driverName, grossSales: 0, returnValue: 0, returnQuantity: 0, itemCount: 0, settlementIds: new Set() });
    const row = driverMap.get(record.driverId);
    row.returnValue += record.signedValue;
    row.returnQuantity += record.quantity;
    row.itemCount += 1;
    row.settlementIds.add(record.collectionId);
  });

  const monthlyMap = new Map(enumerateMonthKeys(range.startDate, range.endDate).map(key => [key, { month: key, label: monthLabel(key), grossSales: 0, returnValue: 0, returnQuantity: 0, itemCount: 0, adjustmentValue: 0 }]));
  settlements.forEach(collection => {
    const row = monthlyMap.get(monthKey(collection.collectionDate));
    if (row) row.grossSales += extractSettlementFinancials(collection).grossSales;
  });
  records.forEach(record => {
    const key = monthKey(record.date);
    if (!monthlyMap.has(key)) return;
    const row = monthlyMap.get(key);
    row.adjustmentValue += record.signedValue;
    if (record.isPositiveReturn) {
      row.returnValue += record.signedValue;
      row.returnQuantity += record.quantity;
      row.itemCount += 1;
    }
  });

  return {
    range: { startDate: range.startDate, endDate: range.endDate, dayCount: range.dayCount },
    generatedAt: new Date(),
    basis: 'Bill-cancel item rows from finalized driver settlements; crate/RGB adjustments are separated from saleable-product returns',
    quality: { finalizedSettlements: settlements.length, itemRows: records.length, matchedProducts: records.filter(record => record.product).length, unmatchedProducts: records.filter(record => !record.product).length },
    summary: {
      grossSales: round(grossSales),
      returnValue: round(positiveReturnValue),
      returnQuantity: round(positiveReturnQuantity),
      returnRate: percent(positiveReturnValue, grossSales),
      averageReturnPerSettlement: round(positiveReturnValue / Math.max(1, settlements.length)),
      affectedSettlements: new Set(positiveReturns.map(record => record.collectionId)).size,
      affectedDrivers: new Set(positiveReturns.map(record => record.driverId)).size,
      specialAdjustmentCount: specialAdjustments.length,
      signedAdjustmentValue: round(signedAdjustmentValue)
    },
    daily: [...dailyMap.values()].map(row => ({ ...row, grossSales: round(row.grossSales), returnValue: round(row.returnValue), returnQuantity: round(row.returnQuantity), adjustmentValue: round(row.adjustmentValue), returnRate: percent(row.returnValue, row.grossSales) })),
    monthly: [...monthlyMap.values()].sort((a, b) => a.month.localeCompare(b.month)).map(row => ({ ...row, grossSales: round(row.grossSales), returnValue: round(row.returnValue), returnQuantity: round(row.returnQuantity), adjustmentValue: round(row.adjustmentValue), returnRate: percent(row.returnValue, row.grossSales) })),
    products: [...productMap.values()]
      .map(row => ({ ...row, drivers: row.drivers.size, returnQuantity: round(row.returnQuantity), returnValue: round(row.returnValue), returnBoxesPieces: totalPiecesToBoxesPieces(row.returnPieces, row.packSize) }))
      .sort((a, b) => b.returnValue - a.returnValue),
    drivers: [...driverMap.values()]
      .map(row => ({ driverId: row.driverId, driverName: row.driverName, grossSales: round(row.grossSales), returnValue: round(row.returnValue), returnQuantity: round(row.returnQuantity), itemCount: row.itemCount, affectedSettlements: row.settlementIds.size, returnRate: percent(row.returnValue, row.grossSales) }))
      .filter(row => row.returnValue > 0)
      .sort((a, b) => b.returnValue - a.returnValue),
    specialAdjustments: specialAdjustments
      .map(record => ({ date: record.date, driverName: record.driverName, section: record.section, productName: record.productName, productCode: record.productCode, quantity: record.quantity, value: round(record.signedValue) }))
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 100)
  };
};

const EMPLOYEE_EXPENSE_CATEGORIES = new Set(['Salary', 'Loder Lunch', 'Extra Loder', 'Tea']);

export const getExpenseAnalytics = async (startDate, endDate) => {
  const range = normalizeAnalyticsRange(startDate, endDate);
  const expenses = await Expense.find({ date: { $gte: range.start, $lte: range.end } })
    .select('date category subCategory description amount paymentMode paidTo status createdBy approvedBy')
    .populate('createdBy', 'name role')
    .populate('approvedBy', 'name role')
    .sort({ date: 1 })
    .lean();
  const included = expenses.filter(expense => expense.status !== 'Rejected');
  const total = included.reduce((sum, expense) => sum + number(expense.amount), 0);
  const categoryMap = new Map();
  const paymentMap = new Map();
  const payeeMap = new Map();
  const statusMap = new Map();
  const dailyMap = new Map(enumerateDateKeys(range.startDate, range.endDate).map(date => [date, { date, amount: 0, count: 0 }]));
  const monthlyMap = new Map();

  expenses.forEach(expense => {
    const status = expense.status || 'Approved';
    if (!statusMap.has(status)) statusMap.set(status, { status, count: 0, amount: 0 });
    statusMap.get(status).count += 1;
    statusMap.get(status).amount += number(expense.amount);
  });
  included.forEach(expense => {
    const category = expense.category || 'Others';
    if (!categoryMap.has(category)) categoryMap.set(category, { category, amount: 0, count: 0 });
    categoryMap.get(category).amount += number(expense.amount);
    categoryMap.get(category).count += 1;
    const mode = expense.paymentMode || 'Other';
    if (!paymentMap.has(mode)) paymentMap.set(mode, { mode, amount: 0, count: 0 });
    paymentMap.get(mode).amount += number(expense.amount);
    paymentMap.get(mode).count += 1;
    const payee = expense.paidTo || expense.createdBy?.name || 'Not specified';
    if (!payeeMap.has(payee)) payeeMap.set(payee, { payee, amount: 0, count: 0, categories: new Set() });
    payeeMap.get(payee).amount += number(expense.amount);
    payeeMap.get(payee).count += 1;
    payeeMap.get(payee).categories.add(category);
    const day = dailyMap.get(toDateKey(expense.date));
    if (day) { day.amount += number(expense.amount); day.count += 1; }
    const key = monthKey(expense.date);
    if (!monthlyMap.has(key)) monthlyMap.set(key, { month: key, label: monthLabel(key), amount: 0, count: 0, categories: {} });
    monthlyMap.get(key).amount += number(expense.amount);
    monthlyMap.get(key).count += 1;
    monthlyMap.get(key).categories[category] = number(monthlyMap.get(key).categories[category]) + number(expense.amount);
  });

  const byCategory = [...categoryMap.values()].map(row => ({ ...row, amount: round(row.amount), percent: percent(row.amount, total) })).sort((a, b) => b.amount - a.amount);
  const highestExpense = included.length ? [...included].sort((a, b) => number(b.amount) - number(a.amount))[0] : null;
  const employeeTotal = included.filter(expense => EMPLOYEE_EXPENSE_CATEGORIES.has(expense.category)).reduce((sum, expense) => sum + number(expense.amount), 0);
  const fineTotal = included.filter(expense => expense.category === 'RTO Fine').reduce((sum, expense) => sum + number(expense.amount), 0);
  const miscellaneousTotal = included.filter(expense => expense.category === 'Others').reduce((sum, expense) => sum + number(expense.amount), 0);

  return {
    range: { startDate: range.startDate, endDate: range.endDate, dayCount: range.dayCount },
    generatedAt: new Date(),
    basis: 'Expense records in the selected period; rejected entries are excluded from spend totals',
    summary: {
      total: round(total),
      transactions: included.length,
      averageExpense: round(total / Math.max(1, included.length)),
      averageActiveDay: round(total / Math.max(1, [...dailyMap.values()].filter(day => day.count > 0).length)),
      employeeRelated: round(employeeTotal),
      fines: round(fineTotal),
      miscellaneous: round(miscellaneousTotal),
      pendingApproval: expenses.filter(expense => expense.status === 'Pending').reduce((sum, expense) => sum + number(expense.amount), 0),
      highestExpense: highestExpense ? { amount: round(highestExpense.amount), category: highestExpense.category, description: highestExpense.description || highestExpense.subCategory || '', date: highestExpense.date } : null
    },
    daily: [...dailyMap.values()].map(row => ({ ...row, amount: round(row.amount) })),
    monthly: [...monthlyMap.values()].sort((a, b) => a.month.localeCompare(b.month)).map(row => ({ ...row, amount: round(row.amount), categories: Object.fromEntries(Object.entries(row.categories).map(([category, amount]) => [category, round(amount)])) })),
    byCategory,
    byPaymentMode: [...paymentMap.values()].map(row => ({ ...row, amount: round(row.amount), percent: percent(row.amount, total) })).sort((a, b) => b.amount - a.amount),
    byStatus: [...statusMap.values()].map(row => ({ ...row, amount: round(row.amount) })),
    topPayees: [...payeeMap.values()].map(row => ({ payee: row.payee, amount: round(row.amount), count: row.count, categories: [...row.categories] })).sort((a, b) => b.amount - a.amount).slice(0, 20)
  };
};

const enumerateMonthKeys = (startDate, endDate) => {
  const keys = [];
  let key = monthStartKey(startDate);
  const finalKey = monthStartKey(endDate);
  while (key <= finalKey) {
    keys.push(key.slice(0, 7));
    key = shiftMonthKey(key, 1);
  }
  return keys;
};

export const getCreditAnalytics = async (startDate, endDate, selectedCreditId = null) => {
  const range = normalizeAnalyticsRange(startDate, endDate, 180);
  const [accounts, rawEntries, customerLinks] = await Promise.all([
    CreditManagement.find({}).select('partyId partyName partyType contactNumber outstandingBalance advanceBalance totalCreditGiven totalPaymentReceived creditLimit creditStatus daysPastDue paymentTermsDays lastCreditDate lastPaymentDate').lean(),
    CreditLedger.find({}).select('customerId customerName customerType transactionType amount invoiceNumber invoiceDate transactionDate createdAt paymentMode source description').sort({ createdAt: 1 }).lean(),
    CounterSaleCustomer.find({ originalCustomerId: { $ne: null } }).select('originalCustomerId originalCustomerType').lean()
  ]);
  const snapshot = buildCreditSnapshot(accounts, rawEntries, customerLinks, range.end);
  const entries = snapshot.canonicalEntries;
  const periodEntries = entries.filter(entry => inRange(ledgerDate(entry), range));
  const monthlyMap = new Map(enumerateMonthKeys(range.startDate, range.endDate).map(key => [key, { month: key, label: monthLabel(key), given: 0, received: 0, bounced: 0, cancelled: 0, advanceApplied: 0, netMovement: 0 }]));
  const transactionTotals = { given: 0, received: 0, bounced: 0, cancelled: 0, advanceApplied: 0 };
  const creditInvoiceNumbers = new Set();
  periodEntries.forEach(entry => {
    const key = monthKey(ledgerDate(entry));
    if (!monthlyMap.has(key)) return;
    const amount = Math.abs(number(entry.amount));
    let field = null;
    if (entry.transactionType === 'CREDIT_GIVEN') { field = 'given'; if (entry.invoiceNumber) creditInvoiceNumbers.add(entry.invoiceNumber); }
    else if (entry.transactionType === 'CREDIT_RECEIVED') field = 'received';
    else if (entry.transactionType === 'CHEQUE_BOUNCE') field = 'bounced';
    else if (entry.transactionType === 'BILL_CANCELLED') field = 'cancelled';
    else if (entry.transactionType === 'ADVANCE_APPLIED') field = 'advanceApplied';
    if (!field) return;
    monthlyMap.get(key)[field] += amount;
    transactionTotals[field] += amount;
  });
  monthlyMap.forEach(row => { row.netMovement = row.given + row.bounced - row.received - row.cancelled - row.advanceApplied; });

  const selectedAccount = selectedCreditId ? accounts.find(account => account._id.toString() === selectedCreditId) : null;
  let selectedCustomer = null;
  if (selectedAccount) {
    const partyId = selectedAccount.partyId?.toString();
    const normalizedName = normalizeProductText(selectedAccount.partyName);
    const customerEntries = entries.filter(entry =>
      (partyId && entry.customerId?.toString() === partyId) ||
      (!entry.customerId && normalizeProductText(entry.customerName) === normalizedName)
    );
    const customerInvoices = groupCreditInvoices(customerEntries, range.end).sort((a, b) => new Date(b.openedAt) - new Date(a.openedAt));
    const customerMonthlyMap = new Map(enumerateMonthKeys(range.startDate, range.endDate).map(key => [key, { month: key, label: monthLabel(key), given: 0, received: 0, bounced: 0, cancelled: 0 }]));
    customerEntries.filter(entry => inRange(ledgerDate(entry), range)).forEach(entry => {
      const row = customerMonthlyMap.get(monthKey(ledgerDate(entry)));
      if (!row) return;
      const amount = Math.abs(number(entry.amount));
      if (entry.transactionType === 'CREDIT_GIVEN') row.given += amount;
      else if (entry.transactionType === 'CREDIT_RECEIVED') row.received += amount;
      else if (entry.transactionType === 'CHEQUE_BOUNCE') row.bounced += amount;
      else if (entry.transactionType === 'BILL_CANCELLED') row.cancelled += amount;
    });
    const closed = customerInvoices.filter(invoice => invoice.closedAt);
    const paymentDays = closed.map(invoice => Math.max(0, Math.round((invoice.closedAt - invoice.openedAt) / DAY_MS)));
    selectedCustomer = {
      creditId: selectedAccount._id.toString(),
      partyId,
      partyName: selectedAccount.partyName,
      partyType: selectedAccount.partyType,
      contactNumber: selectedAccount.contactNumber || '',
      outstanding: snapshot.ledgerAccounts.find(account => account.partyId === partyId)?.outstanding || 0,
      advanceBalance: snapshot.ledgerAccounts.find(account => account.partyId === partyId)?.advanceBalance || 0,
      creditLimit: round(selectedAccount.creditLimit),
      creditStatus: selectedAccount.creditStatus,
      paymentTermsDays: number(selectedAccount.paymentTermsDays) || 30,
      averageDaysToPay: paymentDays.length ? round(paymentDays.reduce((sum, days) => sum + days, 0) / paymentDays.length, 1) : null,
      openInvoices: customerInvoices.filter(invoice => invoice.outstanding > 0).slice(0, 100),
      recentInvoices: customerInvoices.slice(0, 100),
      monthly: [...customerMonthlyMap.values()].map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, ['month', 'label'].includes(key) ? value : round(value)]))),
      recentTransactions: [...customerEntries].sort((a, b) => new Date(ledgerDate(b)) - new Date(ledgerDate(a))).slice(0, 100).map(entry => ({ date: ledgerDate(entry), transactionType: entry.transactionType, amount: round(Math.abs(number(entry.amount))), invoiceNumber: entry.invoiceNumber || '', paymentMode: entry.paymentMode || '', source: entry.source || '' }))
    };
  }

  const totalCreditActivity = transactionTotals.given + transactionTotals.bounced;
  return {
    range: { startDate: range.startDate, endDate: range.endDate, dayCount: range.dayCount },
    generatedAt: new Date(),
    basis: {
      currentOutstanding: 'CreditLedger net balance, canonicalized to original customer accounts',
      movementAndDays: 'CreditLedger transaction history',
      ageingCoverage: snapshot.ageingCoverage
    },
    summary: {
      outstanding: snapshot.totalOutstanding,
      advanceBalance: snapshot.totalAdvance,
      activeAccounts: snapshot.activeAccounts,
      overdueAccounts: snapshot.overdueAccounts,
      creditGiven: round(transactionTotals.given),
      paymentsReceived: round(transactionTotals.received + transactionTotals.advanceApplied),
      bounced: round(transactionTotals.bounced),
      billCancelled: round(transactionTotals.cancelled),
      netMovement: round(transactionTotals.given + transactionTotals.bounced - transactionTotals.received - transactionTotals.cancelled - transactionTotals.advanceApplied),
      recoveryRate: percent(transactionTotals.received + transactionTotals.cancelled + transactionTotals.advanceApplied, totalCreditActivity),
      averageCreditPerInvoice: round(transactionTotals.given / Math.max(1, creditInvoiceNumbers.size)),
      averageDaysToPay: snapshot.averageDaysToPay,
      averageOpenAgeDays: snapshot.averageOpenAgeDays,
      cachedBalanceMismatchCount: snapshot.cachedBalanceMismatchCount
    },
    ageing: snapshot.ageing,
    monthly: [...monthlyMap.values()].map(row => ({ ...row, given: round(row.given), received: round(row.received), bounced: round(row.bounced), cancelled: round(row.cancelled), advanceApplied: round(row.advanceApplied), netMovement: round(row.netMovement) })),
    topOutstanding: snapshot.topOutstanding,
    customers: accounts.map(account => {
      const partyId = account.partyId?.toString() || '';
      const live = snapshot.ledgerAccounts.find(row => row.partyId === partyId);
      return { creditId: account._id.toString(), partyId, partyName: account.partyName, partyType: account.partyType, outstanding: live?.outstanding || 0, creditStatus: live?.outstanding > 0 ? 'Active' : 'Cleared' };
    }).sort((a, b) => a.partyName.localeCompare(b.partyName)),
    selectedCustomer
  };
};

const makeSkuRow = (product, fallback = {}) => {
  const packSize = extractPackSize(product?.packSize || fallback.packSize);
  return {
    key: product?._id?.toString() || fallback.key,
    productId: product?._id?.toString() || '',
    productName: product?.brandFullName || product?.name || fallback.name || 'Unknown product',
    productCode: product?.code || fallback.code || '',
    type: product?.type || fallback.type || '',
    packSize,
    currentStock: number(product?.quantity),
    currentStockPieces: boxesPiecesToTotalPieces(product?.quantity, packSize),
    stockValue: product ? calculateStockValue(product) : 0,
    retailPieces: 0,
    counterPieces: 0,
    addedPieces: 0,
    returnedPieces: 0,
    retailRevenue: 0,
    counterRevenue: 0,
    addedRevenue: 0,
    adjustmentValue: 0,
    grossRevenue: 0,
    netRevenue: 0,
    transactions: 0,
    monthly: new Map()
  };
};

const ensureSkuMonth = (row, key) => {
  if (!row.monthly.has(key)) row.monthly.set(key, { month: key, label: monthLabel(key), retailRevenue: 0, counterRevenue: 0, adjustments: 0, netRevenue: 0, quantityPieces: 0 });
  return row.monthly.get(key);
};

export const getSkuAnalytics = async (startDate, endDate) => {
  const range = normalizeAnalyticsRange(startDate, endDate);
  const [settlements, orders, products] = await Promise.all([
    loadSettlements(range, true, { includeLoadItems: true }),
    loadApprovedOrders(range),
    Product.find({ active: true }).select('brandFullName name size code type quantity packSize purchaseRate pricePerUnit mrp').lean()
  ]);
  const lookup = buildProductLookup(products);
  const rows = new Map(products.map(product => [product._id.toString(), makeSkuRow(product)]));
  let unmatchedItems = 0;
  let unattributedRevenue = 0;

  const rowForItem = (item) => {
    const product = resolveProduct(item, lookup);
    if (product) return rows.get(product._id.toString());
    unmatchedItems += 1;
    const key = `unmatched:${normalizeProductCode(item.productCode || item.itemCode) || normalizeProductText(item.productName || item.itemName) || unmatchedItems}`;
    if (!rows.has(key)) rows.set(key, makeSkuRow(null, { key, name: item.productName || item.itemName || 'Unknown product', code: item.productCode || item.itemCode || '', packSize: 1 }));
    return rows.get(key);
  };

  const allocateItems = (items, revenue, source, date, quantityField, priceField) => {
    if (!items?.length) {
      unattributedRevenue += revenue;
      return;
    }
    const prepared = items.map(item => {
      const row = rowForItem(item);
      const rawQuantity = number(item[quantityField]);
      const pieces = boxesPiecesToTotalPieces(rawQuantity, row.packSize);
      const price = number(item[priceField]);
      return { item, row, pieces, weight: Math.abs(rawQuantity * price) };
    });
    const totalWeight = prepared.reduce((sum, item) => sum + item.weight, 0);
    if (!totalWeight && revenue) unattributedRevenue += revenue;
    const key = monthKey(date);
    prepared.forEach(entry => {
      const allocated = totalWeight > 0 ? revenue * (entry.weight / totalWeight) : 0;
      if (source === 'retail') {
        entry.row.retailPieces += entry.pieces;
        entry.row.retailRevenue += allocated;
      } else {
        entry.row.counterPieces += entry.pieces;
        entry.row.counterRevenue += allocated;
      }
      entry.row.grossRevenue += allocated;
      entry.row.netRevenue += allocated;
      entry.row.transactions += 1;
      const month = ensureSkuMonth(entry.row, key);
      if (source === 'retail') month.retailRevenue += allocated;
      else month.counterRevenue += allocated;
      month.netRevenue += allocated;
      month.quantityPieces += entry.pieces;
    });
  };

  const applyDirectItem = (item, source, date, multiplier = 1) => {
    const row = rowForItem(item);
    const rawQuantity = number(item.quantity) * multiplier;
    const pieces = boxesPiecesToTotalPieces(rawQuantity, row.packSize);
    const value = itemTotal(item) * multiplier;
    const key = monthKey(date);
    const month = ensureSkuMonth(row, key);
    if (source === 'added') {
      row.addedPieces += pieces;
      row.addedRevenue += value;
      row.grossRevenue += value;
      row.netRevenue += value;
      month.netRevenue += value;
      month.quantityPieces += pieces;
    } else if (source === 'adjustment') {
      row.returnedPieces += pieces;
      row.adjustmentValue += value;
      row.netRevenue -= value;
      month.adjustments += value;
      month.netRevenue -= value;
      month.quantityPieces -= pieces;
    }
    row.transactions += 1;
  };

  settlements.forEach(collection => {
    const values = extractSettlementFinancials(collection);
    const date = collection.collectionDate;
    allocateItems(collection.driverLoadId?.pickListItems || [], values.retailGross, 'retail', date, 'sellQty', 'mrp');
    allocateItems(collection.driverLoadId?.manualProducts || [], values.manualGross, 'retail', date, 'quantity', 'mrp');
    (collection.picklistCollection?.productsAdded || []).forEach(item => applyDirectItem(item, 'added', date));
    (collection.manualProductsCollection?.productsAdded || []).forEach(item => applyDirectItem(item, 'added', date));
    (collection.counterSalesCollection?.productsAdded || []).forEach(item => applyDirectItem(item, 'added', date));
    (collection.counterSalesCollection?.orders || []).forEach(order => {
      (order.productsAdded || []).forEach(item => applyDirectItem(item, 'added', date));
    });
    const returnRecords = flattenBillCancelRecords([collection]);
    returnRecords.forEach(record => applyDirectItem(record.item, 'adjustment', date));
  });

  orders.forEach(order => {
    allocateItems(order.items || [], number(order.totalAmount), 'counter', getOrderEventDate(order), 'quantity', 'pricePerUnit');
  });

  const resultRows = [...rows.values()].map(row => {
    const soldPieces = row.retailPieces + row.counterPieces + row.addedPieces - row.returnedPieces;
    const activeDays = Math.max(1, range.dayCount);
    const averageDailyPieces = Math.max(0, soldPieces) / activeDays;
    return {
      key: row.key,
      productId: row.productId,
      productName: row.productName,
      productCode: row.productCode,
      type: row.type,
      packSize: row.packSize,
      currentStock: round(row.currentStock),
      currentStockPieces: row.currentStockPieces,
      stockValue: round(row.stockValue),
      retailQuantity: totalPiecesToBoxesPieces(row.retailPieces, row.packSize),
      counterQuantity: totalPiecesToBoxesPieces(row.counterPieces, row.packSize),
      returnedQuantity: totalPiecesToBoxesPieces(row.returnedPieces, row.packSize),
      netQuantity: totalPiecesToBoxesPieces(soldPieces, row.packSize),
      netQuantityPieces: soldPieces,
      retailRevenue: round(row.retailRevenue),
      counterRevenue: round(row.counterRevenue),
      addedRevenue: round(row.addedRevenue),
      adjustmentValue: round(row.adjustmentValue),
      grossRevenue: round(row.grossRevenue),
      netRevenue: round(row.netRevenue),
      returnRate: percent(Math.max(0, row.adjustmentValue), row.grossRevenue),
      counterShare: percent(row.counterRevenue, row.grossRevenue),
      averageDailyPieces: round(averageDailyPieces, 1),
      stockCoverDays: averageDailyPieces > 0 ? round(row.currentStockPieces / averageDailyPieces, 1) : null,
      transactions: row.transactions,
      monthly: [...row.monthly.values()].sort((a, b) => a.month.localeCompare(b.month)).map(month => ({ ...month, retailRevenue: round(month.retailRevenue), counterRevenue: round(month.counterRevenue), adjustments: round(month.adjustments), netRevenue: round(month.netRevenue) }))
    };
  }).sort((a, b) => b.netRevenue - a.netRevenue);
  resultRows.forEach((row, index) => { row.rank = index + 1; });
  const attributedRevenue = resultRows.reduce((sum, row) => sum + row.netRevenue, 0);
  const grossRevenue = resultRows.reduce((sum, row) => sum + row.grossRevenue, 0) + unattributedRevenue;
  const adjustmentValue = resultRows.reduce((sum, row) => sum + row.adjustmentValue, 0);
  const totalNetRevenue = grossRevenue - adjustmentValue;
  const sellingRows = resultRows.filter(row => row.grossRevenue !== 0 || row.adjustmentValue !== 0);

  return {
    range: { startDate: range.startDate, endDate: range.endDate, dayCount: range.dayCount },
    generatedAt: new Date(),
    basis: {
      retail: 'Finalized settlement picklist/manual items',
      counter: 'Approved counter-sale order items',
      valueAttribution: 'Authoritative transaction totals allocated by recorded item quantity and price',
      stock: 'Live Product quantity and purchase-rate valuation'
    },
    quality: {
      finalizedSettlements: settlements.length,
      approvedCounterOrders: orders.length,
      unmatchedItems,
      unattributedRevenue: round(unattributedRevenue),
      attributedRevenue: round(attributedRevenue),
      attributionCoverage: percent(Math.max(0, attributedRevenue), Math.max(0, totalNetRevenue))
    },
    summary: {
      netRevenue: round(totalNetRevenue),
      grossRevenue: round(grossRevenue),
      adjustmentValue: round(adjustmentValue),
      netQuantityPieces: sellingRows.reduce((sum, row) => sum + row.netQuantityPieces, 0),
      sellingSkus: sellingRows.length,
      totalActiveSkus: products.length,
      retailRevenue: round(resultRows.reduce((sum, row) => sum + row.retailRevenue + row.addedRevenue, 0)),
      counterRevenue: round(resultRows.reduce((sum, row) => sum + row.counterRevenue, 0)),
      stockValue: round(resultRows.reduce((sum, row) => sum + row.stockValue, 0)),
      lowStock: resultRows.filter(row => row.productId && row.currentStock < LOW_STOCK_THRESHOLD).length
    },
    top: sellingRows.slice(0, 15),
    bottom: [...sellingRows].sort((a, b) => a.netRevenue - b.netRevenue).slice(0, 15),
    products: resultRows
  };
};

export const getAnalyticsSection = async (section, options = {}) => {
  const { startDate, endDate, customerId } = options;
  switch (section) {
    case 'contribution': return getContributionAnalytics(startDate, endDate);
    case 'returns': return getReturnsAnalytics(startDate, endDate);
    case 'sales': return getSalesAnalytics(startDate, endDate);
    case 'expenses': return getExpenseAnalytics(startDate, endDate);
    case 'credit': return getCreditAnalytics(startDate, endDate, customerId);
    case 'sku': return getSkuAnalytics(startDate, endDate);
    default: throw new Error(`Unknown analytics section: ${section}`);
  }
};

export default {
  getOverviewAnalytics,
  getAnalyticsSection,
  getContributionAnalytics,
  getReturnsAnalytics,
  getSalesAnalytics,
  getExpenseAnalytics,
  getCreditAnalytics,
  getSkuAnalytics
};

/**
 * Business Analytics Service
 * Comprehensive analytics for the Mahavir ERP system
 * Provides detailed business intelligence data with date filtering
 */

import CashCollection from '../models/CashCollection.js';
import DriverLoad from '../models/DriverLoad.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import Expense from '../models/Expense.js';
import ChequeManagement from '../models/ChequeManagement.js';
import CreditManagement from '../models/CreditManagement.js';
import Product from '../models/Product.js';
import Driver from '../models/Driver.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import { counterSaleProductKey } from '../utils/counterSalesReport.js';
import { businessAnalyticsDates } from '../utils/businessAnalyticsDates.js';

/**
 * Get comprehensive business analytics
 * @param {Date} startDate - Start date for filtering
 * @param {Date} endDate - End date for filtering
 * @returns {Object} Complete business analytics data
 */
export const getComprehensiveAnalytics = async (startDate, endDate) => {
  const { start, end } = businessAnalyticsDates(startDate, endDate);

  // Load each source collection once. Several analytics cards reuse the same
  // records, so sharing these projected datasets avoids duplicate database scans.
  const [
    collections,
    loads,
    orders,
    expenses,
    cheques,
    credits,
    drivers,
    retailers,
    wholesalers,
    products
  ] = await Promise.all([
    CashCollection.find({ collectionDate: { $gte: start, $lte: end } })
      .select('collectionDate driverId driverName status totalCashCollected totalChequeReceived totalCreditGiven totalOnlineReceived expectedCash variance totalBillCancelAmount picklistCollection.totalCollected picklistCollection.variance counterSalesCollection.totalCollected counterSalesCollection.totalVariance')
      .populate('driverId', 'name phone')
      .lean(),
    DriverLoad.find({ scheduledDate: { $gte: start, $lte: end } })
      .select('scheduledDate driverId driverName status grandTotals totalStockValue pickListTotals counterSalesTotals')
      .populate('driverId', 'name phone')
      .lean(),
    CounterSaleOrder.find({ createdAt: { $gte: start, $lte: end }, status: { $nin: ['Cancelled', 'Deleted'] } })
      .select('createdAt status totalAmount paidAmount paymentStatus customerId customerName customerType paymentDetails paymentMethod items.productId items.productName items.productCode items.quantity items.pricePerUnit')
      .lean(),
    Expense.find({ date: { $gte: start, $lte: end } })
      .select('date category amount paymentMode')
      .lean(),
    ChequeManagement.find({ depositDate: { $gte: start, $lte: end } })
      .select('depositDate amount status bankName source')
      .lean(),
    CreditManagement.aggregate([
      {
        $project: {
          outstandingBalance: 1,
          totalCreditGiven: 1,
          totalPaymentReceived: 1,
          creditStatus: 1,
          partyType: 1,
          partyName: 1,
          creditLimit: 1,
          lastTransaction: { $arrayElemAt: ['$transactions', -1] }
        }
      }
    ]),
    Driver.find({ active: true }).select('name phone role bottleVariance').lean(),
    Retailer.find({ active: true }).select('totalCreditBalance').lean(),
    Wholesaler.find({ active: true }).select('totalCreditBalance outstandingBalance').lean(),
    Product.find({ active: true }).select('name code quantity mrp pricePerUnit').lean()
  ]);

  // Build independent views in parallel from the shared source records.
  const [
    collectionStats,
    dispatchStats,
    counterSaleStats,
    expenseStats,
    chequeStats,
    creditStats,
    driverStats,
    customerStats,
    productStats,
    dailyTrends
  ] = await Promise.all([
    getCollectionAnalytics(start, end, collections),
    getDispatchAnalytics(start, end, loads),
    getCounterSaleAnalytics(start, end, orders, products),
    getExpenseAnalytics(start, end, expenses),
    getChequeAnalytics(start, end, cheques),
    getCreditAnalytics(start, end, credits),
    getDriverPerformanceAnalytics(start, end, { drivers, collections, loads }),
    getCustomerAnalytics(start, end, { retailers, wholesalers, orders }),
    getProductAnalytics(start, end, { products, orders }),
    getDailyTrends(start, end, { collections, expenses, orders })
  ]);

  // Calculate summary KPIs
  const summary = calculateSummaryKPIs(collectionStats, dispatchStats, counterSaleStats, expenseStats);

  return {
    dateRange: { startDate: start, endDate: end },
    summary,
    collections: collectionStats,
    dispatches: dispatchStats,
    counterSales: counterSaleStats,
    expenses: expenseStats,
    cheques: chequeStats,
    credits: creditStats,
    drivers: driverStats,
    customers: customerStats,
    products: productStats,
    dailyTrends,
    generatedAt: new Date()
  };
};

/**
 * Cash Collection Analytics
 */
const getCollectionAnalytics = async (start, end, preloadedCollections = null) => {
  const collections = preloadedCollections || await CashCollection.find({
    collectionDate: { $gte: start, $lte: end }
  })
    .select('collectionDate driverId status totalCashCollected totalChequeReceived totalCreditGiven totalOnlineReceived expectedCash variance totalBillCancelAmount picklistCollection.totalCollected picklistCollection.variance counterSalesCollection.totalCollected counterSalesCollection.totalVariance')
    .populate('driverId', 'name phone')
    .lean();

  let totalCash = 0, totalCheque = 0, totalCredit = 0, totalExpected = 0;
  let totalVariance = 0, totalBillCancel = 0;
  let submitted = 0, verified = 0, reconciled = 0;
  const byDriver = {};
  const byDate = {};
  const paymentMethodBreakdown = { cash: 0, cheque: 0, credit: 0 };
  
  // Picklist vs Counter Sales breakdown
  let picklistTotal = 0, counterSalesTotal = 0;
  let picklistVariance = 0, counterSalesVariance = 0;

  collections.forEach(c => {
    // Main totals
    const cash = c.totalCashCollected || 0;
    const cheque = c.totalChequeReceived || 0;
    const credit = c.totalCreditGiven || 0;
    const expected = c.expectedCash || 0;
    const variance = c.variance || 0;
    const billCancel = c.totalBillCancelAmount || 0;

    totalCash += cash;
    totalCheque += cheque;
    totalCredit += credit;
    totalExpected += expected;
    totalVariance += variance;
    totalBillCancel += billCancel;

    // Picklist breakdown
    if (c.picklistCollection) {
      picklistTotal += c.picklistCollection.totalCollected || 0;
      picklistVariance += c.picklistCollection.variance || 0;
    }

    // Counter Sales breakdown
    if (c.counterSalesCollection) {
      counterSalesTotal += c.counterSalesCollection.totalCollected || 0;
      counterSalesVariance += c.counterSalesCollection.totalVariance || 0;
    }

    paymentMethodBreakdown.cash += cash;
    paymentMethodBreakdown.cheque += cheque;
    paymentMethodBreakdown.credit += credit;

    // Status counts
    if (c.status === 'Submitted') submitted++;
    if (c.status === 'Verified') verified++;
    if (c.status === 'Reconciled') reconciled++;

    // By Driver
    const driverName = c.driverId?.name || c.driverName || 'Unknown';
    const driverId = c.driverId?._id?.toString() || 'unknown';
    if (!byDriver[driverId]) {
      byDriver[driverId] = { 
        name: driverName, 
        cash: 0, cheque: 0, credit: 0, expected: 0, 
        variance: 0, billCancel: 0, count: 0 
      };
    }
    byDriver[driverId].cash += cash;
    byDriver[driverId].cheque += cheque;
    byDriver[driverId].credit += credit;
    byDriver[driverId].expected += expected;
    byDriver[driverId].variance += variance;
    byDriver[driverId].billCancel += billCancel;
    byDriver[driverId].count++;

    // By Date
    const dateKey = new Date(c.collectionDate).toISOString().split('T')[0];
    if (!byDate[dateKey]) {
      byDate[dateKey] = { date: dateKey, cash: 0, cheque: 0, credit: 0, total: 0, count: 0 };
    }
    byDate[dateKey].cash += cash;
    byDate[dateKey].cheque += cheque;
    byDate[dateKey].credit += credit;
    byDate[dateKey].total += cash + cheque;
    byDate[dateKey].count++;
  });

  return {
    totalCollections: collections.length,
    totalCash,
    totalCheque,
    totalCredit,
    totalCollected: totalCash + totalCheque,
    totalExpected,
    totalVariance,
    totalBillCancel,
    collectionEfficiency: totalExpected > 0 ? ((totalCash + totalCheque) / totalExpected * 100) : 0,
    statusBreakdown: { submitted, verified, reconciled },
    paymentMethodBreakdown,
    dispatchTypeBreakdown: {
      picklist: { total: picklistTotal, variance: picklistVariance },
      counterSales: { total: counterSalesTotal, variance: counterSalesVariance }
    },
    byDriver: Object.values(byDriver).sort((a, b) => b.cash + b.cheque - (a.cash + a.cheque)),
    byDate: Object.values(byDate).sort((a, b) => new Date(a.date) - new Date(b.date))
  };
};

/**
 * Dispatch/Driver Load Analytics
 */
const getDispatchAnalytics = async (start, end, preloadedLoads = null) => {
  const loads = preloadedLoads || await DriverLoad.find({
    scheduledDate: { $gte: start, $lte: end }
  }).populate('driverId', 'name phone').lean();

  let totalValue = 0, picklistValue = 0, counterSaleValue = 0;
  let completedCount = 0, pendingCount = 0, inProgressCount = 0;
  const byDriver = {};
  const byDate = {};

  loads.forEach(load => {
    const value = load.grandTotals?.totalExpectedCollection || load.totalStockValue || 0;
    totalValue += value;

    // Picklist vs Counter Sale values
    picklistValue += load.pickListTotals?.totalCollected || load.pickListTotals?.totalMrpValue || 0;
    counterSaleValue += load.counterSalesTotals?.totalAmount || 0;

    // Status counts
    if (load.status === 'Completed' || load.status === 'Finalized') completedCount++;
    else if (load.status === 'Pending') pendingCount++;
    else inProgressCount++;

    // By Driver
    const driverName = load.driverName || load.driverId?.name || 'Unknown';
    const driverId = load.driverId?._id?.toString() || load.driverId?.toString() || 'unknown';
    if (!byDriver[driverId]) {
      byDriver[driverId] = { name: driverName, totalValue: 0, picklistValue: 0, counterSaleValue: 0, count: 0 };
    }
    byDriver[driverId].totalValue += value;
    byDriver[driverId].picklistValue += load.pickListTotals?.totalCollected || 0;
    byDriver[driverId].counterSaleValue += load.counterSalesTotals?.totalAmount || 0;
    byDriver[driverId].count++;

    // By Date
    const dateKey = new Date(load.scheduledDate).toISOString().split('T')[0];
    if (!byDate[dateKey]) {
      byDate[dateKey] = { date: dateKey, totalValue: 0, count: 0 };
    }
    byDate[dateKey].totalValue += value;
    byDate[dateKey].count++;
  });

  return {
    totalLoads: loads.length,
    totalValue,
    picklistValue,
    counterSaleValue,
    avgLoadValue: loads.length > 0 ? totalValue / loads.length : 0,
    statusBreakdown: { completed: completedCount, pending: pendingCount, inProgress: inProgressCount },
    byDriver: Object.values(byDriver).sort((a, b) => b.totalValue - a.totalValue),
    byDate: Object.values(byDate).sort((a, b) => new Date(a.date) - new Date(b.date))
  };
};

/**
 * Counter Sale Analytics
 */
const getCounterSaleAnalytics = async (start, end, preloadedOrders = null, products = []) => {
  const orders = preloadedOrders || await CounterSaleOrder.find({
    createdAt: { $gte: start, $lte: end }, status: { $nin: ['Cancelled', 'Deleted'] }
  }).lean();

  let totalAmount = 0, paidAmount = 0, creditAmount = 0;
  let approved = 0, pending = 0, cancelled = 0;
  let paid = 0, partial = 0, credited = 0;
  const byCustomerType = { Retailer: 0, Wholesaler: 0 };
  const byPaymentStatus = {};
  const byPayment = {};
  const topProducts = Object.fromEntries(products.map(product => {
    const id = counterSaleProductKey({ productId: product._id, productCode: product.code, productName: product.name });
    return [id, { id, sku: product.code || '', name: product.name || 'Unknown', quantity: 0, value: 0 }];
  }));
  const byDate = {};

  orders.forEach(order => {
    totalAmount += order.totalAmount || 0;
    paidAmount += order.paidAmount || 0;

    // Status counts
    if (order.status === 'Approved') approved++;
    else if (order.status === 'Pending') pending++;
    else if (order.status === 'Cancelled') cancelled++;

    // Payment status
    if (order.paymentStatus === 'Paid') paid++;
    else if (order.paymentStatus === 'Partial') partial++;
    else credited++;

    // Customer type
    if (order.customerType) {
      byCustomerType[order.customerType] = (byCustomerType[order.customerType] || 0) + (order.totalAmount || 0);
    }

    if (order.paymentDetails?.length) {
      for (const payment of order.paymentDetails) {
        const method = payment.paymentType || 'Other';
        byPayment[method] = (byPayment[method] || 0) + (Number(payment.amount) || 0);
      }
    } else if (order.paidAmount) {
      const method = order.paymentMethod || 'Other';
      byPayment[method] = (byPayment[method] || 0) + Number(order.paidAmount);
    }

    // Products
    if (order.items) {
      order.items.forEach(item => {
        const productName = item.productName || 'Unknown';
        const productKey = counterSaleProductKey(item);
        if (!topProducts[productKey]) {
          topProducts[productKey] = { id: productKey, sku: item.productCode || '', name: productName, quantity: 0, value: 0 };
        }
        topProducts[productKey].quantity += Number(item.quantity) || 0;
        topProducts[productKey].value += (Number(item.quantity) || 0) * (Number(item.pricePerUnit) || 0);
      });
    }

    // By Date
    const dateKey = new Date(order.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    if (!byDate[dateKey]) {
      byDate[dateKey] = { date: dateKey, amount: 0, count: 0 };
    }
    byDate[dateKey].amount += order.totalAmount || 0;
    byDate[dateKey].count++;
  });

  creditAmount = totalAmount - paidAmount;

  return {
    totalOrders: orders.length,
    totalAmount,
    paidAmount,
    creditAmount,
    avgOrderValue: orders.length > 0 ? totalAmount / orders.length : 0,
    statusBreakdown: { approved, pending, cancelled },
    paymentStatusBreakdown: { paid, partial, credited },
    byCustomerType,
    byPayment,
    topProducts: Object.values(topProducts).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name)),
    byDate: Object.values(byDate).sort((a, b) => new Date(a.date) - new Date(b.date))
  };
};

/**
 * Expense Analytics
 */
const getExpenseAnalytics = async (start, end, preloadedExpenses = null) => {
  const expenses = preloadedExpenses || await Expense.find({
    date: { $gte: start, $lte: end }
  }).lean();

  let totalAmount = 0;
  const byCategory = {};
  const byPaymentMode = {};
  const byDate = {};

  expenses.forEach(exp => {
    const amount = exp.amount || 0;
    totalAmount += amount;

    // By Category
    const category = exp.category || 'Other';
    if (!byCategory[category]) {
      byCategory[category] = { category, amount: 0, count: 0 };
    }
    byCategory[category].amount += amount;
    byCategory[category].count++;

    // By Payment Mode
    const mode = exp.paymentMode || 'Cash';
    if (!byPaymentMode[mode]) {
      byPaymentMode[mode] = { mode, amount: 0, count: 0 };
    }
    byPaymentMode[mode].amount += amount;
    byPaymentMode[mode].count++;

    // By Date
    const dateKey = new Date(exp.date).toISOString().split('T')[0];
    if (!byDate[dateKey]) {
      byDate[dateKey] = { date: dateKey, amount: 0, count: 0 };
    }
    byDate[dateKey].amount += amount;
    byDate[dateKey].count++;
  });

  return {
    totalExpenses: expenses.length,
    totalAmount,
    avgExpensePerDay: expenses.length > 0 ? totalAmount / Object.keys(byDate).length : 0,
    byCategory: Object.values(byCategory).sort((a, b) => b.amount - a.amount),
    byPaymentMode: Object.values(byPaymentMode).sort((a, b) => b.amount - a.amount),
    byDate: Object.values(byDate).sort((a, b) => new Date(a.date) - new Date(b.date))
  };
};

/**
 * Cheque Analytics
 */
const getChequeAnalytics = async (start, end, preloadedCheques = null) => {
  const cheques = preloadedCheques || await ChequeManagement.find({
    depositDate: { $gte: start, $lte: end }
  }).lean();

  let totalAmount = 0, pendingAmount = 0, clearedAmount = 0, bouncedAmount = 0;
  let pendingCount = 0, clearedCount = 0, bouncedCount = 0, depositedCount = 0;
  const byBank = {};
  const bySource = {};
  const byStatus = {};

  cheques.forEach(cheque => {
    const amount = cheque.amount || 0;
    totalAmount += amount;

    // Status breakdown
    const status = cheque.status || 'Pending';
    if (status === 'Pending') { pendingAmount += amount; pendingCount++; }
    else if (status === 'Cleared') { clearedAmount += amount; clearedCount++; }
    else if (status === 'Bounced') { bouncedAmount += amount; bouncedCount++; }
    else if (status === 'Deposited') { depositedCount++; }

    // By Bank
    const bank = cheque.bankName || 'Unknown';
    if (!byBank[bank]) {
      byBank[bank] = { bank, amount: 0, count: 0 };
    }
    byBank[bank].amount += amount;
    byBank[bank].count++;

    // By Source
    const source = cheque.source || 'Manual Entry';
    if (!bySource[source]) {
      bySource[source] = { source, amount: 0, count: 0 };
    }
    bySource[source].amount += amount;
    bySource[source].count++;
  });

  const clearanceRate = (pendingCount + clearedCount + bouncedCount) > 0 
    ? (clearedCount / (pendingCount + clearedCount + bouncedCount) * 100) : 0;
  const bounceRate = (pendingCount + clearedCount + bouncedCount) > 0 
    ? (bouncedCount / (pendingCount + clearedCount + bouncedCount) * 100) : 0;

  return {
    totalCheques: cheques.length,
    totalAmount,
    pendingAmount,
    clearedAmount,
    bouncedAmount,
    statusBreakdown: { 
      pending: pendingCount, 
      deposited: depositedCount,
      cleared: clearedCount, 
      bounced: bouncedCount 
    },
    clearanceRate,
    bounceRate,
    byBank: Object.values(byBank).sort((a, b) => b.amount - a.amount),
    bySource: Object.values(bySource).sort((a, b) => b.amount - a.amount)
  };
};

/**
 * Credit Analytics
 */
const getCreditAnalytics = async (start, end, preloadedCredits = null) => {
  const credits = preloadedCredits || await CreditManagement.find({})
    .select('outstandingBalance totalCreditGiven totalPaymentReceived creditStatus partyType partyName transactions')
    .lean();

  let totalOutstanding = 0, totalGiven = 0, totalReceived = 0;
  let activeCount = 0, overdueCount = 0, clearedCount = 0;
  const byPartyType = { Retailer: 0, Wholesaler: 0, Other: 0 };
  const agingBuckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
  const topDebtors = [];

  const now = new Date();

  credits.forEach(credit => {
    const outstanding = credit.outstandingBalance || 0;
    totalOutstanding += outstanding;
    totalGiven += credit.totalCreditGiven || 0;
    totalReceived += credit.totalPaymentReceived || 0;

    // Status counts
    if (credit.creditStatus === 'Active') activeCount++;
    else if (credit.creditStatus === 'Overdue') overdueCount++;
    else if (credit.creditStatus === 'Cleared') clearedCount++;

    // By Party Type
    const partyType = credit.partyType || 'Other';
    byPartyType[partyType] = (byPartyType[partyType] || 0) + outstanding;

    // Aging (based on last transaction date)
    const lastTxn = credit.lastTransaction || (
      credit.transactions?.length ? credit.transactions[credit.transactions.length - 1] : null
    );
    if (lastTxn && outstanding > 0) {
      const daysSinceTxn = Math.floor((now - new Date(lastTxn.date)) / (1000 * 60 * 60 * 24));
      
      if (daysSinceTxn <= 30) agingBuckets['0-30'] += outstanding;
      else if (daysSinceTxn <= 60) agingBuckets['31-60'] += outstanding;
      else if (daysSinceTxn <= 90) agingBuckets['61-90'] += outstanding;
      else agingBuckets['90+'] += outstanding;
    }

    // Top Debtors
    if (outstanding > 0) {
      topDebtors.push({
        partyName: credit.partyName,
        partyType: credit.partyType,
        outstanding,
        creditLimit: credit.creditLimit || 0
      });
    }
  });

  return {
    totalAccounts: credits.length,
    totalOutstanding,
    totalGiven,
    totalReceived,
    recoveryRate: totalGiven > 0 ? (totalReceived / totalGiven * 100) : 0,
    statusBreakdown: { active: activeCount, overdue: overdueCount, cleared: clearedCount },
    byPartyType,
    agingBuckets,
    topDebtors: topDebtors.sort((a, b) => b.outstanding - a.outstanding).slice(0, 10)
  };
};

/**
 * Driver Performance Analytics
 */
const getDriverPerformanceAnalytics = async (start, end, preloaded = {}) => {
  let { drivers, collections, loads } = preloaded;
  if (!drivers || !collections || !loads) {
    [drivers, collections, loads] = await Promise.all([
      Driver.find({ active: true }).lean(),
      CashCollection.find({ collectionDate: { $gte: start, $lte: end } }).lean(),
      DriverLoad.find({ scheduledDate: { $gte: start, $lte: end } }).lean()
    ]);
  }

  const driverStats = {};

  // Initialize driver stats
  drivers.forEach(driver => {
    driverStats[driver._id.toString()] = {
      id: driver._id,
      name: driver.name,
      phone: driver.phone,
      role: driver.role,
      totalCollected: 0,
      totalExpected: 0,
      variance: 0,
      loads: 0,
      collections: 0,
      efficiency: 0,
      bottleVariance: driver.bottleVariance || 0
    };
  });

  // Aggregate collections
  collections.forEach(c => {
    const driverId = (c.driverId?._id || c.driverId)?.toString();
    if (driverStats[driverId]) {
      driverStats[driverId].totalCollected += (c.totalCashCollected || 0) + (c.totalChequeReceived || 0);
      driverStats[driverId].totalExpected += c.expectedCash || 0;
      driverStats[driverId].variance += c.variance || 0;
      driverStats[driverId].collections++;
    }
  });

  // Aggregate loads
  loads.forEach(load => {
    const driverId = (load.driverId?._id || load.driverId)?.toString();
    if (driverStats[driverId]) {
      driverStats[driverId].loads++;
    }
  });

  // Calculate efficiency
  Object.values(driverStats).forEach(driver => {
    driver.efficiency = driver.totalExpected > 0 
      ? (driver.totalCollected / driver.totalExpected * 100) : 0;
  });

  return Object.values(driverStats)
    .filter(d => d.role === 'Driver')
    .sort((a, b) => b.totalCollected - a.totalCollected);
};

/**
 * Customer Analytics
 */
const getCustomerAnalytics = async (start, end, preloaded = {}) => {
  let { retailers, wholesalers, orders } = preloaded;
  if (!retailers || !wholesalers || !orders) {
    [retailers, wholesalers, orders] = await Promise.all([
      Retailer.find({ active: true }).lean(),
      Wholesaler.find({ active: true }).lean(),
      CounterSaleOrder.find({ createdAt: { $gte: start, $lte: end }, status: { $nin: ['Cancelled', 'Deleted'] } }).lean()
    ]);
  }

  const customerPurchases = {};

  orders.forEach(order => {
    const customerId = order.customerId?.toString() || 'unknown';
    if (!customerPurchases[customerId]) {
      customerPurchases[customerId] = {
        id: customerId,
        name: order.customerName || 'Unknown',
        type: order.customerType || 'Unknown',
        totalOrders: 0,
        totalAmount: 0,
        paidAmount: 0
      };
    }
    customerPurchases[customerId].totalOrders++;
    customerPurchases[customerId].totalAmount += order.totalAmount || 0;
    customerPurchases[customerId].paidAmount += order.paidAmount || 0;
  });

  // Calculate credit balances
  let totalRetailerCredit = 0, totalWholesalerCredit = 0;
  retailers.forEach(r => totalRetailerCredit += r.totalCreditBalance || 0);
  wholesalers.forEach(w => totalWholesalerCredit += w.totalCreditBalance || w.outstandingBalance || 0);

  return {
    totalRetailers: retailers.length,
    totalWholesalers: wholesalers.length,
    totalRetailerCredit,
    totalWholesalerCredit,
    topCustomers: Object.values(customerPurchases).sort((a, b) => b.totalAmount - a.totalAmount).slice(0, 10),
    customersByRoute: {} // Can be expanded later
  };
};

/**
 * Product Analytics
 */
const getProductAnalytics = async (start, end, preloaded = {}) => {
  let { products, orders } = preloaded;
  if (!products || !orders) {
    [products, orders] = await Promise.all([
      Product.find({ active: true }).lean(),
      CounterSaleOrder.find({ createdAt: { $gte: start, $lte: end }, status: { $nin: ['Cancelled', 'Deleted'] } }).lean()
    ]);
  }
  const approvedOrders = orders.filter(order => order.status === 'Approved');

  const productSales = {};

  approvedOrders.forEach(order => {
    if (order.items) {
      order.items.forEach(item => {
        const productId = item.productId?.toString() || 'unknown';
        const productName = item.productName || 'Unknown';
        
        if (!productSales[productId]) {
          productSales[productId] = {
            id: productId,
            name: productName,
            code: item.productCode || '',
            quantitySold: 0,
            totalRevenue: 0,
            orderCount: 0
          };
        }
        productSales[productId].quantitySold += item.quantity || 0;
        productSales[productId].totalRevenue += (item.quantity || 0) * (item.pricePerUnit || 0);
        productSales[productId].orderCount++;
      });
    }
  });

  // Add stock info
  products.forEach(product => {
    const productId = product._id.toString();
    if (productSales[productId]) {
      productSales[productId].currentStock = product.quantity || 0;
      productSales[productId].mrp = product.mrp || product.pricePerUnit || 0;
    }
  });

  const totalProducts = products.length;
  const lowStockProducts = products.filter(p => (p.quantity || 0) < 10).length;
  const outOfStockProducts = products.filter(p => (p.quantity || 0) === 0).length;

  return {
    totalProducts,
    lowStockProducts,
    outOfStockProducts,
    topSellingProducts: Object.values(productSales).sort((a, b) => b.quantitySold - a.quantitySold).slice(0, 15),
    topRevenueProducts: Object.values(productSales).sort((a, b) => b.totalRevenue - a.totalRevenue).slice(0, 15)
  };
};

/**
 * Daily Trends
 */
const getDailyTrends = async (start, end, preloaded = {}) => {
  let { collections, expenses, orders } = preloaded;
  if (!collections || !expenses || !orders) {
    [collections, expenses, orders] = await Promise.all([
      CashCollection.find({ collectionDate: { $gte: start, $lte: end } }).lean(),
      Expense.find({ date: { $gte: start, $lte: end } }).lean(),
      CounterSaleOrder.find({ createdAt: { $gte: start, $lte: end }, status: { $nin: ['Cancelled', 'Deleted'] } }).lean()
    ]);
  }

  const dailyData = {};

  // Helper to init daily record
  const initDay = (dateKey) => {
    if (!dailyData[dateKey]) {
      dailyData[dateKey] = {
        date: dateKey,
        collections: 0,
        cash: 0,
        cheque: 0,
        credit: 0,
        expenses: 0,
        counterSales: 0,
        counterSalesCount: 0,
        netCash: 0
      };
    }
  };

  // Collections
  collections.forEach(c => {
    const dateKey = new Date(c.collectionDate).toISOString().split('T')[0];
    initDay(dateKey);
    dailyData[dateKey].collections++;
    dailyData[dateKey].cash += c.totalCashCollected || 0;
    dailyData[dateKey].cheque += c.totalChequeReceived || 0;
    dailyData[dateKey].credit += c.totalCreditGiven || 0;
  });

  // Expenses
  expenses.forEach(e => {
    const dateKey = new Date(e.date).toISOString().split('T')[0];
    initDay(dateKey);
    dailyData[dateKey].expenses += e.amount || 0;
  });

  // Counter Sales
  orders.forEach(o => {
    const dateKey = new Date(o.createdAt).toISOString().split('T')[0];
    initDay(dateKey);
    dailyData[dateKey].counterSales += o.totalAmount || 0;
    dailyData[dateKey].counterSalesCount++;
  });

  // Calculate net cash
  Object.values(dailyData).forEach(day => {
    day.netCash = day.cash + day.cheque - day.expenses;
  });

  return Object.values(dailyData).sort((a, b) => new Date(a.date) - new Date(b.date));
};

/**
 * Calculate Summary KPIs
 */
const calculateSummaryKPIs = (collections, dispatches, counterSales, expenses) => {
  const totalRevenue = (collections.totalCash || 0) + (collections.totalCheque || 0) + (counterSales.paidAmount || 0);
  const totalExpenses = expenses.totalAmount || 0;
  const netProfit = totalRevenue - totalExpenses;
  const profitMargin = totalRevenue > 0 ? (netProfit / totalRevenue * 100) : 0;

  return {
    totalRevenue,
    totalExpenses,
    netProfit,
    profitMargin,
    totalCollected: collections.totalCollected || 0,
    totalExpected: collections.totalExpected || 0,
    collectionEfficiency: collections.collectionEfficiency || 0,
    totalVariance: collections.totalVariance || 0,
    totalLoads: dispatches.totalLoads || 0,
    avgLoadValue: dispatches.avgLoadValue || 0,
    counterSalesTotal: counterSales.totalAmount || 0,
    counterSalesCount: counterSales.totalOrders || 0,
    avgOrderValue: counterSales.avgOrderValue || 0,
    totalCreditOutstanding: 0, // Will be calculated in credits
    chequesPending: 0 // Will be calculated in cheques
  };
};

/**
 * Export data to Excel format
 */
export const getExportData = async (startDate, endDate, reportType) => {
  const { start, end } = businessAnalyticsDates(startDate, endDate);

  switch (reportType) {
    case 'collections':
      return await CashCollection.find({
        collectionDate: { $gte: start, $lte: end }
      }).populate('driverId', 'name phone').lean();
    
    case 'dispatches':
      return await DriverLoad.find({
        scheduledDate: { $gte: start, $lte: end }
      }).populate('driverId', 'name phone').lean();
    
    case 'counter-sales':
      return await CounterSaleOrder.find({
        createdAt: { $gte: start, $lte: end }, status: { $nin: ['Cancelled', 'Deleted'] }
      }).populate('items.productId', 'code name').sort({ createdAt: 1, orderNumber: 1 }).lean();
    
    case 'expenses':
      return await Expense.find({
        date: { $gte: start, $lte: end }
      }).lean();
    
    case 'cheques':
      return await ChequeManagement.find({
        depositDate: { $gte: start, $lte: end }
      }).lean();
    
    case 'credits':
      return await CreditManagement.find({}).lean();
    
    default:
      return [];
  }
};

export default {
  getComprehensiveAnalytics,
  getExportData
};

/**
 * Calculation Engine Service
 * Centralized business logic for all financial calculations
 * Matches Excel formulas exactly for accuracy
 */

/**
 * Calculate Expected Cash
 * Formula: Net Sale – Credit Given + Credit Received (Cash) – Expenses (Cash)
 * @param {Object} collection - CashCollection document
 * @returns {Number} Expected cash amount
 */
export const calculateExpectedCash = (collection) => {
  const netSale = calculateNetSale(collection);
  const creditGiven = collection.totalCreditGiven || 0;
  const creditReceivedCash = collection.totalCreditReceivedCash || 0;
  const expensesCash = collection.totalExpensesCash || 0;
  
  return netSale - creditGiven + creditReceivedCash - expensesCash;
};

/**
 * Calculate Cash Difference
 * Formula: Actual Cash – Expected Cash
 * @param {Object} collection - CashCollection document
 * @returns {Number} Cash difference (positive = excess, negative = shortage)
 */
export const calculateCashDifference = (collection) => {
  const expectedCash = calculateExpectedCash(collection);
  const actualCash = collection.totalCashCollected || 0;
  
  return actualCash - expectedCash;
};

/**
 * Calculate Net Sale
 * Formula: Total Load – Total Returns – Gliss Out
 * @param {Object} collection - CashCollection document or DriverLoad document
 * @returns {Number} Net sale amount
 */
export const calculateNetSale = (collection) => {
  const totalLoad = collection.totalLoadAmount || 0;
  const totalReturns = collection.totalReturnAmount || collection.totalInAmount || 0;
  const glissOut = collection.glissOut || 0;
  
  return totalLoad - totalReturns - glissOut;
};

/**
 * Calculate RGB Difference
 * Formula: RGB Load – (RGB Return + Today Empty + Short Empty)
 * @param {Object} collection - CashCollection document
 * @returns {Number} RGB difference (positive = short, negative = excess)
 */
export const calculateRGBDifference = (collection) => {
  const rgbLoad = collection.rgbLoad || 0;
  const rgbReturn = collection.rgbReturn || 0;
  const todayEmpty = collection.todayEmpty || 0;
  const shortEmpty = collection.shortEmpty || 0;
  
  return rgbLoad - (rgbReturn + todayEmpty + shortEmpty);
};

/**
 * Calculate Pending Cash
 * This is essentially the cash difference
 * @param {Object} collection - CashCollection document
 * @returns {Number} Pending cash amount
 */
export const calculatePendingCash = (collection) => {
  return Math.abs(calculateCashDifference(collection));
};

/**
 * Calculate Pending Cheques
 * Sum of all cheques that are not yet cleared
 * @param {Array} cheques - Array of cheque objects
 * @returns {Number} Total pending cheques amount
 */
export const calculatePendingCheques = (cheques = []) => {
  return cheques
    .filter(c => c.status === 'Pending' || c.status === 'Deposited')
    .reduce((sum, c) => sum + (c.amount || 0), 0);
};

/**
 * Calculate Pending Credits
 * Outstanding credit amount from credit management
 * @param {Number} outstandingBalance - Outstanding balance from CreditManagement
 * @returns {Number} Pending credits amount
 */
export const calculatePendingCredits = (outstandingBalance = 0) => {
  return Math.max(0, outstandingBalance);
};

/**
 * Calculate Pending Bounces
 * Sum of all bounced cheques that have not been fully recovered
 * @param {Array} bouncedCheques - Array of bounced cheque objects
 * @returns {Number} Total pending bounce recovery amount
 */
export const calculatePendingBounces = (bouncedCheques = []) => {
  return bouncedCheques
    .filter(c => c.status === 'Bounced' && (c.outstandingAmount || c.amount) > 0)
    .reduce((sum, c) => sum + (c.outstandingAmount || c.amount || 0), 0);
};

/**
 * Calculate Overall Pending Amount
 * Sum of all pending amounts across all categories
 * @param {Object} collection - CashCollection document
 * @param {Array} cheques - Array of cheque objects
 * @param {Array} bouncedCheques - Array of bounced cheque objects
 * @param {Number} creditOutstanding - Outstanding credit balance
 * @returns {Object} Breakdown of all pending amounts
 */
export const calculateOverallPending = (collection, cheques = [], bouncedCheques = [], creditOutstanding = 0) => {
  const pendingCash = calculatePendingCash(collection);
  const pendingCheques = calculatePendingCheques(cheques);
  const pendingCredits = calculatePendingCredits(creditOutstanding);
  const pendingBounces = calculatePendingBounces(bouncedCheques);
  const pendingRGB = Math.abs(calculateRGBDifference(collection));
  
  return {
    pendingCash,
    pendingCheques,
    pendingCredits,
    pendingBounces,
    pendingRGB,
    total: pendingCash + pendingCheques + pendingCredits + pendingBounces + pendingRGB
  };
};

/**
 * Calculate Cash In Hand
 * Formula: Expected Cash – Expenses – Loader Charges
 * @param {Object} collection - CashCollection document
 * @returns {Number} Cash in hand amount
 */
export const calculateCashInHand = (collection) => {
  const expectedCash = calculateExpectedCash(collection);
  const expenses = collection.totalExpenses || 0;
  const loaderCharges = collection.loaderCharges || 0;
  
  return expectedCash - expenses - loaderCharges;
};

/**
 * Calculate Credit Outstanding for a party
 * Formula: Total Credit Given – Total Payment Received
 * @param {Object} creditManagement - CreditManagement document
 * @returns {Number} Outstanding credit amount
 */
export const calculateCreditOutstanding = (creditManagement) => {
  const totalCreditGiven = creditManagement.totalCreditGiven || 0;
  const totalPaymentReceived = creditManagement.totalPaymentReceived || 0;
  
  return totalCreditGiven - totalPaymentReceived;
};

/**
 * Calculate Section Totals (for bifurcation)
 * @param {Object} collection - CashCollection document with section data
 * @param {String} section - Section name ('picklist', 'manualProducts', 'counterSales')
 * @returns {Object} Section totals
 */
export const calculateSectionTotals = (collection, section) => {
  const sectionData = collection[`${section}Collection`] || {};
  
  return {
    totalCash: sectionData.totalCash || 0,
    totalCheque: sectionData.totalCheque || 0,
    totalCredit: sectionData.totalCredit || 0,
    totalSale: (sectionData.totalCash || 0) + (sectionData.totalCheque || 0) + (sectionData.totalCredit || 0)
  };
};

/**
 * Calculate Section Allocations (sum of allocated amounts)
 * @param {Array} cashAllocations - Cash allocations array
 * @param {Array} chequeAllocations - Cheque allocations array
 * @param {Array} creditAllocations - Credit allocations array
 * @param {String} section - Section filter ('Picklist', 'Manual', 'Counter')
 * @returns {Object} Section allocation totals
 */
export const calculateSectionAllocations = (cashAllocations = [], chequeAllocations = [], creditAllocations = [], section) => {
  const filterSection = (allocations) => 
    allocations.filter(a => a.billReference?.type === section);
  
  const cashTotal = filterSection(cashAllocations)
    .reduce((sum, a) => sum + (a.amount || 0), 0);
  
  const chequeTotal = filterSection(chequeAllocations)
    .reduce((sum, a) => sum + (a.amount || 0), 0);
  
  const creditTotal = filterSection(creditAllocations)
    .reduce((sum, a) => sum + (a.amount || 0), 0);
  
  return {
    cashAllocated: cashTotal,
    chequeAllocated: chequeTotal,
    creditAllocated: creditTotal,
    totalAllocated: cashTotal + chequeTotal + creditTotal
  };
};

/**
 * Calculate Section Remaining (what's left to allocate)
 * @param {Object} sectionTotals - Result from calculateSectionTotals
 * @param {Object} sectionAllocations - Result from calculateSectionAllocations
 * @returns {Object} Section remaining amounts
 */
export const calculateSectionRemaining = (sectionTotals, sectionAllocations) => {
  return {
    cashRemaining: (sectionTotals.totalCash || 0) - (sectionAllocations.cashAllocated || 0),
    chequeRemaining: (sectionTotals.totalCheque || 0) - (sectionAllocations.chequeAllocated || 0),
    creditRemaining: (sectionTotals.totalCredit || 0) - (sectionAllocations.creditAllocated || 0),
    totalRemaining: (sectionTotals.totalSale || 0) - (sectionAllocations.totalAllocated || 0)
  };
};

/**
 * Validate if bifurcation is complete
 * All section remaining amounts should be zero or negative (fully allocated)
 * @param {Object} collection - CashCollection document
 * @param {Array} cashAllocations - Cash allocations array
 * @param {Array} chequeAllocations - Cheque allocations array
 * @param {Array} creditAllocations - Credit allocations array
 * @returns {Object} Validation result with details
 */
export const validateBifurcationComplete = (collection, cashAllocations, chequeAllocations, creditAllocations) => {
  const sections = ['Picklist', 'Manual', 'Counter'];
  const sectionMapping = {
    'Picklist': 'picklist',
    'Manual': 'manualProducts',
    'Counter': 'counterSales'
  };
  
  const incomplete = [];
  
  for (const section of sections) {
    const sectionKey = sectionMapping[section];
    const totals = calculateSectionTotals(collection, sectionKey);
    const allocations = calculateSectionAllocations(cashAllocations, chequeAllocations, creditAllocations, section);
    const remaining = calculateSectionRemaining(totals, allocations);
    
    if (remaining.totalRemaining > 0.01) { // Allow 1 paisa tolerance for rounding
      incomplete.push({
        section,
        remaining: remaining.totalRemaining,
        details: remaining
      });
    }
  }
  
  return {
    isComplete: incomplete.length === 0,
    incompleteSections: incomplete
  };
};

/**
 * Calculate RGB Account (what should be accounted for)
 * Formula: RGB Return + Today Empty + Short Empty
 * @param {Object} collection - CashCollection document
 * @returns {Number} RGB account total
 */
export const calculateRGBAccount = (collection) => {
  const rgbReturn = collection.rgbReturn || 0;
  const todayEmpty = collection.todayEmpty || 0;
  const shortEmpty = collection.shortEmpty || 0;
  
  return rgbReturn + todayEmpty + shortEmpty;
};

export default {
  calculateExpectedCash,
  calculateCashDifference,
  calculateNetSale,
  calculateRGBDifference,
  calculatePendingCash,
  calculatePendingCheques,
  calculatePendingCredits,
  calculatePendingBounces,
  calculateOverallPending,
  calculateCashInHand,
  calculateCreditOutstanding,
  calculateSectionTotals,
  calculateSectionAllocations,
  calculateSectionRemaining,
  validateBifurcationComplete,
  calculateRGBAccount
};

/**
 * Settlement Grand Totals Validation Hook
 * 
 * Ensures that whenever a CashCollection is saved, it has valid grandTotals
 * This prevents the ₹0 display issue from happening again
 * 
 * Add this code to the pre-save hook in CashCollection model OR call after save
 */

export const ensureGrandTotalsCalculated = async (collection) => {
  // If collection is already fully segregated, don't recalculate
  if (collection.segregationStatus === 'Fully Segregated') {
    return collection;
  }

  // Check if grandTotals is missing or has zero values
  const hasValidGrandTotals = 
    collection.grandTotals?.totalCashCollected ||
    collection.grandTotals?.totalChequeCollected ||
    collection.grandTotals?.totalCreditGiven;

  if (hasValidGrandTotals) {
    return collection; // Already has valid values
  }

  console.log('⚠️ [VALIDATION] Recalculating missing grandTotals for collection:', collection._id);

  // Extract values from V2 structures
  const picklistCash = collection.picklistCollection?.cashCollection?.totalCash || 0;
  const picklistCheque = collection.picklistCollection?.chequeCollection?.totalChequeReceived || 
                        collection.picklistCollection?.chequeAmount || 0;
  const picklistCredit = collection.picklistCollection?.creditCollection?.totalCreditGiven || 
                        collection.picklistCollection?.creditAmount || 0;

  const counterCash = collection.counterSalesCollection?.totalCashCollected || 0;
  const counterCheque = collection.counterSalesCollection?.totalChequeCollected || 0;
  const counterCredit = collection.counterSalesCollection?.totalCreditGiven || 0;

  const creditReceivedCash = collection.commonCollection?.creditReceivedCash || 
                            collection.creditReceivedCash || 0;
  const creditReceivedCheque = collection.commonCollection?.creditReceivedCheque || 
                              collection.creditReceivedCheque || 0;
  const bounceReceivedCash = collection.commonCollection?.bounceReceivedCash || 
                            collection.bounceReceivedCash || 0;
  const bounceReceivedCheque = collection.commonCollection?.bounceReceivedCheque || 
                              collection.bounceReceivedCheque || 0;

  // Calculate totals
  const totalCashCollected = picklistCash + counterCash;
  const totalChequeCollected = picklistCheque + counterCheque;
  const totalCreditGiven = picklistCredit + counterCredit;
  const totalCreditReceived = creditReceivedCash + creditReceivedCheque;
  const totalBounceReceived = bounceReceivedCash + bounceReceivedCheque;
  const totalCollected = totalCashCollected + totalChequeCollected + 
                        totalCreditReceived + totalBounceReceived;

  // Update grandTotals
  collection.grandTotals = {
    totalCashCollected,
    totalChequeCollected,
    totalCreditGiven,
    totalCreditReceived,
    totalBounceReceived,
    totalCollected,
    expectedCollection: collection.expectedCollection || 0,
    diffAmount: collection.diffAmount || 0
  };

  // Also update root-level fields for backward compatibility
  collection.totalCashCollected = totalCashCollected || collection.totalCashCollected;
  collection.totalCash = totalCashCollected || collection.totalCash;
  collection.totalChequeReceived = totalChequeCollected || collection.totalChequeReceived;
  collection.totalCreditGiven = totalCreditGiven || collection.totalCreditGiven;

  console.log('✅ [VALIDATION] Recalculated grandTotals:', {
    totalCash: totalCashCollected,
    totalCheque: totalChequeCollected,
    totalCredit: totalCreditGiven,
    totalCollected
  });

  return collection;
};

// Usage in model pre-save hook:
/*
cashCollectionSchema.pre('save', async function(next) {
  try {
    // Ensure grandTotals are calculated before saving
    await ensureGrandTotalsCalculated(this);
    next();
  } catch (err) {
    next(err);
  }
});
*/

// Or call in service after collection creation:
/*
const collection = new CashCollection({...});
await ensureGrandTotalsCalculated(collection);
await collection.save();
*/

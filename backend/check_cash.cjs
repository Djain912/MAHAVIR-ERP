const mongoose = require('mongoose');
require('dotenv').config();

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  const CashCollection = mongoose.connection.collection('cashcollections');
  
  const start = new Date('2026-03-01T00:00:00.000Z');
  const end = new Date('2026-03-01T23:59:59.999Z');
  
  const collections = await CashCollection.find({
    collectionDate: { $gte: start, $lte: end },
    isCancelled: { $ne: true }
  }).toArray();
  
  console.log('Total collections:', collections.length);
  
  let totalExpenses = 0;
  let totalPicklistCash = 0;
  let totalCreditReceivedCash = 0;
  let totalPicklistDenomSum = 0;
  let totalCreditDenomSum = 0;
  let totalCreditCoins = 0;
  let totalRootCoins = 0;
  
  for (const c of collections) {
    const expense = c.commonCollection?.totalExpenseAmount || c.commonCollection?.dailyExpenseAmount || c.dailyExpenseAmount || 0;
    const picklistCash = c.picklistCollection?.cashCollection?.totalCash || 0;
    const creditCash = c.commonCollection?.creditReceivedCash || c.creditReceivedCash || 0;
    const rootCoins = c.coins || 0;
    
    // Sum denominations from picklist
    let picklistDenomSum = 0;
    const plDenoms = c.picklistCollection?.cashCollection?.denominations || [];
    for (const d of plDenoms) {
      picklistDenomSum += Number(d.noteValue || 0) * Number(d.noteCount || 0);
    }
    
    // Sum denominations from credit received (combined)
    let creditDenomSum = 0;
    const crDenoms = c.commonCollection?.combinedCashDenominations || [];
    for (const d of crDenoms) {
      creditDenomSum += Number(d.noteValue || 0) * Number(d.noteCount || 0);
    }
    const creditCoins = c.commonCollection?.combinedCashCoins || 0;
    
    totalExpenses += expense;
    totalPicklistCash += picklistCash;
    totalCreditReceivedCash += creditCash;
    totalPicklistDenomSum += picklistDenomSum;
    totalCreditDenomSum += creditDenomSum;
    totalCreditCoins += creditCoins;
    totalRootCoins += rootCoins;
    
    // Check for mismatches
    const picklistMismatch = picklistCash !== picklistDenomSum;
    const creditMismatch = creditCash !== (creditDenomSum + creditCoins);
    
    if (picklistMismatch || creditMismatch || expense > 0) {
      console.log(JSON.stringify({
        driverId: String(c.driverId).slice(-6),
        expense,
        picklistCash,
        picklistDenomSum,
        picklistMismatch,
        creditReceivedCash: creditCash,
        creditDenomSum,
        creditCoins,
        creditTotal: creditDenomSum + creditCoins,
        creditMismatch,
        rootCoins,
        totalCashCollected: c.totalCashCollected,
        expenseNotes: c.expenseNotes || c.commonCollection?.expenseNotes || ''
      }));
    }
  }
  
  console.log('\n=== SUMMARY ===');
  console.log('Total expenses across all drivers:', totalExpenses);
  console.log('Total picklist cash (amounts):', totalPicklistCash);
  console.log('Total picklist denom sums:', totalPicklistDenomSum);
  console.log('Picklist diff (cash - denoms):', totalPicklistCash - totalPicklistDenomSum);
  console.log('Total credit received cash:', totalCreditReceivedCash);
  console.log('Total credit denom+coins:', totalCreditDenomSum + totalCreditCoins);
  console.log('Credit diff:', totalCreditReceivedCash - (totalCreditDenomSum + totalCreditCoins));
  console.log('Total root coins:', totalRootCoins);
  console.log('Grand total (picklist+credit amounts):', totalPicklistCash + totalCreditReceivedCash); 
  console.log('Grand total (denoms+coins):', totalPicklistDenomSum + totalCreditDenomSum + totalCreditCoins);
  
  // Also check the Expense collection
  const Expense = mongoose.connection.collection('expenses');
  const expenses = await Expense.find({
    date: { $gte: start, $lte: end }
  }).toArray();
  console.log('\n=== EXPENSE RECORDS ===');
  console.log('Expense records for date:', expenses.length);
  let expTotal = 0;
  for (const e of expenses) {
    console.log(JSON.stringify({ amount: e.amount, category: e.category, denominations: e.denominations, description: e.description }));
    expTotal += e.amount || 0;
  }
  console.log('Total expense records amount:', expTotal);
  
  await mongoose.disconnect();
}
check().catch(e => { console.error(e); process.exit(1); });

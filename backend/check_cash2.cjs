const mongoose = require('mongoose');
require('dotenv').config();

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  const CashCollection = mongoose.connection.collection('cashcollections');
  
  // Match the getCashAllocations query: segregationStatus = 'Fully Segregated', no startDate, endDate = March 2
  const endDate = new Date('2026-03-02T23:59:59.999Z');
  
  const collections = await CashCollection.find({
    segregationStatus: 'Fully Segregated',
    collectionDate: { $lte: endDate }
  }).sort({ collectionDate: -1 }).toArray();
  
  console.log('Total Fully Segregated collections up to Mar 2:', collections.length);
  
  // Group by date
  const byDate = {};
  for (const c of collections) {
    const dateKey = c.collectionDate.toISOString().slice(0, 10);
    if (!byDate[dateKey]) byDate[dateKey] = [];
    byDate[dateKey].push(c);
  }
  
  for (const [date, cols] of Object.entries(byDate)) {
    console.log(`\nDate: ${date} — ${cols.length} collections`);
    let dateTotalCash = 0;
    let dateTotalExpense = 0;
    
    for (const c of cols) {
      const driverName = c.driverName || 'Unknown';
      const picklistCash = c.picklistCollection?.cashCollection?.totalCash || 0;
      const creditReceivedCash = c.commonCollection?.creditReceivedCash || c.creditReceivedCash || 0;
      const expense = c.commonCollection?.totalExpenseAmount || c.commonCollection?.dailyExpenseAmount || c.dailyExpenseAmount || 0;
      const bounceCash = c.commonCollection?.bounceReceivedCash || c.bounceReceivedCash || 0;
      
      // Count counter sales cash
      let counterCash = 0;
      if (c.counterSalesCollection?.orders) {
        for (const order of c.counterSalesCollection.orders) {
          counterCash += order.cashCollection?.totalCash || 0;
        }
      }
      
      const manualCash = c.manualProductsCollection?.cashCollection?.totalCash || 0;
      
      const totalDriverCash = picklistCash + creditReceivedCash + bounceCash + counterCash + manualCash;
      dateTotalCash += totalDriverCash;
      dateTotalExpense += expense;
      
      console.log(`  Driver ${String(c.driverId).slice(-4)}: PL=${picklistCash}, CR=${creditReceivedCash}, CS=${counterCash}, Bounce=${bounceCash}, Manual=${manualCash} → Total=${totalDriverCash}, Expense=${expense}`);
    }
    console.log(`  DATE TOTAL CASH: ${dateTotalCash}, EXPENSES: ${dateTotalExpense}, NET: ${dateTotalCash - dateTotalExpense}`);
  }
  
  // Also check: what does the Expense collection have for these dates?
  const Expense = mongoose.connection.collection('expenses');
  const expensesByDate = await Expense.find({
    date: { $lte: endDate }
  }).sort({ date: -1 }).toArray();
  
  const expByDate = {};
  for (const e of expensesByDate) {
    const dateKey = e.date.toISOString().slice(0, 10);
    if (!expByDate[dateKey]) expByDate[dateKey] = { total: 0, count: 0, withDenoms: 0 };
    expByDate[dateKey].total += e.amount || 0;
    expByDate[dateKey].count++;
    // Check if denominations have any non-zero values
    const d = e.denominations || {};
    const hasDenoms = Object.values(d).some(v => v > 0);
    if (hasDenoms) expByDate[dateKey].withDenoms++;
  }
  
  console.log('\n=== EXPENSE RECORDS BY DATE ===');
  for (const [date, info] of Object.entries(expByDate).sort()) {
    console.log(`  ${date}: ${info.count} records, total=${info.total}, withDenominations=${info.withDenoms}`);
  }
  
  // Check availableDenominations endpoint logic
  console.log('\n=== DENOMINATION ALLOCATION CHECK ===');
  // The /expenses/available-denominations endpoint checks if expenses have denomination breakdowns
  // If all expenses have zero denominations, the expense deduction won't show in Cash Collections page
  const march1Expenses = await Expense.find({
    date: { $gte: new Date('2026-03-01T00:00:00.000Z'), $lte: new Date('2026-03-01T23:59:59.999Z') }
  }).toArray();
  
  let totalExpWithDenoms = 0;
  let totalExpWithoutDenoms = 0;
  for (const e of march1Expenses) {
    const d = e.denominations || {};
    const total = Object.values(d).reduce((s, v) => s + (Number(v) || 0), 0);
    if (total > 0) {
      totalExpWithDenoms += e.amount;
      console.log(`  WITH denoms: ${e.category} ₹${e.amount} → ${JSON.stringify(d)}`);
    } else {
      totalExpWithoutDenoms += e.amount;
    }
  }
  console.log(`Expenses WITH denomination breakdown: ₹${totalExpWithDenoms}`);
  console.log(`Expenses WITHOUT denomination breakdown: ₹${totalExpWithoutDenoms}`);
  console.log(`Total: ₹${totalExpWithDenoms + totalExpWithoutDenoms}`);
  
  await mongoose.disconnect();
}
check().catch(e => { console.error(e); process.exit(1); });

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

// Simulate what getDriverWiseRGBStats will return with the new filter
await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const CashCollection = db.collection('cashcollections');

// WITHOUT filter (old behavior)
const allDocs = await CashCollection.find({}).toArray();
console.log('=== WITHOUT segregation filter (OLD): ===');
console.log('Collections:', allDocs.length);
let oldTotalCash = 0, oldTotalCounter = 0, oldDrivers = new Set();
for (const d of allDocs) {
  const driverId = d.driverId?.toString();
  if (driverId) oldDrivers.add(driverId);
  oldTotalCash += (d.grandTotals?.totalCashCollected || d.totalCashCollected || 0);
  oldTotalCounter += (d.counterSalesCollection?.totalExpected || 0);
}
console.log('Drivers:', oldDrivers.size);
console.log('Total Cash:', oldTotalCash);
console.log('Total Counter Sale:', oldTotalCounter);

// WITH filter (new behavior)
const settledDocs = await CashCollection.find({ segregationStatus: 'Fully Segregated' }).toArray();
console.log('\n=== WITH segregation filter (NEW): ===');
console.log('Collections:', settledDocs.length);
let newTotalCash = 0, newTotalCounter = 0, newDrivers = new Set();
for (const d of settledDocs) {
  const driverId = d.driverId?.toString();
  if (driverId) newDrivers.add(driverId);
  newTotalCash += (d.grandTotals?.totalCashCollected || d.totalCashCollected || 0);
  newTotalCounter += (d.counterSalesCollection?.totalExpected || 0);
}
console.log('Drivers:', newDrivers.size);
console.log('Total Cash:', newTotalCash);
console.log('Total Counter Sale:', newTotalCounter);

console.log('\n=== DIFFERENCE (what should disappear): ===');
console.log('Collections removed:', allDocs.length - settledDocs.length);
console.log('Cash difference:', oldTotalCash - newTotalCash);
console.log('Counter Sale difference:', oldTotalCounter - newTotalCounter);

// Also test: does the page show with default dates (user had mm/dd/yyyy = no dates)?
// When no dates, the function gets startDate=undefined, endDate=undefined
// So query = { segregationStatus: 'Fully Segregated' } only
const noDateQuery = { segregationStatus: 'Fully Segregated' };
const noDateResult = await CashCollection.countDocuments(noDateQuery);
console.log('\nWith NO date filter + segregation filter:', noDateResult, 'collections');

await mongoose.disconnect();

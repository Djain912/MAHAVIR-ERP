import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const CashCollection = db.collection('cashcollections');
const RGBTracking = db.collection('rgbtrackings');

// Today's date range
const today = new Date();
today.setHours(0, 0, 0, 0);
const todayEnd = new Date();
todayEnd.setHours(23, 59, 59, 999);

console.log('=== SIMULATING getDriverWiseRGBStats ===');
console.log('Date range:', today.toISOString(), '->', todayEnd.toISOString());

// Query WITH segregation filter (what the new code should do)
const filteredQuery = {
  collectionDate: { $gte: today, $lte: todayEnd },
  segregationStatus: 'Fully Segregated'
};
const filteredCount = await CashCollection.countDocuments(filteredQuery);
console.log('\nWith segregationStatus filter:', filteredCount, 'collections');

// Query WITHOUT segregation filter (old code)
const unfilteredQuery = {
  collectionDate: { $gte: today, $lte: todayEnd }
};
const unfilteredCount = await CashCollection.countDocuments(unfilteredQuery);
console.log('Without segregationStatus filter:', unfilteredCount, 'collections');

// Show ALL collections for today with their status
const todayDocs = await CashCollection.find(
  { collectionDate: { $gte: today, $lte: todayEnd } },
  { projection: { driverName: 1, collectionDate: 1, segregationStatus: 1, 'rgbCalculation.dayWiseShortMore': 1, emptyBottlesReceived: 1, loadNumber: 1 } }
).toArray();

console.log('\n=== ALL collections for today ===');
todayDocs.forEach(d => {
  console.log(`  ${d.driverName} | load: ${d.loadNumber} | status: ${d.segregationStatus} | hasRgb: ${!!d.rgbCalculation} | bottles: ${d.emptyBottlesReceived}`);
});

// Also check: what if no date filter? (page might load without dates)
const noDateFiltered = await CashCollection.countDocuments({ segregationStatus: 'Fully Segregated' });
const noDateAll = await CashCollection.countDocuments({});
console.log('\n=== Without date filter ===');
console.log('All collections:', noDateAll);
console.log('Fully Segregated:', noDateFiltered);

// Show ALL collections grouped by segregation and rgbCalculation
const allDocs = await CashCollection.find(
  {},
  { projection: { driverName: 1, collectionDate: 1, segregationStatus: 1, 'rgbCalculation.dayWiseShortMore': 1, 'rgbCalculation.sellQty': 1, emptyBottlesReceived: 1, loadNumber: 1 } }
).sort({ collectionDate: -1 }).toArray();

console.log('\n=== ALL COLLECTIONS ===');
allDocs.forEach(d => {
  const date = d.collectionDate ? new Date(d.collectionDate).toLocaleDateString() : 'no-date';
  console.log(`  ${date} | ${d.driverName || 'unknown'} | load: ${d.loadNumber || 'N/A'} | status: ${d.segregationStatus || 'none'} | rgb: ${d.rgbCalculation ? `sell=${d.rgbCalculation.sellQty} short=${d.rgbCalculation.dayWiseShortMore}` : 'NONE'} | bottles: ${d.emptyBottlesReceived || 0}`);
});

// Check RGBTracking entries
const trackingDocs = await RGBTracking.find({}).sort({ date: -1 }).toArray();
console.log('\n=== ALL RGBTracking entries ===');
trackingDocs.forEach(t => {
  const date = t.date ? new Date(t.date).toLocaleDateString() : 'no-date';
  console.log(`  ${date} | ${t.driverName || 'unknown'} | sell: ${t.rgbTotalSellQty} | bottles: ${t.emptyBottlesReceived} | short: ${t.dayWiseShortMore} | cumul: ${t.cumulativeShortMore}`);
});

await mongoose.disconnect();

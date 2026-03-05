import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const CashCollection = db.collection('cashcollections');

// Get the 4 unsettled collections and see what data they have
const unsettled = await CashCollection.find(
  { segregationStatus: { $ne: 'Fully Segregated' } },
  { projection: { 
    driverName: 1, segregationStatus: 1, 
    emptyBottlesReceived: 1,
    totalCashCollected: 1, totalChequeReceived: 1, totalCreditGiven: 1,
    totalBillCancelAmount: 1,
    'grandTotals': 1,
    'picklistCollection.expectedAmount': 1,
    'picklistCollection.cashCollection.totalCash': 1,
    'counterSalesCollection.totalExpected': 1,
    'driverLoadId': 1,
    'driverId': 1,
    collectionDate: 1,
    rgbCalculation: 1
  }}
).toArray();

console.log('=== 4 UNSETTLED COLLECTIONS - WHAT THEY CONTRIBUTE ===');
unsettled.forEach(d => {
  console.log(`\nDriver: ${d.driverName || 'unknown'} | Status: ${d.segregationStatus}`);
  console.log(`  rgbCalculation: ${d.rgbCalculation ? 'EXISTS' : 'NONE'}`);
  console.log(`  emptyBottlesReceived: ${d.emptyBottlesReceived || 0}`);
  console.log(`  totalCashCollected: ${d.totalCashCollected || 0}`);
  console.log(`  totalChequeReceived: ${d.totalChequeReceived || 0}`);
  console.log(`  totalCreditGiven: ${d.totalCreditGiven || 0}`);
  console.log(`  totalBillCancelAmount: ${d.totalBillCancelAmount || 0}`);
  console.log(`  grandTotals:`, JSON.stringify(d.grandTotals || 'none'));
  console.log(`  picklistExpected: ${d.picklistCollection?.expectedAmount || 0}`);
  console.log(`  picklistCash: ${d.picklistCollection?.cashCollection?.totalCash || 0}`);
  console.log(`  counterSaleExpected: ${d.counterSalesCollection?.totalExpected || 0}`);
  console.log(`  driverLoadId: ${d.driverLoadId || 'none'}`);
  console.log(`  driverId: ${d.driverId || 'none'}`);
});

// Check: are the driverIds of unsettled collections SAME as settled ones?
const settledDriverIds = await CashCollection.distinct('driverId', { segregationStatus: 'Fully Segregated' });
const unsettledDriverIds = await CashCollection.distinct('driverId', { segregationStatus: { $ne: 'Fully Segregated' } });

console.log('\n=== DRIVER OVERLAP ===');
console.log('Settled driver IDs:', settledDriverIds.map(id => id.toString()));
console.log('Unsettled driver IDs:', unsettledDriverIds.map(id => id.toString()));

const overlap = unsettledDriverIds.filter(uid => settledDriverIds.some(sid => sid.toString() === uid.toString()));
const uniqueUnsettled = unsettledDriverIds.filter(uid => !settledDriverIds.some(sid => sid.toString() === uid.toString()));
console.log('Overlapping (driver has both):', overlap.length);
console.log('Unique to unsettled (drivers that would DISAPPEAR from page):', uniqueUnsettled.map(id => id.toString()));

await mongoose.disconnect();

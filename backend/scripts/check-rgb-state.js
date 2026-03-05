import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const CashCollection = mongoose.connection.db.collection('cashcollections');
const RGBTracking = mongoose.connection.db.collection('rgbtrackings');

// Count all collections
const total = await CashCollection.countDocuments({});
const settled = await CashCollection.countDocuments({ segregationStatus: 'Fully Segregated' });
const unsettled = total - settled;
const unsettledWithRgb = await CashCollection.countDocuments({ 
  segregationStatus: { $ne: 'Fully Segregated' },
  rgbCalculation: { $exists: true }
});
const settledWithRgb = await CashCollection.countDocuments({
  segregationStatus: 'Fully Segregated',
  rgbCalculation: { $exists: true }
});

// Check RGBTracking entries
const totalTracking = await RGBTracking.countDocuments({});

// Get unsettled collections with rgbCalculation
const unsettledDocs = await CashCollection.find(
  { segregationStatus: { $ne: 'Fully Segregated' }, rgbCalculation: { $exists: true } },
  { projection: { driverName: 1, collectionDate: 1, segregationStatus: 1, 'rgbCalculation.dayWiseShortMore': 1, emptyBottlesReceived: 1 } }
).toArray();

// Get ALL segregation status breakdown
const statuses = await CashCollection.aggregate([
  { $group: { _id: '$segregationStatus', count: { $sum: 1 } } }
]).toArray();

// Get RGBTracking entries that reference unsettled collections
const unsettledIds = (await CashCollection.find(
  { segregationStatus: { $ne: 'Fully Segregated' } },
  { projection: { _id: 1 } }
).toArray()).map(d => d._id);

const orphanTrackings = await RGBTracking.countDocuments({
  cashCollectionId: { $in: unsettledIds }
});

console.log('=== DATABASE STATE ===');
console.log('Total collections:', total);
console.log('Settled (Fully Segregated):', settled);
console.log('Unsettled:', unsettled);
console.log('Settled WITH rgbCalculation:', settledWithRgb);
console.log('Unsettled WITH rgbCalculation:', unsettledWithRgb);
console.log('Total RGBTracking entries:', totalTracking);
console.log('RGBTracking entries for unsettled collections:', orphanTrackings);
console.log('\nSegregation status breakdown:');
statuses.forEach(s => console.log(`  ${s._id || '(null)'}: ${s.count}`));

if (unsettledDocs.length > 0) {
  console.log('\n⚠️ Unsettled docs STILL have rgbCalculation:');
  unsettledDocs.forEach(d => console.log(`  - ${d.driverName} | ${d.collectionDate} | status: ${d.segregationStatus} | short: ${d.rgbCalculation?.dayWiseShortMore} | bottles: ${d.emptyBottlesReceived}`));
} else {
  console.log('\n✅ No unsettled docs have rgbCalculation (cleanup was successful)');
}

if (orphanTrackings > 0) {
  console.log(`\n⚠️ ${orphanTrackings} RGBTracking entries still point to unsettled collections!`);
} else {
  console.log('\n✅ No orphan RGBTracking entries');
}

await mongoose.disconnect();

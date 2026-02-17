import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import CashCollection from './src/models/CashCollection.js';

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to DB');

  // Find recent collections
  const cols = await CashCollection.find({}).sort({ collectionDate: -1 }).limit(20).lean();

  console.log('\n=== Checking bill cancel items locations ===');
  for (const c of cols) {
    const topLevel = c.billCancelItems?.length || 0;
    const plBC = c.picklistCollection?.billCancelItems?.length || 0;
    const csBC = c.counterSalesCollection?.billCancelItems?.length || 0;
    const combBC = c.combinedCollection?.billCancelItems?.length || 0;

    // Also check per-order CS bill cancel
    let csOrderBC = 0;
    if (c.counterSalesCollection?.orders) {
      for (const o of c.counterSalesCollection.orders) {
        csOrderBC += (o.billCancelItems?.length || 0);
      }
    }

    if (topLevel > 0 || plBC > 0 || csBC > 0 || combBC > 0 || csOrderBC > 0) {
      console.log('\n--- Collection', c._id, 'date:', c.collectionDate, '---');
      if (topLevel > 0) {
        console.log('  Top-level billCancelItems:', topLevel);
        c.billCancelItems.forEach(i => console.log('    ', i.productName, 'qty:', i.quantity));
      }
      if (plBC > 0) {
        console.log('  picklistCollection.billCancelItems:', plBC);
        c.picklistCollection.billCancelItems.forEach(i => console.log('    ', i.productName, 'qty:', i.quantity));
      }
      if (csBC > 0) {
        console.log('  counterSalesCollection.billCancelItems:', csBC);
        c.counterSalesCollection.billCancelItems.forEach(i => console.log('    ', i.productName, 'qty:', i.quantity));
      }
      if (csOrderBC > 0) {
        console.log('  counterSalesCollection.orders[].billCancelItems:', csOrderBC);
      }
      if (combBC > 0) {
        console.log('  combinedCollection.billCancelItems:', combBC);
        c.combinedCollection.billCancelItems.forEach(i => console.log('    ', i.productName, 'qty:', i.quantity));
      }
    }
  }

  // Check variance data
  console.log('\n=== Collections with picklistCalculation ===');
  const varCols = await CashCollection.find({ 'picklistCalculation': { $exists: true } }).sort({ collectionDate: -1 }).limit(5).lean();
  for (const c of varCols) {
    console.log('\n--- Collection', c._id, 'date:', c.collectionDate, '---');
    console.log('  picklistCalculation:', JSON.stringify(c.picklistCalculation));
    console.log('  picklistCollection.variance:', c.picklistCollection?.variance);
    console.log('  counterCalculation:', JSON.stringify(c.counterCalculation));
  }

  // Check picklistCollection.variance
  console.log('\n=== Collections with picklistCollection.variance ===');
  const plVarCols = await CashCollection.find({ 'picklistCollection.variance': { $exists: true, $ne: 0 } }).sort({ collectionDate: -1 }).limit(5).lean();
  for (const c of plVarCols) {
    console.log('  ID:', c._id, 'date:', c.collectionDate, 'plCollection.variance:', c.picklistCollection?.variance);
  }

  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });

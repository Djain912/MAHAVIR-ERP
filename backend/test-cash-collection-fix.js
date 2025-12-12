/**
 * Test Script: Verify Cash Collection Display Fix
 * 
 * This script tests that:
 * 1. Cash is properly calculated from the nested cashCollection structure
 * 2. Counter sales cash is read from either totalCashCollected or cashCollection.totalCash
 * 3. The legacy totalCashCollected field is properly set
 * 4. Dashboard will see the correct cash amount
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// Import models
import CashCollection from './src/models/CashCollection.js';
import Driver from './src/models/Driver.js';

async function testCashCollectionFix() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get the last cash collection
    const lastCollection = await CashCollection.findOne()
      .sort({ createdAt: -1 })
      .populate('driverId', 'name phone');

    if (!lastCollection) {
      console.log('❌ No cash collections found in database');
      process.exit(1);
    }

    console.log('📊 CASH COLLECTION TEST REPORT');
    console.log('================================\n');

    console.log(`Driver: ${lastCollection.driverName || lastCollection.driverId?.name || 'Unknown'}`);
    console.log(`Collection Date: ${new Date(lastCollection.collectionDate).toLocaleDateString()}`);
    console.log(`Load: ${lastCollection.loadNumber || lastCollection.driverLoadId}`);
    console.log('\n');

    // Test 1: Check Picklist Cash
    console.log('Test 1: Picklist Collection Cash');
    console.log('--------------------------------');
    const picklistCash = lastCollection.picklistCollection?.cashCollection?.totalCash || 0;
    const picklistDenoms = lastCollection.picklistCollection?.cashCollection?.denominations || [];
    console.log(`  Cash Collected: ₹${picklistCash.toLocaleString()}`);
    console.log(`  Denominations Count: ${picklistDenoms.length}`);
    if (picklistDenoms.length > 0) {
      picklistDenoms.forEach(d => {
        console.log(`    - ₹${d.noteValue}: ${d.noteCount} notes = ₹${d.totalValue}`);
      });
    }
    console.log(`  ✅ Status: ${picklistCash > 0 ? 'CASH RECEIVED' : '❌ NO CASH'}\n`);

    // Test 2: Check Manual Products Cash
    console.log('Test 2: Manual Products Collection Cash');
    console.log('--------------------------------------');
    const manualCash = lastCollection.manualProductsCollection?.cashCollection?.totalCash || 0;
    const manualDenoms = lastCollection.manualProductsCollection?.cashCollection?.denominations || [];
    console.log(`  Cash Collected: ₹${manualCash.toLocaleString()}`);
    console.log(`  Denominations Count: ${manualDenoms.length}`);
    if (manualDenoms.length > 0) {
      manualDenoms.forEach(d => {
        console.log(`    - ₹${d.noteValue}: ${d.noteCount} notes = ₹${d.totalValue}`);
      });
    }
    console.log(`  ✅ Status: ${manualCash > 0 ? 'CASH RECEIVED' : '❌ NO CASH'}\n`);

    // Test 3: Check Counter Sales Cash
    console.log('Test 3: Counter Sales Collection Cash');
    console.log('------------------------------------');
    const counterTotalCash = lastCollection.counterSalesCollection?.totalCashCollected || 0;
    const counterCollectionCash = lastCollection.counterSalesCollection?.cashCollection?.totalCash || 0;
    const counterOrders = lastCollection.counterSalesCollection?.orders || [];
    
    let counterOrdersCash = 0;
    counterOrders.forEach((order, idx) => {
      const orderCash = order.cashCollection?.totalCash || 0;
      counterOrdersCash += orderCash;
      console.log(`  Order ${idx + 1}: ₹${orderCash.toLocaleString()}`);
    });

    const effectiveCounterCash = counterTotalCash || counterCollectionCash || counterOrdersCash;
    console.log(`  Total Cash (totalCashCollected): ₹${counterTotalCash.toLocaleString()}`);
    console.log(`  Total Cash (cashCollection): ₹${counterCollectionCash.toLocaleString()}`);
    console.log(`  Total Cash (from orders): ₹${counterOrdersCash.toLocaleString()}`);
    console.log(`  Effective Cash Used: ₹${effectiveCounterCash.toLocaleString()}`);
    console.log(`  ✅ Status: ${effectiveCounterCash > 0 ? 'CASH RECEIVED' : '❌ NO CASH'}\n`);

    // Test 4: Check Grand Totals (what the backend calculated)
    console.log('Test 4: Grand Totals (Backend Calculation)');
    console.log('----------------------------------------');
    const grandTotalCash = lastCollection.grandTotals?.totalCashCollected || 0;
    console.log(`  Grand Total Cash: ₹${grandTotalCash.toLocaleString()}`);
    console.log(`  Expected Breakdown:`);
    console.log(`    - Picklist: ₹${picklistCash.toLocaleString()}`);
    console.log(`    - Manual: ₹${manualCash.toLocaleString()}`);
    console.log(`    - Counter: ₹${effectiveCounterCash.toLocaleString()}`);
    const expectedGrandTotal = picklistCash + manualCash + effectiveCounterCash;
    console.log(`    - Total: ₹${expectedGrandTotal.toLocaleString()}`);
    console.log(`  ✅ Match: ${grandTotalCash === expectedGrandTotal ? 'YES ✅' : 'NO ❌'}\n`);

    // Test 5: Check Legacy Field (what dashboard reads)
    console.log('Test 5: Legacy Field (Dashboard Reading)');
    console.log('--------------------------------------');
    const legacyTotalCash = lastCollection.totalCashCollected || 0;
    console.log(`  Legacy totalCashCollected: ₹${legacyTotalCash.toLocaleString()}`);
    console.log(`  Matches grandTotals? ${legacyTotalCash === lastCollection.grandTotals?.totalCashCollected ? 'YES ✅' : 'NO ❌'}`);
    console.log(`  ✅ Dashboard will show: ${legacyTotalCash > 0 ? '✅ CASH' : '❌ ZERO'}\n`);

    // Test 6: Summary
    console.log('Test 6: FINAL SUMMARY');
    console.log('--------------------');
    console.log(`  Picklist Cash:   ₹${picklistCash.toLocaleString()} ${picklistCash > 0 ? '✅' : '❌'}`);
    console.log(`  Manual Cash:     ₹${manualCash.toLocaleString()} ${manualCash > 0 ? '✅' : '❌'}`);
    console.log(`  Counter Cash:    ₹${effectiveCounterCash.toLocaleString()} ${effectiveCounterCash > 0 ? '✅' : '❌'}`);
    console.log(`  Grand Total:     ₹${grandTotalCash.toLocaleString()} ${grandTotalCash > 0 ? '✅ WILL DISPLAY' : '❌ WILL SHOW ZERO'}`);
    console.log(`  Legacy Field:    ₹${legacyTotalCash.toLocaleString()} ${legacyTotalCash > 0 ? '✅ DASHBOARD OK' : '❌ ISSUE'}`);

    console.log('\n✅ TEST COMPLETE\n');

  } catch (error) {
    console.error('❌ Error during test:', error.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

testCashCollectionFix();

/**
 * Comprehensive Diagnostic: What Data is Driver App Actually Storing?
 * 
 * Check:
 * 1. What structure is being saved for each collection type
 * 2. Are denominations being stored?
 * 3. Are bills/cheques/credits being stored?
 * 4. What's in each section (picklist, manual, counter)?
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// Import all models to ensure they're registered
import CashCollection from './src/models/CashCollection.js';
import Driver from './src/models/Driver.js';
import DriverLoad from './src/models/DriverLoad.js';

async function diagnosticCheck() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get the MOST RECENT collection (likely your recent submission)
    const collection = await CashCollection.findOne()
      .sort({ createdAt: -1 })
      .populate('driverId', 'name phone')
      .populate('driverLoadId', 'loadNumber');

    if (!collection) {
      console.log('❌ No collections found');
      process.exit(1);
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log('📊 DRIVER APP DATA SUBMISSION DIAGNOSTIC');
    console.log('═══════════════════════════════════════════════════════════\n');

    console.log('📋 COLLECTION METADATA');
    console.log('─────────────────────────');
    console.log(`Driver: ${collection.driverName}`);
    console.log(`Load: ${collection.loadNumber}`);
    console.log(`Date: ${new Date(collection.collectionDate).toLocaleString()}`);
    console.log(`Collection ID: ${collection._id}\n`);

    // ========== PICKLIST COLLECTION ==========
    console.log('1️⃣  PICKLIST COLLECTION');
    console.log('──────────────────────────');
    if (collection.picklistCollection) {
      const pc = collection.picklistCollection;
      console.log(`  Expected Amount: ₹${pc.expectedAmount || 0}`);
      
      // Check cash collection
      if (pc.cashCollection) {
        console.log(`  💰 CASH COLLECTION:`);
        console.log(`     - Total Cash: ₹${pc.cashCollection.totalCash || 0}`);
        console.log(`     - Coins: ₹${pc.cashCollection.coins || 0}`);
        console.log(`     - Denominations Count: ${(pc.cashCollection.denominations || []).length}`);
        if (pc.cashCollection.denominations && pc.cashCollection.denominations.length > 0) {
          pc.cashCollection.denominations.forEach(d => {
            console.log(`       • ₹${d.noteValue}: ${d.noteCount} notes = ₹${d.totalValue}`);
          });
        } else {
          console.log(`       ❌ NO DENOMINATIONS`);
        }
      } else {
        console.log(`  ❌ NO CASH COLLECTION OBJECT`);
      }
      
      // Check cheque
      console.log(`  💳 CHEQUE: ₹${pc.chequeAmount || 0}`);
      
      // Check credit
      console.log(`  💸 CREDIT: ₹${pc.creditAmount || 0}`);
      
      // Check bill cancellations
      const billCancelCount = (pc.billCancelItems || []).length;
      console.log(`  ❌ BILL CANCELLED ITEMS: ${billCancelCount}`);
      if (billCancelCount > 0) {
        pc.billCancelItems.forEach((item, idx) => {
          console.log(`     ${idx + 1}. ${item.productName}: ${item.quantity} × ₹${item.price} = ₹${item.total}`);
        });
      }
      
      console.log(`  Total Collected: ₹${pc.totalCollected || 0}`);
    } else {
      console.log(`  ❌ NO PICKLIST COLLECTION DATA`);
    }
    console.log('');

    // ========== MANUAL PRODUCTS COLLECTION ==========
    console.log('2️⃣  MANUAL PRODUCTS COLLECTION');
    console.log('───────────────────────────────');
    if (collection.manualProductsCollection) {
      const mc = collection.manualProductsCollection;
      console.log(`  Expected Amount: ₹${mc.expectedAmount || 0}`);
      
      // Check cash collection
      if (mc.cashCollection) {
        console.log(`  💰 CASH COLLECTION:`);
        console.log(`     - Total Cash: ₹${mc.cashCollection.totalCash || 0}`);
        console.log(`     - Coins: ₹${mc.cashCollection.coins || 0}`);
        console.log(`     - Denominations Count: ${(mc.cashCollection.denominations || []).length}`);
        if (mc.cashCollection.denominations && mc.cashCollection.denominations.length > 0) {
          mc.cashCollection.denominations.forEach(d => {
            console.log(`       • ₹${d.noteValue}: ${d.noteCount} notes = ₹${d.totalValue}`);
          });
        } else {
          console.log(`       ❌ NO DENOMINATIONS`);
        }
      } else {
        console.log(`  ❌ NO CASH COLLECTION OBJECT`);
      }
      
      // Check cheque
      console.log(`  💳 CHEQUE: ₹${mc.chequeAmount || 0}`);
      
      // Check credit
      console.log(`  💸 CREDIT: ₹${mc.creditAmount || 0}`);
      
      // Check bill cancellations
      const billCancelCount = (mc.billCancelItems || []).length;
      console.log(`  ❌ BILL CANCELLED ITEMS: ${billCancelCount}`);
      if (billCancelCount > 0) {
        mc.billCancelItems.forEach((item, idx) => {
          console.log(`     ${idx + 1}. ${item.productName}: ${item.quantity} × ₹${item.price} = ₹${item.total}`);
        });
      }
      
      console.log(`  Total Collected: ₹${mc.totalCollected || 0}`);
    } else {
      console.log(`  ❌ NO MANUAL PRODUCTS COLLECTION DATA`);
    }
    console.log('');

    // ========== COUNTER SALES COLLECTION ==========
    console.log('3️⃣  COUNTER SALES COLLECTION');
    console.log('─────────────────────────────');
    if (collection.counterSalesCollection) {
      const csc = collection.counterSalesCollection;
      console.log(`  Total Expected: ₹${csc.totalExpected || 0}`);
      console.log(`  Total Cash Collected: ₹${csc.totalCashCollected || 0}`);
      console.log(`  Total Cheque Collected: ₹${csc.totalChequeCollected || 0}`);
      console.log(`  Total Credit Given: ₹${csc.totalCreditGiven || 0}`);
      
      // Check if it has cashCollection at aggregate level
      if (csc.cashCollection) {
        console.log(`  💰 CASH COLLECTION (Aggregate):`);
        console.log(`     - Total Cash: ₹${csc.cashCollection.totalCash || 0}`);
      }
      
      // Check orders
      const ordersCount = (csc.orders || []).length;
      console.log(`  📦 ORDERS COUNT: ${ordersCount}`);
      
      if (ordersCount > 0) {
        csc.orders.forEach((order, idx) => {
          console.log(`\n     Order ${idx + 1}: ${order.orderNumber || 'N/A'}`);
          console.log(`     - Customer: ${order.customerName || 'N/A'}`);
          console.log(`     - Expected: ₹${order.expectedAmount || 0}`);
          
          if (order.cashCollection) {
            console.log(`     - Cash: ₹${order.cashCollection.totalCash || 0}`);
            console.log(`       Denoms: ${(order.cashCollection.denominations || []).length}`);
          } else {
            console.log(`     - Cash: ❌ NO DATA`);
          }
          
          console.log(`     - Cheque: ₹${order.chequeAmount || 0}`);
          console.log(`     - Credit: ₹${order.creditAmount || 0}`);
          
          const orderBillCancel = (order.billCancelItems || []).length;
          console.log(`     - Bill Cancelled: ${orderBillCancel} items`);
        });
      }
      
      console.log(`\n  Total Collected: ₹${csc.totalCollected || 0}`);
    } else {
      console.log(`  ❌ NO COUNTER SALES COLLECTION DATA`);
    }
    console.log('');

    // ========== GRAND TOTALS (What backend calculated) ==========
    console.log('📊 GRAND TOTALS (Backend Calculated)');
    console.log('─────────────────────────────────────');
    if (collection.grandTotals) {
      const gt = collection.grandTotals;
      console.log(`  Total Expected: ₹${gt.totalExpected || 0}`);
      console.log(`  💰 Total Cash Collected: ₹${gt.totalCashCollected || 0}`);
      console.log(`  💳 Total Cheque Collected: ₹${gt.totalChequeCollected || 0}`);
      console.log(`  💸 Total Credit Given: ₹${gt.totalCreditGiven || 0}`);
      console.log(`  ➕ Total Collected: ₹${gt.totalCollected || 0}`);
      console.log(`  ❌ Total Bill Cancelled: ₹${gt.totalBillCancelled || 0}`);
      console.log(`  Variance: ₹${gt.variance || 0}`);
    } else {
      console.log(`  ❌ NO GRAND TOTALS`);
    }
    console.log('');

    // ========== LEGACY FIELDS (What dashboard reads) ==========
    console.log('🖥️  LEGACY FIELDS (Dashboard Reads)');
    console.log('───────────────────────────────────');
    console.log(`  totalCashCollected: ₹${collection.totalCashCollected || 0} ${collection.totalCashCollected > 0 ? '✅' : '❌'}`);
    console.log(`  totalChequeReceived: ₹${collection.totalChequeReceived || 0}`);
    console.log(`  totalCreditGiven: ₹${collection.totalCreditGiven || 0}`);
    console.log(`  totalOnlineReceived: ₹${collection.totalOnlineReceived || 0}`);
    console.log(`  coins: ₹${collection.coins || 0}`);
    console.log('');

    // ========== COMMON FIELDS ==========
    console.log('🔹 COMMON FIELDS');
    console.log('─────────────────');
    if (collection.commonFields) {
      console.log(`  Daily Expense: ₹${collection.commonFields.dailyExpenseAmount || 0}`);
      console.log(`  Empty Bottles: ${collection.commonFields.emptyBottlesReceived || 0}`);
      console.log(`  Credit Received Amount: ₹${collection.commonFields.creditReceivedAmount || 0}`);
      console.log(`  Bounce Received Amount: ₹${collection.commonFields.bounceReceivedAmount || 0}`);
    } else {
      console.log(`  ❌ NO COMMON FIELDS`);
    }
    console.log('');

    // ========== ANALYSIS & RECOMMENDATIONS ==========
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🔍 ANALYSIS & ISSUES FOUND');
    console.log('═══════════════════════════════════════════════════════════\n');

    const issues = [];

    // Check picklist
    const picklistCash = collection.picklistCollection?.cashCollection?.totalCash || 0;
    if (picklistCash === 0 && collection.picklistCollection?.expectedAmount > 0) {
      issues.push(`❌ Picklist: Expected ₹${collection.picklistCollection.expectedAmount} but cash is ₹0`);
    }

    // Check manual
    const manualCash = collection.manualProductsCollection?.cashCollection?.totalCash || 0;
    if (manualCash === 0 && collection.manualProductsCollection?.expectedAmount > 0) {
      issues.push(`❌ Manual: Expected ₹${collection.manualProductsCollection.expectedAmount} but cash is ₹0`);
    }

    // Check counter
    const counterCash = collection.counterSalesCollection?.totalCashCollected || 0;
    if (counterCash === 0 && collection.counterSalesCollection?.totalExpected > 0) {
      issues.push(`❌ Counter Sales: Expected ₹${collection.counterSalesCollection.totalExpected} but cash is ₹0`);
    }

    // Check grand total
    if (collection.grandTotals?.totalCashCollected === 0) {
      issues.push(`❌ Grand Total: Cash is showing as ₹0`);
    }

    // Check legacy field
    if (collection.totalCashCollected === 0) {
      issues.push(`❌ Legacy Field: totalCashCollected is ₹0 (This is what dashboard reads!)`);
    }

    // Check if denominations exist
    const picklistDenoms = collection.picklistCollection?.cashCollection?.denominations || [];
    if (picklistDenoms.length === 0 && picklistCash > 0) {
      issues.push(`⚠️  Picklist: Cash recorded but NO denominations breakdown`);
    }

    const manualDenoms = collection.manualProductsCollection?.cashCollection?.denominations || [];
    if (manualDenoms.length === 0 && manualCash > 0) {
      issues.push(`⚠️  Manual: Cash recorded but NO denominations breakdown`);
    }

    if (issues.length > 0) {
      console.log('ISSUES DETECTED:');
      issues.forEach(issue => console.log(`  ${issue}`));
    } else {
      console.log('✅ ALL DATA LOOKS CORRECT!');
    }

    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('📋 RECOMMENDATION');
    console.log('═══════════════════════════════════════════════════════════\n');

    if (issues.length === 0) {
      console.log('✅ Data structure is correct!');
      console.log('   Dashboard should display: CASH ₹' + collection.totalCashCollected?.toLocaleString());
    } else {
      console.log('⚠️  Issues found. Recommendations:');
      console.log('   1. Check driver app console logs for what it\'s submitting');
      console.log('   2. Verify cash amounts are being entered in the driver app');
      console.log('   3. Check if denominators are being captured correctly');
      console.log('   4. Test with a fresh submission with visible cash amounts');
    }

    console.log('\n');

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

diagnosticCheck();

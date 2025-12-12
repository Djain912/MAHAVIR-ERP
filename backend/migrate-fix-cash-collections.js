/**
 * Migration: Recalculate Cash from Root-level Denominations
 * 
 * This script fixes all existing collections where:
 * - cashCollection.denominations is empty
 * - But root-level denominations array has data
 * 
 * It will recalculate and update grandTotals.totalCashCollected
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CashCollection from './src/models/CashCollection.js';
import Driver from './src/models/Driver.js';
import DriverLoad from './src/models/DriverLoad.js';

async function migrateCollections() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Find all collections where cashCollection.denominations is empty but root denominations has data
    const collectionsToFix = await CashCollection.find({
      $or: [
        { 'picklistCollection.cashCollection.denominations': { $size: 0 }, 'denominations': { $exists: true, $ne: [] } },
        { 'manualProductsCollection.cashCollection.denominations': { $size: 0 }, 'denominations': { $exists: true, $ne: [] } }
      ]
    });

    console.log(`Found ${collectionsToFix.length} collections that need fixing\n`);

    let fixed = 0;
    let errors = 0;

    for (const collection of collectionsToFix) {
      try {
        // Calculate cash from root-level denominations
        const rootDenomsCash = (collection.denominations || []).reduce((sum, d) => sum + (d.totalValue || 0), 0);

        if (rootDenomsCash === 0) {
          continue; // Nothing to fix
        }

        // Manually calculate what totalCashCollected should be
        const picklistCash = collection.picklistCollection?.cashCollection?.totalCash || 0;
        const manualCash = collection.manualProductsCollection?.cashCollection?.totalCash || 0;
        const counterCash = collection.counterSalesCollection?.totalCashCollected || 0;

        // Add fallback to root denominations
        let totalCashToSet = picklistCash + manualCash + counterCash;

        if (totalCashToSet === 0 && rootDenomsCash > 0) {
          // Fallback: use root denominations for total
          // Try to distribute to sections
          if (collection.picklistCollection?.expectedAmount > 0 && collection.manualProductsCollection?.expectedAmount === 0) {
            totalCashToSet = rootDenomsCash; // All for picklist
          } else if (collection.manualProductsCollection?.expectedAmount > 0 && collection.picklistCollection?.expectedAmount === 0) {
            totalCashToSet = rootDenomsCash; // All for manual
          } else {
            // Mix - just assign all
            totalCashToSet = rootDenomsCash;
          }
        }

        // Update grand totals
        collection.grandTotals.totalCashCollected = totalCashToSet;
        collection.grandTotals.totalCollected = totalCashToSet +
                                                 (collection.grandTotals.totalChequeCollected || 0) +
                                                 (collection.grandTotals.totalOnlineCollected || 0) +
                                                 (collection.grandTotals.totalCreditReceived || 0) +
                                                 (collection.grandTotals.totalBounceReceived || 0);

        // Update legacy field
        collection.totalCashCollected = totalCashToSet;

        // Save
        await collection.save();
        fixed++;

        console.log(`✅ Fixed collection ${collection._id}`);
        console.log(`   Root Denoms Cash: ₹${rootDenomsCash}`);
        console.log(`   Set totalCashCollected: ₹${totalCashToSet}\n`);

      } catch (error) {
        errors++;
        console.error(`❌ Error processing ${collection._id}:`, error.message);
      }
    }

    console.log(`\n═════════════════════════════════`);
    console.log(`✅ Migration Complete`);
    console.log(`Fixed: ${fixed} collections`);
    console.log(`Errors: ${errors} collections`);
    console.log(`═════════════════════════════════\n`);

  } catch (error) {
    console.error('❌ Migration error:', error.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

migrateCollections();

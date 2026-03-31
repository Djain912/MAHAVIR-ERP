/**
 * FIX PICKLIST CASH TRANSFER - Transfer picklist cash to collection totals
 * Issue: Collections have picklist cash data but totalCashCollected = 0
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function fixPicklistCashTransfer() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Find collections with picklistCash but zero totalCashCollected
    const collectionsToFix = await CashCollections.find({
      'picklistCollection.cashCollection.totalCash': { $gt: 0 },
      'totalCashCollected': { $in: [0, null] }
    }).toArray();

    console.log(`📊 Found ${collectionsToFix.length} collections with picklist cash but zero totalCashCollected\n`);

    if (collectionsToFix.length === 0) {
      console.log('✅ No collections needing fix!');
      await mongoose.disconnect();
      process.exit(0);
    }

    let fixed = 0;

    // Process each collection
    for (let i = 0; i < collectionsToFix.length; i++) {
      const col = collectionsToFix[i];
      
      // Get picklist cash
      const picklistCash = col.picklistCollection?.cashCollection?.totalCash || 0;
      const counterSalesCash = col.counterSalesCollection?.totalCashCollected || 0;
      const commonCash = col.commonCollection?.totalCash || 0;
      
      // Calculate totals from all sources
      const totalCash = picklistCash + counterSalesCash + commonCash;
      
      if (totalCash === 0) continue; // Skip if nothing to set
      
      // Update this collection
      const result = await CashCollections.updateOne(
        { _id: col._id },
        {
          $set: {
            totalCashCollected: totalCash,
            'grandTotals.totalCashCollected': totalCash,
            'grandTotals.totalCollected': 
              totalCash +
              (col.grandTotals?.totalChequeCollected || col.totalChequeReceived || 0) +
              (col.grandTotals?.totalCreditReceived || 0)
          }
        }
      );

      if (result.modifiedCount > 0 || result.matchedCount > 0) {
        fixed++;
      }

      if ((i + 1) % 50 === 0 || i === collectionsToFix.length - 1) {
        console.log(`✅ Processed ${i + 1}/${collectionsToFix.length}`);
      }
    }

    console.log(`\n========================================`);
    console.log(`✅ Successfully fixed: ${fixed} collections`);
    console.log(`========================================`);

    // Verify - check for remaining issues
    console.log('\n🔍 Verifying fix...');
    const stillHavingIssue = await CashCollections.countDocuments({
      'picklistCollection.cashCollection.totalCash': { $gt: 0 },
      'totalCashCollected': { $in: [0, null] }
    });

    console.log(`After fix: ${stillHavingIssue} collections still with picklist cash but zero totalCashCollected`);
    
    if (stillHavingIssue === 0) {
      console.log('✅ All collections fixed!');
    } else {
      console.log(`⚠️ ${stillHavingIssue} still need manual attention`);
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

fixPicklistCashTransfer();

/**
 * FIND & FIX - Collections with denominations but zero cash
 * Issue: Denominations stored but totalCashCollected not calculated
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function findAndFixDenominationCash() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Find collections with denominations but zero totalCashCollected
    const affectedCollections = await CashCollections.find({
      $or: [
        { 
          'picklistCollection.cashCollection.denominations': { $exists: true, $ne: [] },
          'totalCashCollected': { $in: [0, null] }
        },
        {
          'picklistCollection.cashCollection.coins': { $exists: true, $gt: 0 },
          'totalCashCollected': { $in: [0, null] }
        }
      ]
    }).toArray();

    console.log(`📊 Found ${affectedCollections.length} collections with denominations but zero totalCashCollected\n`);

    if (affectedCollections.length > 0) {
      // Show samples
      console.log('📋 Sample collections:\n');
      affectedCollections.slice(0, 5).forEach(col => {
        const denoms = col.picklistCollection?.cashCollection?.denominations || [];
        const coins = col.picklistCollection?.cashCollection?.coins || 0;
        
        let denomTotal = denoms.reduce((sum, d) => sum + ((d.noteValue || 0) * (d.noteCount || 0)), 0);
        denomTotal += coins;
        
        console.log(`Driver: ${col.driverName || col.driverId}`);
        console.log(`Date: ${col.collectionDate}`);
        console.log(`Denominations total: ₹${denomTotal.toLocaleString()}`);
        console.log(`Current totalCashCollected: ₹${col.totalCashCollected || 0}`);
        console.log(`Counter sales cash: ₹${col.counterSalesCollection?.totalCashCollected || 0}`);
        console.log(`Common cash: ₹${col.commonCollection?.totalCash || 0}`);
        console.log('---\n');
      });
    }

    // Fix: Calculate cash from denominations for each affected collection
    console.log(`Fixing ${affectedCollections.length} collections...\n`);

    let fixed = 0;
    for (let i = 0; i < affectedCollections.length; i++) {
      const col = affectedCollections[i];
      
      // Calculate cash from picklistCollection denominations
      const denoms = col.picklistCollection?.cashCollection?.denominations || [];
      let picklistCash = denoms.reduce((sum, d) => sum + ((d.noteValue || 0) * (d.noteCount || 0)), 0);
      picklistCash += (col.picklistCollection?.cashCollection?.coins || 0);
      
      // Add other sources
      const counterSalesCash = col.counterSalesCollection?.totalCashCollected || 0;
      const commonCash = col.commonCollection?.totalCash || 0;
      
      const totalCash = picklistCash + counterSalesCash + commonCash;
      
      // Update collection
      const result = await CashCollections.updateOne(
        { _id: col._id },
        {
          $set: {
            'totalCashCollected': totalCash,
            'picklistCollection.cashCollection.totalCash': picklistCash,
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

      if ((i + 1) % 50 === 0 || i === affectedCollections.length - 1) {
        console.log(`✅ Processed ${i + 1}/${affectedCollections.length}`);
      }
    }

    console.log(`\n========================================`);
    console.log(`✅ Successfully fixed: ${fixed} collections`);
    console.log(`========================================`);

    // Verify fix
    console.log('\n🔍 Verifying fix...');
    const stillBroken = await CashCollections.countDocuments({
      $or: [
        { 
          'picklistCollection.cashCollection.denominations': { $exists: true, $ne: [] },
          'totalCashCollected': { $in: [0, null] }
        }
      ]
    });

    if (stillBroken === 0) {
      console.log('✅ All collections fixed!');
    } else {
      console.log(`⚠️ ${stillBroken} still need attention`);
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

findAndFixDenominationCash();

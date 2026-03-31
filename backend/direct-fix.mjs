/**
 * DIRECT FIX - Ensure collection data is complete and correct
 * Also find if there's another collection showing ₹0
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function directFix() {
  try {
    console.log('🔌 Connecting...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    const targetId = new (await import('mongodb')).ObjectId('69c5332808ab2a4eb348724a');
    
    console.log('🔧 FIXING collection 69c5332808ab2a4eb348724a:\n');

    // First read current state
    const before = await CashCollections.findOne({ _id: targetId });
    
    console.log('BEFORE:');
    console.log(`  totalCashCollected: ₹${before.totalCashCollected}`);
    console.log(`  grandTotals.totalCashCollected: ₹${before.grandTotals?.totalCashCollected}`);
    console.log(`  picklistCollection.cashCollection.totalCash: ₹${before.picklistCollection?.cashCollection?.totalCash}`);
    
    // Recalculate from denominations
    const denoms = before.picklistCollection?.cashCollection?.denominations || [];
    let calcCash = denoms.reduce((sum, d) => sum + (d.noteValue * d.noteCount), 0);
    calcCash += (before.picklistCollection?.cashCollection?.coins || 0);

    console.log(`\nCALCULATED from denominations: ₹${calcCash.toLocaleString()}\n`);

    // Now update it
    const result = await CashCollections.updateOne(
      { _id: targetId },
      {
        $set: {
          'totalCashCollected': calcCash,
          'picklistCollection.cashCollection.totalCash': calcCash,
          'grandTotals.totalCashCollected': calcCash,
          'grandTotals.totalCollected': 
            calcCash +
            (before.grandTotals?.totalChequeCollected || before.totalChequeReceived || 0) +
            (before.grandTotals?.totalCreditReceived || 0)
        }
      }
    );

    console.log(`✅ Updated: ${result.matchedCount} matched, ${result.modifiedCount} modified\n`);

    // Verify
    const after = await CashCollections.findOne({ _id: targetId });
    console.log('AFTER:');
    console.log(`  totalCashCollected: ₹${after.totalCashCollected}`);
    console.log(`  grandTotals.totalCashCollected: ₹${after.grandTotals?.totalCashCollected}`);

    // Also check: are there any collections on 3/26 with zero totalCashCollected but non-zero denominations?
    console.log('\n\n🔍 Scanning 3/26 for potential issues...\n');
    
    const march26 = await CashCollections.find({
      'collectionDate': {
        $gte: new Date('2026-03-26T00:00:00'),
        $lt: new Date('2026-03-27T00:00:00')
      }
    }).toArray();

    let problemCollections = [];
    for (const col of march26) {
      const denoms = col.picklistCollection?.cashCollection?.denominations || [];
      const denomsTotal = denoms.reduce((sum, d) => sum + (d.noteValue * d.noteCount), 0) + (col.picklistCollection?.cashCollection?.coins || 0);
      
      // Is there a mismatch?
      if (denomsTotal > 0 && col.totalCashCollected !== denomsTotal) {
        problemCollections.push({
          id: col._id.toString(),
          totalCashCollected: col.totalCashCollected,
          denomsTotal: denomsTotal,
          mismatch: denomsTotal - (col.totalCashCollected || 0)
        });
      }
    }

    if (problemCollections.length > 0) {
      console.log(`⚠️ Found ${problemCollections.length} collections with mismatched cash:\n`);
      problemCollections.forEach(c => {
        console.log(`  ID: ${c.id}`);
        console.log(`    totalCashCollected: ₹${c.totalCashCollected || 0}`);
        console.log(`    denominations Total: ₹${c.denomsTotal}`);
        console.log(`    MISMATCH: ₹${c.mismatch}\n`);
      });
    } else {
      console.log(`✅ All 3/26 collections have matching cash totals`);
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

directFix();

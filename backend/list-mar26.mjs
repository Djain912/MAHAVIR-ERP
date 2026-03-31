/**
 * LIST ALL - Show all collections on 3/26/2026
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function listAllMar26() {
  try {
    console.log('🔌 Connecting...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    const march26Collections = await CashCollections.find({
      'collectionDate': {
        $gte: new Date('2026-03-26T00:00:00'),
        $lt: new Date('2026-03-27T00:00:00')
      }
    }).sort({ collectionDate: -1 }).toArray();

    console.log(`📊 Found ${march26Collections.length} collections on 3/26/2026:\n`);

    march26Collections.forEach((col, idx) => {
      console.log(`${idx + 1}. ID: ${col._id.toString()}`);
      console.log(`   Time: ${col.collectionDate.toLocaleTimeString()}`);
      console.log(`   Driver: ${col.driverName || col.driverId?.name || 'Unknown'}`);
      console.log(`   Driver ID: ${col.driverId?._id || 'N/A'}`);
      console.log(`   Cash Total: ₹${col.totalCashCollected || 0}`);
      console.log(`   Grand Total: ₹${col.grandTotals?.totalCashCollected || 0}`);
      const denomsTotal = (col.picklistCollection?.cashCollection?.denominations || []).reduce((sum, d) => sum + (d.noteValue * d.noteCount), 0) + (col.picklistCollection?.cashCollection?.coins || 0);
      console.log(`   Picklist Denoms Total: ₹${denomsTotal}`);
      console.log(`\n`);
    });

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

listAllMar26();

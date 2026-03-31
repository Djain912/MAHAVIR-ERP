/**
 * INSPECT - Look at Prashant's 3/26/2026 collection
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function inspectPrashantCollection() {
  try {
    console.log('🔌 Connecting...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Find Prashant's 3/26/2026 collection
    const collection = await CashCollections.findOne({
      'driverName': /prashant/i,
      'collectionDate': { 
        $gte: new Date('2026-03-26'),
        $lt: new Date('2026-03-27')
      }
    });

    if (!collection) {
      console.log('Collection not found for Prashant on 3/26/2026');
      
      // Try alternate search
      const alt = await CashCollections.findOne({
        'driverId.name': /prashant/i,
        'collectionDate': { 
          $gte: new Date('2026-03-26'),
          $lt: new Date('2026-03-27')
        }
      });
      
      if (!alt) {
        console.log('Trying broader search...');
        const recent = await CashCollections.find({
          'collectionDate': { 
            $gte: new Date('2026-03-20'),
            $lt: new Date('2026-03-31')
          }
        }).limit(10).toArray();
        
        console.log(`Recent collections (Mar 20-31):\n`);
        recent.forEach(c => {
          console.log(`${c.driverName || c.driverId?.name} - ${c.collectionDate}`);
        });
        
        await mongoose.disconnect();
        process.exit(0);
      }
    }

    // Show the collection structure
    const col = collection || alt;
    console.log('📦 Collection Found:\n');
    console.log(`Driver: ${col.driverName || col.driverId?.name}`);
    console.log(`Date: ${col.collectionDate}`);
    console.log(`\n💰 Cash Totals:`);
    console.log(`  totalCashCollected: ₹${col.totalCashCollected || 0}`);
    console.log(`  grandTotals.totalCashCollected: ₹${col.grandTotals?.totalCashCollected || 0}`);

    // Picklist cash
    console.log(`\n📦 Picklist Cash Collection:`);
    const denoms = col.picklistCollection?.cashCollection?.denominations || [];
    const coins = col.picklistCollection?.cashCollection?.coins || 0;
    
    let denomTotal = 0;
    denoms.forEach(d => {
      console.log(`  ₹${d.noteValue} × ${d.noteCount} = ₹${(d.noteValue * d.noteCount).toLocaleString()}`);
      denomTotal += d.noteValue * d.noteCount;
    });
    
    if (coins) {
      console.log(`  Coins: ₹${coins}`);
      denomTotal += coins;
    }
    
    console.log(`  Denominations Total: ₹${denomTotal.toLocaleString()}`);
    console.log(`  Stored totalCash: ₹${col.picklistCollection?.cashCollection?.totalCash || 0}`);

    // Counter sales
    console.log(`\n🛒 Counter Sales Cash:`);
    console.log(`  totalCashCollected: ₹${col.counterSalesCollection?.totalCashCollected || 0}`);

    // Common
    console.log(`\n💳 Common (Credit+Bounce):`);
    console.log(`  totalCash: ₹${col.commonCollection?.totalCash || 0}`);
    console.log(`  creditReceivedCash: ₹${col.commonCollection?.creditReceivedCash || 0}`);
    console.log(`  bounceReceivedCash: ₹${col.commonCollection?.bounceReceivedCash || 0}`);

    // Check grand totals
    console.log(`\n📊 Grand Totals Object:`);
    console.log(JSON.stringify(col.grandTotals, null, 2));

    // Root level totals
    console.log(`\n📊 Root Level Totals:`);
    console.log(`  totalCashCollected: ₹${col.totalCashCollected}`);
    console.log(`  totalChequeReceived: ₹${col.totalChequeReceived}`);
    console.log(`  totalCreditGiven: ₹${col.totalCreditGiven}`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

inspectPrashantCollection();

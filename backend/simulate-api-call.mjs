/**
 * SIMULATE API - What does /cash-collections/ID endpoint return?
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function simulateApiCall() {
  try {
    console.log('🔌 Connecting...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Get collection ID from command line or use the one we know
    const collectionId = '69c5332808ab2a4eb348724a';
    
    console.log(`Looking up collection: ${collectionId}\n`);

    // Find with projection like the API would
    const collection = await CashCollections.findOne(
      { _id: new (await import('mongodb')).ObjectId(collectionId) }
    );

    if (!collection) {
      console.log('❌ Collection not found');
      await mongoose.disconnect();
      process.exit(1);
    }

    console.log(`✅ Raw collection from DB:\n`);
    
    // Show what would be returned
    console.log(`{\n  _id: "${collection._id}"`);
    console.log(`  collectionDate: ${collection.collectionDate}`);
    console.log(`  driverId: ${collection.driverId} (Raw: ${JSON.stringify(collection.driverId)})`);
    console.log(`  driverName: "${collection.driverName}"`);
    console.log(`  totalCashCollected: ${collection.totalCashCollected}`);
    console.log(`  grandTotals: {`);
    console.log(`    totalCashCollected: ${collection.grandTotals?.totalCashCollected}`);
    console.log(`  }`);
    console.log(`  picklistCollection: {`);
    console.log(`    cashCollection: {`);
    console.log(`      totalCash: ${collection.picklistCollection?.cashCollection?.totalCash}`);
    console.log(`      denominations: [...${collection.picklistCollection?.cashCollection?.denominations?.length || 0} items]`);
    console.log(`    }`);
    console.log(`  }`);
    console.log(`  status: "${collection.status}"`);
    console.log(`  isSegregated: ${collection.isSegregated}`);
    console.log(`  isAlreadySegregated: ${collection.isAlreadySegregated}`);
    console.log(`  ...`);
    console.log(`}\n`);

    // Now try to populate driverId
    console.log(`🔍 Attempting to populate driverId...\n`);
    
    if (collection.driverId) {
      const driversCollection = db.collection('users');
      const driver = await driversCollection.findOne(
        { _id: collection.driverId }
      );
      
      if (driver) {
        console.log(`Driver found:`);
        console.log(`  Name: ${driver.name}`);
        console.log(`  Email: ${driver.email}`);
      } else {
        console.log(`❌ Driver not found with ID: ${collection.driverId}`);
      }
    } else {
      console.log(`⚠️ No driverId in collection`);
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

simulateApiCall();

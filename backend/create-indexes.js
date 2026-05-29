/**
 * Run this script ONCE on your server to create required indexes.
 * Usage: node create-indexes.js
 * 
 * These indexes fix the "connection timed out" error when loading Driver Collections page.
 */

import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';

async function createIndexes() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 30000,
      connectTimeoutMS: 30000,
    });
    console.log('✅ Connected!');

    const db = mongoose.connection.db;
    const col = db.collection('cashcollections'); // lowercase, check exact name if needed

    console.log('\n📋 Creating indexes on cashcollections...');

    // 1. Date-based filter (most critical — used in every query)
    await col.createIndex({ collectionDate: -1 }, { background: true });
    console.log('  ✓ collectionDate -1');

    // 2. Compound: exclude counter-sale + filter by date (most common query)
    await col.createIndex(
      { isCounterSaleCollection: 1, collectionDate: -1 },
      { background: true }
    );
    console.log('  ✓ isCounterSaleCollection + collectionDate');

    // 3. Compound: exclude credit-payment + filter by date
    await col.createIndex(
      { isCreditPaymentCollection: 1, collectionDate: -1 },
      { background: true }
    );
    console.log('  ✓ isCreditPaymentCollection + collectionDate');

    // 4. Driver + date (for filtering by driver)
    await col.createIndex(
      { driverId: 1, collectionDate: -1 },
      { background: true }
    );
    console.log('  ✓ driverId + collectionDate');

    // 5. Status + date
    await col.createIndex(
      { status: 1, collectionDate: -1 },
      { background: true }
    );
    console.log('  ✓ status + collectionDate');

    // List all existing indexes
    const indexes = await col.indexes();
    console.log('\n📊 All indexes on cashcollections:');
    indexes.forEach((idx) => {
      console.log(`  - ${JSON.stringify(idx.key)}`);
    });

    console.log('\n✅ Done! Indexes created successfully.');
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
    process.exit(1);
  }
}

createIndexes();

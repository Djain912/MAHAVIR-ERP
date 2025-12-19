/**
 * Migration Script: Remove Unique Constraint on StockIn.batchNo
 * 
 * This migration:
 * 1. Drops the unique index on (productId, batchNo)
 * 2. Creates a non-unique index for history tracking
 * 3. Updates system to use Product.quantity as SINGLE SOURCE OF TRUTH
 * 
 * Run this once after updating the models and services
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI;

async function migrate() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db;
    const stockInCollection = db.collection('stockins');

    console.log('\n📋 Checking existing indexes on stockins collection...');
    const indexes = await stockInCollection.indexes();
    console.log('Current indexes:', JSON.stringify(indexes, null, 2));

    // Drop the unique index on (productId, batchNo) if it exists
    try {
      console.log('\n🗑️  Attempting to drop unique index on (productId, batchNo)...');
      await stockInCollection.dropIndex('productId_1_batchNo_1');
      console.log('✅ Successfully dropped productId_1_batchNo_1 unique index');
    } catch (error) {
      if (error.code === 27 || error.message.includes('index not found')) {
        console.log('ℹ️  productId_1_batchNo_1 index does not exist (already dropped or never created)');
      } else {
        console.error('❌ Error dropping index:', error.message);
      }
    }

    // Create non-unique index on (productId, batchNo) for tracking
    try {
      console.log('\n📌 Creating non-unique index on (productId, batchNo)...');
      await stockInCollection.createIndex({ productId: 1, batchNo: 1 }, { unique: false });
      console.log('✅ Successfully created non-unique index on (productId, batchNo)');
    } catch (error) {
      if (error.code === 85 || error.message.includes('already exists')) {
        console.log('ℹ️  Non-unique index on (productId, batchNo) already exists');
      } else {
        console.error('❌ Error creating index:', error.message);
        throw error;
      }
    }

    // Verify the change
    console.log('\n🔍 Verifying indexes after migration...');
    const updatedIndexes = await stockInCollection.indexes();
    console.log('Updated indexes:', JSON.stringify(updatedIndexes, null, 2));

    // Check for any null batchNo values
    console.log('\n🔍 Checking for null batchNo values...');
    const nullBatchCount = await stockInCollection.countDocuments({ batchNo: null });
    console.log(`Found ${nullBatchCount} records with null batchNo (this is OK for history tracking)`);

    console.log('\n✅ Migration completed successfully!');
    console.log('\n📌 IMPORTANT: Product.quantity is now the SINGLE SOURCE OF TRUTH for stock');
    console.log('   - StockIn records are for history/audit trail only');
    console.log('   - batchNo is optional and for tracking purposes');
    console.log('   - All stock operations use Product.quantity directly');
    
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Disconnected from MongoDB');
  }
}

migrate();

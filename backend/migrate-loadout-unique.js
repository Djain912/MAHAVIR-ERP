/**
 * Migration Script: Change unique constraint from pickListNumber to loadoutNumber
 * 
 * This script:
 * 1. Drops the unique index on pickListNumber
 * 2. Creates a unique index on loadoutNumber
 * 
 * Run this once after updating the model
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
    const collection = db.collection('picklistextracteds');

    console.log('\n📋 Checking existing indexes...');
    const indexes = await collection.indexes();
    console.log('Current indexes:', JSON.stringify(indexes, null, 2));

    // Drop the unique index on pickListNumber if it exists
    try {
      console.log('\n🗑️  Attempting to drop pickListNumber unique index...');
      await collection.dropIndex('pickListNumber_1');
      console.log('✅ Successfully dropped pickListNumber_1 index');
    } catch (error) {
      if (error.code === 27 || error.message.includes('index not found')) {
        console.log('ℹ️  pickListNumber_1 index does not exist (already dropped or never created)');
      } else {
        console.error('❌ Error dropping pickListNumber index:', error.message);
      }
    }

    // Create unique index on loadoutNumber
    try {
      console.log('\n📌 Creating unique index on loadoutNumber...');
      await collection.createIndex({ loadoutNumber: 1 }, { unique: true });
      console.log('✅ Successfully created unique index on loadoutNumber');
    } catch (error) {
      if (error.code === 85 || error.message.includes('already exists')) {
        console.log('ℹ️  Unique index on loadoutNumber already exists');
      } else {
        console.error('❌ Error creating loadoutNumber index:', error.message);
        throw error;
      }
    }

    // Verify the change
    console.log('\n🔍 Verifying indexes after migration...');
    const updatedIndexes = await collection.indexes();
    console.log('Updated indexes:', JSON.stringify(updatedIndexes, null, 2));

    // Check for duplicate loadoutNumbers
    console.log('\n🔍 Checking for duplicate loadoutNumbers...');
    const duplicates = await collection.aggregate([
      {
        $group: {
          _id: '$loadoutNumber',
          count: { $sum: 1 },
          ids: { $push: '$_id' }
        }
      },
      {
        $match: { count: { $gt: 1 } }
      }
    ]).toArray();

    if (duplicates.length > 0) {
      console.warn('⚠️  WARNING: Found duplicate loadoutNumbers:');
      duplicates.forEach(dup => {
        console.warn(`   - loadoutNumber: ${dup._id} appears ${dup.count} times`);
        console.warn(`     Document IDs: ${dup.ids.join(', ')}`);
      });
      console.warn('\n⚠️  Please manually resolve these duplicates before proceeding.');
      console.warn('   You can delete or update duplicate records using MongoDB Compass or mongo shell.');
    } else {
      console.log('✅ No duplicate loadoutNumbers found');
    }

    console.log('\n✨ Migration completed successfully!');
    
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Disconnected from MongoDB');
  }
}

migrate();

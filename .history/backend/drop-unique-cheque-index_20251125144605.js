/**
 * Drop unique index on chequeNumber field
 * Run this once to fix the duplicate key error issue
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const dropUniqueIndex = async () => {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db;
    const collection = db.collection('chequemanagements');

    console.log('📋 Listing current indexes...');
    const indexes = await collection.indexes();
    console.log('Current indexes:', JSON.stringify(indexes, null, 2));

    // Drop the unique index on chequeNumber
    console.log('🗑️  Dropping unique index on chequeNumber_1...');
    try {
      await collection.dropIndex('chequeNumber_1');
      console.log('✅ Successfully dropped unique index on chequeNumber');
    } catch (error) {
      if (error.code === 27 || error.message.includes('index not found')) {
        console.log('ℹ️  Index already dropped or does not exist');
      } else {
        throw error;
      }
    }

    // Recreate as non-unique index
    console.log('📝 Creating non-unique index on chequeNumber...');
    await collection.createIndex({ chequeNumber: 1 });
    console.log('✅ Successfully created non-unique index');

    console.log('📋 Final indexes:');
    const finalIndexes = await collection.indexes();
    console.log(JSON.stringify(finalIndexes, null, 2));

    console.log('✅ Migration completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
};

dropUniqueIndex();

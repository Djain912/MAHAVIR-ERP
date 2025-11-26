/**
 * Clear Dummy Data Script
 * Removes all test/dummy data while preserving real production data
 * Keeps: Products, Wholesalers, Retailers, Users
 * Removes: Dispatches, Collections, Sales, Stock movements, etc.
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();

// Collections to clear (by collection name in database)
const COLLECTIONS_TO_CLEAR = [
  'driverdispatches',
  'cashcollections',
  'sales',
  'stockins',
  'picklistextracteds',
  'chequemanagements',
  'expenses',
  'attendances',
  'salaryslips',
  'salaryadvances',
  'countersales',
  'rgbtrackings',
  'retailercreditledgers',
  'cashdenominations',
  'leaves',
  'driverdispatchitems'
];

const clearDummyData = async () => {
  try {
    console.log('🗑️  Starting dummy data cleanup...\n');

    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!mongoUri) {
      throw new Error('MongoDB URI not found in environment variables');
    }

    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB\n');

    // Get database
    const db = mongoose.connection.db;

    // Clear each collection
    const results = [];
    for (const collectionName of COLLECTIONS_TO_CLEAR) {
      try {
        const collection = db.collection(collectionName);
        const count = await collection.countDocuments();
        
        if (count > 0) {
          await collection.deleteMany({});
          console.log(`✅ Cleared ${collectionName}: ${count} records deleted`);
          results.push({ name: collectionName, deleted: count, status: 'success' });
        } else {
          console.log(`ℹ️  ${collectionName}: Already empty`);
          results.push({ name: collectionName, deleted: 0, status: 'empty' });
        }
      } catch (error) {
        console.error(`❌ Error clearing ${collectionName}:`, error.message);
        results.push({ name: collectionName, deleted: 0, status: 'error', error: error.message });
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('📊 CLEANUP SUMMARY');
    console.log('='.repeat(60));
    
    let totalDeleted = 0;
    results.forEach(result => {
      totalDeleted += result.deleted;
      const status = result.status === 'success' ? '✅' : result.status === 'empty' ? 'ℹ️' : '❌';
      console.log(`${status} ${result.name}: ${result.deleted} records`);
    });

    console.log('='.repeat(60));
    console.log(`🎯 Total records deleted: ${totalDeleted}`);
    console.log('='.repeat(60));

    console.log('\n✅ Cleanup completed successfully!');
    console.log('\n📝 PRESERVED DATA (Not touched):');
    console.log('   ✓ Products');
    console.log('   ✓ Wholesalers');
    console.log('   ✓ Retailers');
    console.log('   ✓ Users');
    console.log('   ✓ Drivers (User records with role=Driver)');

  } catch (error) {
    console.error('\n❌ Error during cleanup:', error);
    throw error;
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
  }
};

// Run the script
clearDummyData()
  .then(() => {
    console.log('\n✨ Script completed successfully');
    process.exit(0);
  })
  .catch(error => {
    console.error('\n💥 Script failed:', error);
    process.exit(1);
  });

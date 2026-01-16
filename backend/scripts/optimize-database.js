/**
 * Database Optimization Script
 * Run this script to ensure all indexes are created and the database is optimized
 * 
 * Usage: node scripts/optimize-database.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// Import all models to ensure indexes are registered
import '../src/models/CashCollection.js';
import '../src/models/DriverLoad.js';
import '../src/models/DriverDispatch.js';
import '../src/models/DriverDispatchItem.js';
import '../src/models/Product.js';
import '../src/models/Driver.js';
import '../src/models/Retailer.js';
import '../src/models/Wholesaler.js';
import '../src/models/CreditManagement.js';
import '../src/models/CreditLedger.js';
import '../src/models/ChequeManagement.js';
import '../src/models/CashManagement.js';
import '../src/models/CounterSaleOrder.js';
import '../src/models/CounterSale.js';
import '../src/models/PickListExtracted.js';
import '../src/models/Expense.js';
import '../src/models/Attendance.js';
import '../src/models/RGBTracking.js';

const optimizeDatabase = async () => {
  try {
    console.log('🔧 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db;

    // ========== 1. ENSURE ALL INDEXES ARE CREATED ==========
    console.log('\n📊 Creating/Verifying Indexes...\n');

    // Force sync all indexes
    const models = mongoose.modelNames();
    for (const modelName of models) {
      try {
        const Model = mongoose.model(modelName);
        await Model.syncIndexes();
        
        // Get index info
        const indexes = await Model.collection.indexes();
        console.log(`✅ ${modelName}: ${indexes.length} indexes`);
        indexes.forEach(idx => {
          const keys = Object.keys(idx.key).join(', ');
          console.log(`   - ${idx.name}: {${keys}}`);
        });
      } catch (err) {
        console.error(`❌ Error syncing indexes for ${modelName}:`, err.message);
      }
    }

    // ========== 2. DATABASE STATS ==========
    console.log('\n📈 Database Statistics:\n');
    const stats = await db.stats();
    console.log(`   Database: ${stats.db}`);
    console.log(`   Collections: ${stats.collections}`);
    console.log(`   Objects: ${stats.objects.toLocaleString()}`);
    console.log(`   Data Size: ${(stats.dataSize / 1024 / 1024).toFixed(2)} MB`);
    console.log(`   Index Size: ${(stats.indexSize / 1024 / 1024).toFixed(2)} MB`);
    console.log(`   Storage Size: ${(stats.storageSize / 1024 / 1024).toFixed(2)} MB`);

    // ========== 3. COLLECTION STATS ==========
    console.log('\n📋 Collection Sizes:\n');
    const collections = await db.listCollections().toArray();
    
    const collectionStats = [];
    for (const col of collections) {
      try {
        const colStats = await db.collection(col.name).stats();
        collectionStats.push({
          name: col.name,
          count: colStats.count,
          size: colStats.size,
          avgObjSize: colStats.avgObjSize,
          indexSize: colStats.totalIndexSize
        });
      } catch (err) {
        // Skip system collections
      }
    }

    // Sort by size descending
    collectionStats.sort((a, b) => b.size - a.size);

    console.log('   Collection                  | Documents  | Size (KB)  | Index (KB)');
    console.log('   ' + '-'.repeat(70));
    collectionStats.forEach(col => {
      const name = col.name.padEnd(26);
      const count = col.count.toString().padStart(10);
      const size = (col.size / 1024).toFixed(1).padStart(10);
      const indexSize = (col.indexSize / 1024).toFixed(1).padStart(10);
      console.log(`   ${name} | ${count} | ${size} | ${indexSize}`);
    });

    // ========== 4. SLOW QUERY LOG CHECK ==========
    console.log('\n⚡ Optimization Recommendations:\n');

    // Check for collections without indexes
    const noIndexCollections = collectionStats.filter(col => col.indexSize < 100 && col.count > 100);
    if (noIndexCollections.length > 0) {
      console.log('   ⚠️  Collections that may need indexes:');
      noIndexCollections.forEach(col => {
        console.log(`      - ${col.name} (${col.count} docs, minimal indexes)`);
      });
    }

    // Check for large collections
    const largeCollections = collectionStats.filter(col => col.count > 10000);
    if (largeCollections.length > 0) {
      console.log('\n   📦 Large Collections (>10K docs):');
      largeCollections.forEach(col => {
        console.log(`      - ${col.name}: ${col.count.toLocaleString()} documents`);
      });
    }

    console.log('\n✅ Database optimization check complete!\n');

    // ========== 5. OPTIMIZATION TIPS ==========
    console.log('━'.repeat(60));
    console.log('💡 OPTIMIZATION TIPS:');
    console.log('━'.repeat(60));
    console.log(`
1. FREE TIER LIMITATIONS:
   - MongoDB Atlas M0: 512MB storage, shared CPU
   - Render Free: Server sleeps after 15min, cold starts 30-60s
   - Consider upgrading for production

2. ALREADY IMPLEMENTED:
   ✅ Connection pooling (maxPoolSize: 50)
   ✅ Socket timeouts (45s for slow queries)
   ✅ Data compression (zlib)
   ✅ API response caching (drivers, products, retailers)
   ✅ .lean() on read-only queries

3. ADDITIONAL OPTIMIZATIONS:
   - Add pagination to all list endpoints
   - Use aggregation pipelines for complex reports
   - Implement Redis for session/cache storage
   - Use CDN for static assets
   - Enable MongoDB profiling for slow queries

4. MONITOR PERFORMANCE:
   - Check /api/cache/stats for cache hit rates
   - Use MongoDB Atlas Performance Advisor
   - Monitor server memory usage
`);

  } catch (error) {
    console.error('❌ Optimization script error:', error);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
    process.exit(0);
  }
};

optimizeDatabase();

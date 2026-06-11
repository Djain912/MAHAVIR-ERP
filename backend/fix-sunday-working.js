/**
 * Migration Script: Fix sundayWorking field for all loaders
 * Sets sundayWorking to true for all active loaders (default behavior)
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Loader from './src/models/Loader.js';
import dns from 'dns';

// Configure DNS resolvers for Atlas SRV lookup
dns.setServers(['8.8.8.8', '1.1.1.1']);

// Load environment variables
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mahavir-erp';

async function fixSundayWorking() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    // Update all loaders to set sundayWorking to true (default for most loaders)
    const result = await Loader.updateMany(
      { active: true },
      { $set: { sundayWorking: true } }
    );

    console.log('✅ Updated:', result.modifiedCount, 'loaders to sundayWorking: true');

    // Show all loaders with their sundayWorking status
    const loaders = await Loader.find({ active: true }, 'name sundayWorking shiftCount').lean();
    console.log('\n📋 All Active Loaders:');
    loaders.forEach(l => 
      console.log(`   - ${l.name} (${l.shiftCount}S) - Sunday Work: ${l.sundayWorking}`)
    );

    console.log('\n✅ Migration complete! All loaders now work on Sunday by default.');
    console.log('   You can uncheck "Sun Work" for specific loaders in the UI if needed.');
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
  }
}

fixSundayWorking();

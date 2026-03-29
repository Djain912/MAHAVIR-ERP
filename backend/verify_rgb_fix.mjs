import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

// Import models
import CashCollection from './src/models/CashCollection.js';
import Driver from './src/models/Driver.js';
import { getDriverWiseRGBStats } from './src/services/cashCollectionService.js';

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
  } catch (error) {
    console.error('Failed to connect to MongoDB:', error);
    process.exit(1);
  }
};

const verifyFix = async () => {
  try {
    // Find Rajesh
    const rajesh = await Driver.findOne({ phone: '9082547057' });
    if (!rajesh) {
      console.log('Rajesh not found');
      return;
    }

    console.log('\n=== RGB Analytics Fix Verification ===\n');
    console.log(`Driver: ${rajesh.name} (${rajesh.phone})\n`);

    // Test for March 2026
    const startDate = new Date('2026-03-01');
    const endDate = new Date('2026-03-31T23:59:59Z');

    console.log('Testing period: March 1-31, 2026\n');

    // Get driver-wise stats (uses the FIXED function)
    const result = await getDriverWiseRGBStats(startDate, endDate);
    const driverStats = result.drivers; // driverStats is an array inside result
    const rajeshStats = driverStats.find(d => d.driverPhone === rajesh.phone);

    if (!rajeshStats) {
      console.log('❌ Rajesh not found in driver stats');
      return;
    }

    console.log('DRIVER-WISE STATS (from getDriverWiseRGBStats):');
    console.log(`  Total Daily Shorts (sum): ${rajeshStats.totalDayWiseShort}`);
    console.log(`  Latest Cumulative Short: ${rajeshStats.latestCumulativeShort}`);

    // Get Rajesh's collections to verify manually
    const collections = await CashCollection.find({
      driverId: rajesh._id,
      collectionDate: { $gte: startDate, $lte: endDate },
      status: { $ne: 'Deleted' }
    }).sort({ collectionDate: 1 }).select('collectionDate rgbCalculation');

    console.log(`\nCollections in March: ${collections.length}`);

    if (collections.length > 0) {
      const lastCollection = collections[collections.length - 1];
      const lastCumulativeFromDB = lastCollection.rgbCalculation?.cumulativeShort || 0;
      
      console.log('\nLAST COLLECTION IN PERIOD:');
      console.log(`  Date: ${lastCollection.collectionDate.toDateString()}`);
      console.log(`  Cumulative Short (from DB): ${lastCumulativeFromDB}`);

      console.log('\n=== VERIFICATION ===');
      console.log(`Expected: latestCumulativeShort = ${lastCumulativeFromDB} (from DB)`);
      console.log(`Actual:   latestCumulativeShort = ${rajeshStats.latestCumulativeShort}`);

      if (rajeshStats.latestCumulativeShort === lastCumulativeFromDB) {
        console.log('\n✅ FIX WORKING: Using DB cumulativeShort value correctly!');
      } else {
        console.log('\n❌ FIX NOT WORKING: Still using accumulated value');
      }
    }

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.connection.close();
  }
};

connectDB().then(() => verifyFix());

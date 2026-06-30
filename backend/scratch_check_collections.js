import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']); // Bypass local DNS issues for MongoDB Atlas

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

// Define a minimal schema for CashCollection so we can query it
const CashCollectionSchema = new mongoose.Schema({
  collectionDate: Date,
  status: String,
  segregationStatus: String,
  isCounterSaleCollection: Boolean,
  isCreditPaymentCollection: Boolean,
  driverLoadId: mongoose.Schema.Types.ObjectId,
  dispatchId: mongoose.Schema.Types.ObjectId,
  driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver' }
}, { collection: 'cashcollections' });

const DriverSchema = new mongoose.Schema({
  name: String
}, { collection: 'drivers' });

const CashCollection = mongoose.models.CashCollection || mongoose.model('CashCollection', CashCollectionSchema);
const Driver = mongoose.models.Driver || mongoose.model('Driver', DriverSchema);

async function run() {
  try {
    console.log('Connecting to database...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected!');

    const targetDateStr = '2026-06-25';
    const start = new Date(`${targetDateStr}T00:00:00.000Z`);
    const end = new Date(`${targetDateStr}T23:59:59.999Z`);

    console.log(`Searching collections between ${start.toISOString()} and ${end.toISOString()}...`);

    const collections = await CashCollection.find({
      collectionDate: { $gte: start, $lte: end }
    }).populate('driverId').lean();

    console.log(`Found ${collections.length} collections:`);
    collections.forEach((c, idx) => {
      console.log(`\n--- Collection ${idx + 1} ---`);
      console.log(`ID: ${c._id}`);
      console.log(`Date: ${c.collectionDate?.toISOString()}`);
      console.log(`Driver: ${c.driverId?.name} (${c.driverId?._id})`);
      console.log(`Status: ${c.status}`);
      console.log(`Segregation Status: ${c.segregationStatus}`);
      console.log(`isCounterSaleCollection: ${c.isCounterSaleCollection}`);
      console.log(`isCreditPaymentCollection: ${c.isCreditPaymentCollection}`);
      console.log(`driverLoadId: ${c.driverLoadId}`);
      console.log(`dispatchId: ${c.dispatchId}`);
    });

  } catch (err) {
    console.error('Error running test:', err);
  } finally {
    await mongoose.disconnect();
  }
}

run();

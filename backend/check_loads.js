import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import DriverLoad from './src/models/DriverLoad.js';

async function checkLoads() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');
    
    // Get all recent loads
    const loads = await DriverLoad.find({})
      .sort({ createdAt: -1 })
      .limit(10)
      .select('loadNumber driverName driverId status scheduledDate isDraft createdAt finalizedAt');
    
    console.log('\n=== RECENT DRIVER LOADS ===\n');
    loads.forEach(l => {
      console.log(`${l.loadNumber}`);
      console.log(`  Driver: ${l.driverName} (${l.driverId})`);
      console.log(`  Status: ${l.status} | isDraft: ${l.isDraft}`);
      console.log(`  Scheduled: ${l.scheduledDate?.toISOString() || 'N/A'}`);
      console.log(`  Created: ${l.createdAt?.toISOString() || 'N/A'}`);
      console.log(`  Finalized: ${l.finalizedAt?.toISOString() || 'N/A'}`);
      console.log('');
    });
    
    // Check today's date range
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(now.getTime() + istOffset);
    const startOfDayIST = new Date(istNow);
    startOfDayIST.setHours(0, 0, 0, 0);
    const startOfDayUTC = new Date(startOfDayIST.getTime() - istOffset);
    const endOfDayIST = new Date(istNow);
    endOfDayIST.setHours(23, 59, 59, 999);
    const endOfDayUTC = new Date(endOfDayIST.getTime() - istOffset);
    
    console.log('=== TODAY DATE RANGE (IST -> UTC) ===');
    console.log(`Start: ${startOfDayUTC.toISOString()}`);
    console.log(`End: ${endOfDayUTC.toISOString()}`);
    
    // Find loads that SHOULD show for today
    const todayLoads = await DriverLoad.find({
      scheduledDate: { $gte: startOfDayUTC, $lte: endOfDayUTC },
      status: { $in: ['Assigned', 'InProgress', 'Completed'] },
      isDraft: { $ne: true }
    }).select('loadNumber driverName driverId status scheduledDate');
    
    console.log(`\n=== LOADS FOR TODAY (${todayLoads.length} found) ===`);
    todayLoads.forEach(l => {
      console.log(`  ${l.loadNumber} | ${l.driverName} (${l.driverId}) | ${l.status} | ${l.scheduledDate?.toISOString()}`);
    });
    
    // Check for Draft loads
    const draftLoads = await DriverLoad.find({ status: 'Draft' })
      .select('loadNumber driverName driverId status scheduledDate isDraft');
    
    console.log(`\n=== DRAFT LOADS (${draftLoads.length} found) ===`);
    draftLoads.forEach(l => {
      console.log(`  ${l.loadNumber} | ${l.driverName} | ${l.status} | isDraft: ${l.isDraft} | ${l.scheduledDate?.toISOString()}`);
    });
    
    await mongoose.disconnect();
    console.log('\nDone!');
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

checkLoads();

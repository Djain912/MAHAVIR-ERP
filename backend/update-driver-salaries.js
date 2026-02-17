/**
 * Update all driver salaries to ₹25,000
 */

import mongoose from 'mongoose';
import Driver from './src/models/Driver.js';
import dotenv from 'dotenv';

dotenv.config();

const updateDriverSalaries = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✓ Connected to MongoDB');

    // Get all drivers
    const drivers = await Driver.find({});
    console.log(`\nFound ${drivers.length} drivers`);

    // Update all drivers to dailyWage = 500 (daily wage system)
    const result = await Driver.updateMany(
      {},
      { 
        $set: { 
          salary: 0,
          dailyWage: 500,
          commissionPerUnit: 0
        } 
      }
    );

    console.log(`\n✓ Updated ${result.modifiedCount} drivers to ₹500/day daily wage`);

    // Display updated drivers
    const updatedDrivers = await Driver.find({}).select('name phone salary dailyWage commissionPerUnit role active');
    console.log('\n📋 Updated Drivers:');
    console.log('='.repeat(80));
    updatedDrivers.forEach((driver, index) => {
      console.log(`${index + 1}. ${driver.name.padEnd(20)} | ₹${driver.dailyWage}/day | ${driver.role.padEnd(10)} | Active: ${driver.active}`);
    });
    console.log('='.repeat(80));

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
};

updateDriverSalaries();

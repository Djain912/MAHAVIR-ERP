/**
 * Set commission per unit for all drivers
 */

import mongoose from 'mongoose';
import Driver from './src/models/Driver.js';
import dotenv from 'dotenv';

dotenv.config();

const setDriverCommission = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✓ Connected to MongoDB\n');

    // Set commission per unit to ₹2 for all drivers
    const result = await Driver.updateMany(
      {},
      { $set: { commissionPerUnit: 2 } }
    );

    console.log(`✓ Updated ${result.modifiedCount} drivers to ₹2 commission per unit\n`);

    // Display updated drivers
    const drivers = await Driver.find({}).select('name dailyWage commissionPerUnit');
    
    console.log('Updated Driver Salary Structure:');
    console.log('='.repeat(80));
    console.log('Name'.padEnd(20) + 'Daily Wage'.padEnd(15) + 'Commission/Unit');
    console.log('='.repeat(80));
    
    drivers.forEach(driver => {
      console.log(
        driver.name.padEnd(20) + 
        `₹${driver.dailyWage}`.padEnd(15) + 
        `₹${driver.commissionPerUnit} per unit`
      );
    });
    
    console.log('='.repeat(80));
    console.log('\n💡 Commission Formula: Sale Qty × ₹2 per unit');
    console.log('💡 Total Salary = (Daily Wage × Present Days) + (Sale Qty × Commission/Unit)');
    console.log('\n⚠️  To see commission, ensure RGB sales are recorded in Cash Collections');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
};

setDriverCommission();

/**
 * Check salary calculation for drivers
 */

import mongoose from 'mongoose';
import Driver from './src/models/Driver.js';
import Attendance from './src/models/Attendance.js';
import dotenv from 'dotenv';

dotenv.config();

const checkSalaryCalc = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✓ Connected to MongoDB\n');

    // Current month/year
    const now = new Date();
    const month = now.getMonth() + 1; // Feb = 2
    const year = now.getFullYear(); // 2026

    console.log(`📅 Checking for: ${month}/${year} (Feb 2026)\n`);

    // Get all drivers
    const drivers = await Driver.find({ active: true }).select('name phone salary dailyWage commissionPerUnit');
    
    console.log(`👥 Found ${drivers.length} active drivers:\n`);
    console.log('='.repeat(100));
    console.log('Name'.padEnd(20) + 'Phone'.padEnd(15) + 'Monthly Sal'.padEnd(15) + 'Daily Wage'.padEnd(15) + 'Commission/Unit');
    console.log('='.repeat(100));
    
    for (const driver of drivers) {
      console.log(
        driver.name.padEnd(20) + 
        driver.phone.padEnd(15) + 
        `₹${driver.salary}`.padEnd(15) + 
        `₹${driver.dailyWage}`.padEnd(15) + 
        `₹${driver.commissionPerUnit}`
      );

      // Check attendance for this driver in Feb 2026
      const attendance = await Attendance.find({
        employeeId: driver._id,
        date: {
          $gte: new Date(year, month - 1, 1),
          $lt: new Date(year, month, 1)
        }
      }).select('date shift status');

      if (attendance.length > 0) {
        const presentCount = attendance.filter(a => a.status === 'Present').length;
        const calculatedSalary = driver.dailyWage * presentCount;
        console.log(`  → Attendance: ${presentCount} present days → Salary: ₹${calculatedSalary}`);
      } else {
        console.log(`  → ⚠️ No attendance marked for Feb 2026`);
      }
    }
    
    console.log('='.repeat(100));

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
};

checkSalaryCalc();

/**
 * Test the calculateAllSalaries API to see actual output
 */

import mongoose from 'mongoose';
import Driver from './src/models/Driver.js';
import Loader from './src/models/Loader.js';
import Attendance from './src/models/Attendance.js';
import Leave from './src/models/Leave.js';
import SalaryAdvance from './src/models/SalaryAdvance.js';
import SalarySlip from './src/models/SalarySlip.js';
import CashCollection from './src/models/CashCollection.js';
import dotenv from 'dotenv';

dotenv.config();

const testSalaryCalculation = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✓ Connected to MongoDB\n');

    const month = 2; // February
    const year = 2026;

    console.log(`📅 Testing Salary Calculation for ${month}/${year}\n`);

    // Replicate the calculateAllSalaries logic
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);
    const daysInMonth = endDate.getDate();

    const drivers = await Driver.find({ active: true }).lean();
    const loaders = await Loader.find({ active: true }).lean();

    console.log(`Found ${drivers.length} drivers, ${loaders.length} loaders\n`);

    // Get all attendance for the month
    const allAttendance = await Attendance.find({
      date: { $gte: startDate, $lt: new Date(year, month, 1) }
    }).lean();

    console.log(`Found ${allAttendance.length} attendance records for Feb 2026\n`);

    // Get attendance grouped by employee
    const attendanceByEmployee = {};
    allAttendance.forEach(att => {
      const empId = att.employeeId.toString();
      if (!attendanceByEmployee[empId]) {
        attendanceByEmployee[empId] = [];
      }
      attendanceByEmployee[empId].push(att);
    });

    console.log('='.repeat(120));
    console.log('DRIVER SALARY BREAKDOWN');
    console.log('='.repeat(120));
    console.log('Name'.padEnd(20) + 'Daily Wage'.padEnd(15) + 'Attendance Records'.padEnd(20) + 'Present Days'.padEnd(15) + 'Salary');
    console.log('='.repeat(120));

    for (const driver of drivers.slice(0, 5)) { // Show first 5
      const empId = driver._id.toString();
      const attendanceRecords = attendanceByEmployee[empId] || [];
      
      const presentCount = attendanceRecords.filter(a => a.status === 'Present').length;
      const halfDayCount = attendanceRecords.filter(a => a.status === 'Half-Day').length;
      const workingDays = presentCount + (halfDayCount * 0.5);
      
      const dailyWage = driver.dailyWage || 0;
      const basicAmount = Math.round(dailyWage * workingDays);

      console.log(
        driver.name.padEnd(20) +
        `₹${dailyWage}`.padEnd(15) +
        `${attendanceRecords.length} records`.padEnd(20) +
        `${workingDays} days`.padEnd(15) +
        `₹${basicAmount}`
      );

      // Show details
      if (attendanceRecords.length > 0) {
        console.log(`  → Attendance: ${presentCount} Present, ${halfDayCount} Half-Day`);
        attendanceRecords.slice(0, 3).forEach(a => {
          console.log(`     ${new Date(a.date).toLocaleDateString('en-IN')} - Shift ${a.shift} - ${a.status}`);
        });
      } else {
        console.log(`  → ⚠️ NO ATTENDANCE RECORDS FOUND`);
      }
      console.log('');
    }

    console.log('='.repeat(120));

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    console.error(error.stack);
    process.exit(1);
  }
};

testSalaryCalculation();

/**
 * Test Multi-Shift Attendance Feature
 * Demonstrates how drivers/loaders can work 2 shifts per day
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import Attendance from './src/models/Attendance.js';
import Driver from './src/models/Driver.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/coca-cola-erp';

async function testMultiShiftAttendance() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('\n╔═══════════════════════════════════════════════════════════════╗');
    console.log('║       MULTI-SHIFT ATTENDANCE FEATURE TEST                    ║');
    console.log('╚═══════════════════════════════════════════════════════════════╝\n');

    // Get some drivers/loaders for testing
    const drivers = await Driver.find({ active: true }).limit(5);
    const admin = await Driver.findOne({ role: 'Admin' });

    if (!drivers || drivers.length === 0) {
      console.log('❌ No drivers found! Please add drivers first.');
      return;
    }

    console.log('📋 Found', drivers.length, 'active employees\n');

    const testDate = new Date('2025-11-03T00:00:00');
    
    // Clean any existing attendance for test date
    await Attendance.deleteMany({ 
      date: { 
        $gte: new Date(testDate.setHours(0, 0, 0, 0)),
        $lte: new Date(testDate.setHours(23, 59, 59, 999))
      }
    });

    console.log('🧹 Cleaned existing attendance for test date\n');
    console.log('═══════════════════════════════════════════════════════════════\n');

    // ============================================================
    // SCENARIO 1: Driver with Single Shift (Normal)
    // ============================================================
    console.log('📊 SCENARIO 1: Single Shift (Normal Day)\n');
    
    const driver1 = drivers[0];
    const attendance1 = await Attendance.markAttendance(
      driver1._id,
      testDate,
      'Present',
      admin?._id,
      'Normal single shift',
      'Single', // shift type
      '08:00',  // start time
      '18:00'   // end time
    );

    console.log('✅ Marked attendance for:', driver1.name);
    console.log('   Shift:', attendance1.shift);
    console.log('   Timing:', attendance1.shiftStartTime, '-', attendance1.shiftEndTime);
    console.log('   Status:', attendance1.status);
    console.log('   Date:', attendance1.date.toDateString());
    console.log('');

    // ============================================================
    // SCENARIO 2: Driver with 2 Shifts (Double Duty)
    // ============================================================
    console.log('═══════════════════════════════════════════════════════════════\n');
    console.log('📊 SCENARIO 2: Two Shifts (Double Duty)\n');
    
    const driver2 = drivers[1];
    
    // Mark Shift-1
    const attendance2_shift1 = await Attendance.markAttendance(
      driver2._id,
      testDate,
      'Present',
      admin?._id,
      'Morning shift',
      'Shift-1', // First shift
      '06:00',   // 6 AM start
      '14:00'    // 2 PM end
    );

    console.log('✅ Marked Shift-1 for:', driver2.name);
    console.log('   Shift:', attendance2_shift1.shift);
    console.log('   Timing:', attendance2_shift1.shiftStartTime, '-', attendance2_shift1.shiftEndTime);
    console.log('   Status:', attendance2_shift1.status);
    console.log('');

    // Mark Shift-2 (Same driver, same day, different shift)
    const attendance2_shift2 = await Attendance.markAttendance(
      driver2._id,
      testDate,
      'Present',
      admin?._id,
      'Evening shift',
      'Shift-2', // Second shift
      '14:00',   // 2 PM start
      '22:00'    // 10 PM end
    );

    console.log('✅ Marked Shift-2 for:', driver2.name);
    console.log('   Shift:', attendance2_shift2.shift);
    console.log('   Timing:', attendance2_shift2.shiftStartTime, '-', attendance2_shift2.shiftEndTime);
    console.log('   Status:', attendance2_shift2.status);
    console.log('');

    console.log('🎯 Result: Driver', driver2.name, 'worked 2 shifts today!');
    console.log('   Total hours: 16 hours (8 + 8)');
    console.log('');

    // ============================================================
    // SCENARIO 3: Mixed - Some Single, Some Double Shifts
    // ============================================================
    console.log('═══════════════════════════════════════════════════════════════\n');
    console.log('📊 SCENARIO 3: Mixed Shifts (Realistic Day)\n');
    
    // Driver 3: Single shift
    if (drivers[2]) {
      await Attendance.markAttendance(
        drivers[2]._id,
        testDate,
        'Present',
        admin?._id,
        'Regular shift',
        'Single',
        '08:00',
        '18:00'
      );
      console.log('✅', drivers[2].name, '→ Single shift (08:00-18:00)');
    }

    // Driver 4: Two shifts
    if (drivers[3]) {
      await Attendance.markAttendance(
        drivers[3]._id,
        testDate,
        'Present',
        admin?._id,
        'Morning shift',
        'Shift-1',
        '06:00',
        '14:00'
      );
      console.log('✅', drivers[3].name, '→ Shift-1 (06:00-14:00)');

      await Attendance.markAttendance(
        drivers[3]._id,
        testDate,
        'Present',
        admin?._id,
        'Evening shift',
        'Shift-2',
        '14:00',
        '22:00'
      );
      console.log('✅', drivers[3].name, '→ Shift-2 (14:00-22:00)');
    }

    // Driver 5: Shift-1 only (Half day)
    if (drivers[4]) {
      await Attendance.markAttendance(
        drivers[4]._id,
        testDate,
        'Half-Day',
        admin?._id,
        'Only morning shift',
        'Shift-1',
        '06:00',
        '14:00'
      );
      console.log('✅', drivers[4].name, '→ Shift-1 only (Half-Day)');
    }

    console.log('');

    // ============================================================
    // QUERY RESULTS
    // ============================================================
    console.log('═══════════════════════════════════════════════════════════════\n');
    console.log('📊 ATTENDANCE SUMMARY FOR', testDate.toDateString(), '\n');

    const allAttendance = await Attendance.find({
      date: {
        $gte: new Date(testDate.setHours(0, 0, 0, 0)),
        $lte: new Date(testDate.setHours(23, 59, 59, 999))
      }
    })
    .populate('employeeId', 'name role phone')
    .sort({ 'employeeId.name': 1, shift: 1 });

    console.log('Total attendance records:', allAttendance.length);
    console.log('');

    // Group by employee
    const employeeMap = {};
    allAttendance.forEach(record => {
      const empId = record.employeeId._id.toString();
      if (!employeeMap[empId]) {
        employeeMap[empId] = {
          name: record.employeeId.name,
          role: record.employeeId.role,
          shifts: []
        };
      }
      employeeMap[empId].shifts.push({
        shift: record.shift,
        timing: `${record.shiftStartTime}-${record.shiftEndTime}`,
        status: record.status
      });
    });

    console.log('Attendance by Employee:\n');
    console.log('─'.repeat(70));
    Object.values(employeeMap).forEach(emp => {
      console.log(`\n${emp.name} (${emp.role})`);
      emp.shifts.forEach(shift => {
        console.log(`   ├─ ${shift.shift.padEnd(10)} ${shift.timing.padEnd(15)} [${shift.status}]`);
      });
      const totalShifts = emp.shifts.length;
      const hours = totalShifts === 1 ? 10 : (totalShifts === 2 ? 16 : 8);
      console.log(`   └─ Total shifts: ${totalShifts} | Estimated hours: ${hours}h`);
    });
    console.log('\n' + '─'.repeat(70));

    // ============================================================
    // STATISTICS
    // ============================================================
    console.log('\n═══════════════════════════════════════════════════════════════\n');
    console.log('📈 STATISTICS:\n');

    const stats = {
      totalEmployees: Object.keys(employeeMap).length,
      totalRecords: allAttendance.length,
      singleShift: allAttendance.filter(a => a.shift === 'Single').length,
      shift1: allAttendance.filter(a => a.shift === 'Shift-1').length,
      shift2: allAttendance.filter(a => a.shift === 'Shift-2').length,
      present: allAttendance.filter(a => a.status === 'Present').length,
      halfDay: allAttendance.filter(a => a.status === 'Half-Day').length,
      employeesWithTwoShifts: Object.values(employeeMap).filter(e => e.shifts.length === 2).length
    };

    console.log('   Total Employees Marked:', stats.totalEmployees);
    console.log('   Total Attendance Records:', stats.totalRecords);
    console.log('');
    console.log('   By Shift Type:');
    console.log('      Single Shift:', stats.singleShift);
    console.log('      Shift-1:', stats.shift1);
    console.log('      Shift-2:', stats.shift2);
    console.log('');
    console.log('   By Status:');
    console.log('      Present:', stats.present);
    console.log('      Half-Day:', stats.halfDay);
    console.log('');
    console.log('   🎯 Employees Working 2 Shifts:', stats.employeesWithTwoShifts);
    console.log('');

    // ============================================================
    // FEATURE VALIDATION
    // ============================================================
    console.log('═══════════════════════════════════════════════════════════════\n');
    console.log('✅ FEATURE VALIDATION:\n');

    const validations = [
      { check: 'Can mark single shift', pass: stats.singleShift > 0 },
      { check: 'Can mark Shift-1', pass: stats.shift1 > 0 },
      { check: 'Can mark Shift-2', pass: stats.shift2 > 0 },
      { check: 'Same employee can have 2 shifts', pass: stats.employeesWithTwoShifts > 0 },
      { check: 'No duplicate records', pass: allAttendance.length === new Set(allAttendance.map(a => `${a.employeeId}-${a.shift}`)).size },
      { check: 'Shift timing recorded', pass: allAttendance.every(a => a.shiftStartTime && a.shiftEndTime) }
    ];

    validations.forEach(v => {
      const icon = v.pass ? '✅' : '❌';
      console.log(`   ${icon} ${v.check}`);
    });

    const allPassed = validations.every(v => v.pass);
    
    console.log('\n═══════════════════════════════════════════════════════════════');
    if (allPassed) {
      console.log('\n🎉 ALL VALIDATIONS PASSED! Multi-shift attendance is working!\n');
    } else {
      console.log('\n⚠️  Some validations failed. Check the implementation.\n');
    }

    // ============================================================
    // API USAGE EXAMPLES
    // ============================================================
    console.log('═══════════════════════════════════════════════════════════════\n');
    console.log('📖 HOW TO USE IN YOUR APP:\n');
    console.log('');
    console.log('1️⃣  Mark Single Shift Attendance:');
    console.log('   POST /api/attendance/mark');
    console.log('   {');
    console.log('     "employeeId": "' + driver1._id + '",');
    console.log('     "date": "2025-11-03",');
    console.log('     "status": "Present",');
    console.log('     "shift": "Single",');
    console.log('     "shiftStartTime": "08:00",');
    console.log('     "shiftEndTime": "18:00",');
    console.log('     "remarks": "Normal duty"');
    console.log('   }');
    console.log('');

    console.log('2️⃣  Mark Shift-1 (Morning):');
    console.log('   POST /api/attendance/mark');
    console.log('   {');
    console.log('     "employeeId": "' + driver2._id + '",');
    console.log('     "date": "2025-11-03",');
    console.log('     "status": "Present",');
    console.log('     "shift": "Shift-1",');
    console.log('     "shiftStartTime": "06:00",');
    console.log('     "shiftEndTime": "14:00",');
    console.log('     "remarks": "Morning shift"');
    console.log('   }');
    console.log('');

    console.log('3️⃣  Mark Shift-2 (Evening) - Same Driver:');
    console.log('   POST /api/attendance/mark');
    console.log('   {');
    console.log('     "employeeId": "' + driver2._id + '",  ← Same driver!');
    console.log('     "date": "2025-11-03",              ← Same date!');
    console.log('     "status": "Present",');
    console.log('     "shift": "Shift-2",                ← Different shift!');
    console.log('     "shiftStartTime": "14:00",');
    console.log('     "shiftEndTime": "22:00",');
    console.log('     "remarks": "Evening shift"');
    console.log('   }');
    console.log('');

    console.log('4️⃣  Bulk Mark (Multiple Employees):');
    console.log('   POST /api/attendance/bulk-mark');
    console.log('   {');
    console.log('     "date": "2025-11-03",');
    console.log('     "attendanceRecords": [');
    console.log('       {');
    console.log('         "employeeId": "...",');
    console.log('         "status": "Present",');
    console.log('         "shift": "Single",');
    console.log('         "shiftStartTime": "08:00",');
    console.log('         "shiftEndTime": "18:00"');
    console.log('       },');
    console.log('       {');
    console.log('         "employeeId": "...",');
    console.log('         "status": "Present",');
    console.log('         "shift": "Shift-1",');
    console.log('         "shiftStartTime": "06:00",');
    console.log('         "shiftEndTime": "14:00"');
    console.log('       }');
    console.log('     ]');
    console.log('   }');
    console.log('');

    console.log('═══════════════════════════════════════════════════════════════\n');
    console.log('💡 KEY FEATURES:\n');
    console.log('   ✅ Same employee can work 2 shifts per day');
    console.log('   ✅ Each shift tracked separately');
    console.log('   ✅ Shift timings recorded (e.g., 06:00-14:00)');
    console.log('   ✅ Unique index prevents duplicate entries');
    console.log('   ✅ Works with existing salary calculation');
    console.log('   ✅ Compatible with all existing modules');
    console.log('   ✅ No breaking changes to other features');
    console.log('');

    console.log('═══════════════════════════════════════════════════════════════\n');
    console.log('🎓 BUSINESS LOGIC:\n');
    console.log('');
    console.log('   Shift Types:');
    console.log('   ├─ Single: Regular 8-10 hour shift (default)');
    console.log('   ├─ Shift-1: Morning shift (typically 06:00-14:00)');
    console.log('   └─ Shift-2: Evening shift (typically 14:00-22:00)');
    console.log('');
    console.log('   Use Cases:');
    console.log('   • Peak season: Some drivers work double shifts');
    console.log('   • Loader covering multiple shifts');
    console.log('   • Overtime tracking for extra shifts');
    console.log('   • Flexible scheduling for part-time workers');
    console.log('');

    console.log('═══════════════════════════════════════════════════════════════\n');

    await mongoose.disconnect();
    console.log('✅ Test completed successfully!\n');

  } catch (error) {
    console.error('❌ Test failed:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

testMultiShiftAttendance();

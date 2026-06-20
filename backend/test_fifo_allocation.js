import mongoose from 'mongoose';
import dotenv from 'dotenv';
import dns from 'dns';

dns.setServers(['8.8.8.8', '1.1.1.1']);
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);

const SalarySlip = mongoose.model('SalarySlip', new mongoose.Schema({}, { strict: false }));
const Driver = mongoose.model('Driver', new mongoose.Schema({}, { strict: false }));
const Attendance = mongoose.model('Attendance', new mongoose.Schema({}, { strict: false }));
const CashCollection = mongoose.model('CashCollection', new mongoose.Schema({}, { strict: false }));

const sanjay = await Driver.findOne({ name: /Sanjay/i });
const empId = sanjay._id;
const empObjId = new mongoose.Types.ObjectId(empId);
const y = 2026;
const m = 6;
const empType = 'Driver';
const amount = 50000;

// Replicate targetSlips fetching and FIFO allocation
const targetSlips = [];
for (let yr = 2025; yr <= y; yr++) {
  const maxM = (yr === y) ? m : 12;
  for (let mnth = 1; mnth <= maxM; mnth++) {
    let slipObj = await SalarySlip.findOne({ employeeId: empObjId, month: mnth, year: yr });
    if (slipObj) {
      targetSlips.push(slipObj);
    } else {
      const startDate = new Date(yr, mnth - 1, 1);
      const endDate = new Date(yr, mnth, 0, 23, 59, 59, 999);
      const hasAttendance = await Attendance.exists({
        employeeId: empObjId,
        date: { $gte: startDate, $lte: endDate }
      });
      const hasCollections = empType === 'Driver'
        ? await CashCollection.exists({ driverId: empObjId, collectionDate: { $gte: startDate, $lte: endDate } })
        : false;
        
      if (hasAttendance || hasCollections) {
        // Mock calculateSingleEmployeeSalarySnapshot structure
        const calculated = { netSalary: mnth === 2 ? 1000 : mnth === 3 ? 36475 : mnth === 4 ? 40720 : 53324 }; // dummy mock
        targetSlips.push({
          month: mnth,
          year: yr,
          netSalary: calculated.netSalary,
          paidAmount: 0,
          isNew: true,
          deductions: { advanceDeduction: 0 }
        });
      }
    }
  }
}

console.log(`Target slips count: ${targetSlips.length}`);
let amountRemaining = amount;
targetSlips.forEach(targetSlip => {
  const advanceAlreadyDeducted = Number(targetSlip.deductions?.advanceDeduction || 0);
  const cashNetDue = Math.max(0, targetSlip.netSalary - advanceAlreadyDeducted);
  const paid = Number(targetSlip.paidAmount || 0);
  const pending = Math.max(0, cashNetDue - paid);

  console.log(`- Slip ${targetSlip.month}/${targetSlip.year} | netSalary: ${targetSlip.netSalary} | paidAmount: ${targetSlip.paidAmount} | cashNetDue: ${cashNetDue} | pending: ${pending}`);

  if (pending > 0 && amountRemaining > 0) {
    const alloc = Math.min(amountRemaining, pending);
    console.log(`  --> Allocating ${alloc} to ${targetSlip.month}/${targetSlip.year}`);
    amountRemaining -= alloc;
  }
});

console.log(`Remaining after allocation: ${amountRemaining}`);
await mongoose.disconnect();
process.exit(0);

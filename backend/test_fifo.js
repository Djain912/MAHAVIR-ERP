import mongoose from 'mongoose';
import dotenv from 'dotenv';
import dns from 'dns';

dns.setServers(['8.8.8.8', '1.1.1.1']);
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);

const SalarySlip = mongoose.model('SalarySlip', new mongoose.Schema({}, { strict: false }));
const Driver = mongoose.model('Driver', new mongoose.Schema({}, { strict: false }));
const Loader = mongoose.model('Loader', new mongoose.Schema({}, { strict: false }));
const Attendance = mongoose.model('Attendance', new mongoose.Schema({}, { strict: false }));
const CashCollection = mongoose.model('CashCollection', new mongoose.Schema({}, { strict: false }));

const sanjay = await Driver.findOne({ name: /Sanjay/i });
const empId = sanjay._id;
console.log('Driver Sanjay ID:', empId);

const empObjId = new mongoose.Types.ObjectId(empId);
const y = 2026;
const m = 6;
const empType = 'Driver';

const targetSlips = [];
for (let yr = 2025; yr <= y; yr++) {
  const maxM = (yr === y) ? m : 12;
  for (let mnth = 1; mnth <= maxM; mnth++) {
    // Find existing slip
    let slipObj = await SalarySlip.findOne({ employeeId: empObjId, month: mnth, year: yr });
    if (slipObj) {
      console.log(`Found saved slip for ${mnth}/${yr}`);
      targetSlips.push(slipObj);
    } else {
      // If no slip, check if they worked
      const startDate = new Date(yr, mnth - 1, 1);
      const endDate = new Date(yr, mnth, 0, 23, 59, 59, 999);
      const hasAttendance = await Attendance.exists({
        employeeId: empObjId,
        date: { $gte: startDate, $lte: endDate }
      });
      const hasCollections = empType === 'Driver'
        ? await CashCollection.exists({ driverId: empObjId, collectionDate: { $gte: startDate, $lte: endDate } })
        : false;
        
      console.log(`Month: ${mnth}/${yr} | hasAttendance: ${hasAttendance} | hasCollections: ${hasCollections}`);
      
      if (hasAttendance || hasCollections) {
        targetSlips.push({ month: mnth, year: yr, isVirtual: true });
      }
    }
  }
}

console.log(`Target slips length: ${targetSlips.length}`);
targetSlips.forEach(s => {
  console.log(`- Month: ${s.month}/${s.year} | Virtual: ${!!s.isVirtual}`);
});

await mongoose.disconnect();
process.exit(0);

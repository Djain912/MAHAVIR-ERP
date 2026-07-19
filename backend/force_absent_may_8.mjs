import mongoose from 'mongoose';
import dotenv from 'dotenv';
import dns from 'node:dns';

dotenv.config();

const configureDnsForSrv = (uri) => {
  if (!uri?.startsWith('mongodb+srv://')) return;
  const configuredServers = (process.env.MONGODB_DNS_SERVERS || '8.8.8.8,1.1.1.1')
    .split(',')
    .map((server) => server.trim())
    .filter(Boolean);
  if (configuredServers.length === 0) return;
  try {
    dns.setServers(configuredServers);
    console.log(`🌐 Using DNS servers for MongoDB SRV: ${configuredServers.join(', ')}`);
  } catch (error) {
    console.warn(`⚠️ Could not set custom DNS servers: ${error.message}`);
  }
};

const MONGODB_URI = process.env.MONGODB_URI;

async function run() {
  configureDnsForSrv(MONGODB_URI);
  console.log('Connecting to database...');
  await mongoose.connect(MONGODB_URI);
  console.log('Connected.');

  const Attendance = mongoose.model('Attendance', new mongoose.Schema({}, { strict: false, collection: 'attendances' }));
  const Driver = mongoose.model('Driver', new mongoose.Schema({}, { strict: false, collection: 'drivers' }));
  const Loader = mongoose.model('Loader', new mongoose.Schema({}, { strict: false, collection: 'loaders' }));

  // Define date boundaries for May 8, 2026 to delete all variations
  const deleteStart = new Date('2026-05-07T18:00:00.000Z');
  const deleteEnd = new Date('2026-05-08T23:59:59.999Z');

  console.log('Cleaning up existing records for May 8th range...');
  const deleteResult = await Attendance.deleteMany({
    date: { $gte: deleteStart, $lte: deleteEnd }
  });
  console.log(`Deleted ${deleteResult.deletedCount} glitched/duplicate records.`);

  // Get all active employees to recreate clean "Absent" records
  const drivers = await Driver.find({ active: true }).lean();
  const loaders = await Loader.find({ active: true }).lean();

  const targetDate = new Date('2026-05-08T00:00:00.000Z');
  const recordsToCreate = [];

  // Recreate Shift-1 for all drivers
  drivers.forEach(driver => {
    recordsToCreate.push({
      employeeId: driver._id,
      employeeType: 'Driver',
      date: targetDate,
      shift: 'Shift-1',
      status: 'Absent',
      remarks: 'Force marked absent',
      isAutoMarked: false
    });
  });

  // Recreate Shift-1 and Shift-2 for loaders
  loaders.forEach(loader => {
    recordsToCreate.push({
      employeeId: loader._id,
      employeeType: 'Loader',
      date: targetDate,
      shift: 'Shift-1',
      status: 'Absent',
      remarks: 'Force marked absent',
      isAutoMarked: false
    });

    if (loader.shiftCount >= 2) {
      recordsToCreate.push({
        employeeId: loader._id,
        employeeType: 'Loader',
        date: targetDate,
        shift: 'Shift-2',
        status: 'Absent',
        remarks: 'Force marked absent',
        isAutoMarked: false
      });
    }
  });

  console.log(`Creating ${recordsToCreate.length} fresh clean Absent records...`);
  await Attendance.insertMany(recordsToCreate);
  console.log('✅ Recreated successfully.');

  await mongoose.disconnect();
}

run().catch(console.error);

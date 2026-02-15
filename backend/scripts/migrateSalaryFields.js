import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/coca-cola-erp';

async function migrate() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  const db = mongoose.connection.db;
  
  // 1) Add salaryType=monthly, monthlySalary, dailyWage to all loaders missing it
  const r1 = await db.collection('loaders').updateMany(
    { salaryType: { $exists: false } },
    { $set: { salaryType: 'monthly', dailyWage: 0 } }
  );
  console.log('Added salaryType to', r1.modifiedCount, 'loaders');

  // 2) Copy salary -> monthlySalary for all loaders
  const loaders = await db.collection('loaders').find({}).toArray();
  for (const l of loaders) {
    await db.collection('loaders').updateOne(
      { _id: l._id },
      { $set: { monthlySalary: l.salary || 0 } }
    );
  }
  console.log('Copied salary to monthlySalary for', loaders.length, 'loaders');

  // 3) Set Loader 3 and 4 as daily wage workers
  await db.collection('loaders').updateOne(
    { name: 'Loader 3' },
    { $set: { salaryType: 'daily', monthlySalary: 0, salary: 0, dailyWage: 300 } }
  );
  await db.collection('loaders').updateOne(
    { name: 'Loader 4' },
    { $set: { salaryType: 'daily', monthlySalary: 0, salary: 0, dailyWage: 250 } }
  );
  console.log('Loader 3 -> daily ₹300, Loader 4 -> daily ₹250');

  // 4) Add dailyWage and commissionPerUnit to all drivers missing it
  const r2 = await db.collection('drivers').updateMany(
    { dailyWage: { $exists: false } },
    { $set: { dailyWage: 0, commissionPerUnit: 0 } }
  );
  console.log('Added dailyWage+commissionPerUnit to', r2.modifiedCount, 'drivers');

  // Verify
  const sample = await db.collection('loaders').find({}).project({ name: 1, salaryType: 1, monthlySalary: 1, dailyWage: 1 }).toArray();
  console.log('\nLoaders after migration:');
  sample.forEach(l => console.log(`  ${l.name}: type=${l.salaryType}, monthly=₹${l.monthlySalary}, daily=₹${l.dailyWage}`));

  const driverSample = await db.collection('drivers').find({}).project({ name: 1, dailyWage: 1, commissionPerUnit: 1 }).limit(5).toArray();
  console.log('\nDrivers (sample):');
  driverSample.forEach(d => console.log(`  ${d.name}: dailyWage=₹${d.dailyWage}, commission=₹${d.commissionPerUnit}`));

  await mongoose.disconnect();
  console.log('\nDone.');
}

migrate().catch(e => { console.error(e); process.exit(1); });

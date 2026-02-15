import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Loader from '../src/models/Loader.js';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/coca-cola-erp';

const sampleLoaders = [
  {
    name: 'Loader 1',
    phone: '9000000001',
    shiftCount: 2,
    salaryType: 'monthly',
    monthlySalary: 8000,
    salary: 8000,
    dailyWage: 0,
    active: true,
    address: 'Ward 1, Gwalior',
    joiningDate: new Date('2025-01-01'),
    remarks: 'Fixed monthly salary loader, 2 shifts'
  },
  {
    name: 'Loader 2',
    phone: '9000000002',
    shiftCount: 2,
    salaryType: 'monthly',
    monthlySalary: 8000,
    salary: 8000,
    dailyWage: 0,
    active: true,
    address: 'Ward 2, Gwalior',
    joiningDate: new Date('2025-01-01'),
    remarks: 'Fixed monthly salary loader, 2 shifts'
  },
  {
    name: 'Loader 3',
    phone: '9000000003',
    shiftCount: 2,
    salaryType: 'daily',
    monthlySalary: 0,
    salary: 0,
    dailyWage: 300,
    active: true,
    address: 'Ward 3, Gwalior',
    joiningDate: new Date('2025-02-01'),
    remarks: 'Daily wage loader, 2 shifts - ₹300/day'
  },
  {
    name: 'Loader 4',
    phone: '9000000004',
    shiftCount: 1,
    salaryType: 'daily',
    monthlySalary: 0,
    salary: 0,
    dailyWage: 250,
    active: true,
    address: 'Ward 4, Gwalior',
    joiningDate: new Date('2025-03-01'),
    remarks: 'Daily wage loader, 1 shift - ₹250/day'
  },
  {
    name: 'Loader 5',
    phone: '9000000005',
    shiftCount: 1,
    salaryType: 'monthly',
    monthlySalary: 5000,
    salary: 5000,
    dailyWage: 0,
    active: true,
    address: 'Ward 5, Gwalior',
    joiningDate: new Date('2025-03-15'),
    remarks: 'Fixed monthly salary loader, 1 shift'
  }
];

async function seedLoaders() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB');

    // Check existing loaders
    const existingCount = await Loader.countDocuments();
    console.log(`Existing loaders: ${existingCount}`);

    if (existingCount > 0) {
      console.log('Loaders already exist. Skipping seed.');
      console.log('To re-seed, run: db.loaders.deleteMany({}) in MongoDB shell first.');
      await mongoose.disconnect();
      return;
    }

    const created = await Loader.insertMany(sampleLoaders);
    console.log(`✓ Seeded ${created.length} loaders:`);
    created.forEach(l => {
      console.log(`  - ${l.name} (${l.shiftCount} shift${l.shiftCount > 1 ? 's' : ''}, ₹${l.salary})`);
    });

    await mongoose.disconnect();
    console.log('Done.');
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
}

seedLoaders();

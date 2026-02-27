/**
 * seed-drivers.js
 * ─────────────────────────────────────────────────────
 * Deletes ALL existing drivers (except Admin/Supervisor
 * roles — those are preserved) and inserts real-world
 * driver data with password = driver@123
 *
 * Run: node seed-drivers.js
 * ─────────────────────────────────────────────────────
 */

import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

const MONGO_URI = 'mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp';

// ── Inline schema (mirrors Driver.js — NO pre-save hook,
//    we pre-hash manually so insertMany works in bulk) ──-
const driverSchema = new mongoose.Schema({
  name:               { type: String, required: true, trim: true },
  phone:              { type: String, required: true, unique: true, trim: true },
  password:           { type: String, required: true, select: false },
  role:               { type: String, enum: ['Admin', 'Supervisor', 'Driver'], default: 'Driver' },
  salary:             { type: Number, default: 12000 },
  dailyWage:          { type: Number, default: 0 },
  commissionPerUnit:  { type: Number, default: 0 },
  commissionSaleSource: { type: String, enum: ['both', 'picklist', 'counter'], default: 'both' },
  active:             { type: Boolean, default: true },
  creditLimit:        { type: Number, default: 0 },
  bottleVariance:     { type: Number, default: 0 },
}, { timestamps: true });

const Driver = mongoose.model('Driver', driverSchema);

// ── Real driver data from image ────────────────────────
// Extra 01-08 get placeholder phones just like loaders.
const driverList = [
  { name: 'Sanjay',        phone: '8850349733' },
  { name: 'Shailesh',      phone: '9821192674' },
  { name: 'Manoj',         phone: '7045667858' },
  { name: 'Musa',          phone: '8779083055' },
  { name: 'Prashant',      phone: '8692096160' },
  { name: 'Choudhary',     phone: '9167612113' },
  { name: 'Sonu Punjab',   phone: '9877052250' },
  { name: 'Sonu Forklift', phone: '9324122809' },
  { name: 'Rajesh',        phone: '9082547057' },
  { name: 'Awdesh',        phone: '9768606344' },
  { name: 'Arun',          phone: '9779632387' },
  { name: 'Imran Khan',    phone: '7420926164' },
  // Extra placeholder slots
  { name: 'Extra 01',      phone: '8800030101' },
  { name: 'Extra 02',      phone: '8800030102' },
  { name: 'Extra 03',      phone: '8800030103' },
  { name: 'Extra 04',      phone: '8800030104' },
  { name: 'Extra 05',      phone: '8800030105' },
  { name: 'Extra 06',      phone: '8800030106' },
  { name: 'Extra 07',      phone: '8800030107' },
  { name: 'Extra 08',      phone: '8800030108' },
];

async function run() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // 1. Show existing state
    const existing = await Driver.find({}, 'name phone role').lean();
    console.log(`\n   Existing drivers in DB: ${existing.length}`);
    existing.forEach((d, i) =>
      console.log(`   ${String(i+1).padStart(2)}. [${d.role}] ${d.name.padEnd(20)} 📞 ${d.phone}`)
    );

    // 2. Delete ONLY Driver-role records (preserve Admin/Supervisor accounts)
    const deleted = await Driver.deleteMany({ role: 'Driver' });
    console.log(`\n🗑️  Deleted ${deleted.deletedCount} existing Driver(s) (Admin/Supervisor preserved)`);

    // 3. Pre-hash password once for all inserts (same salt for speed — safe for seeding)
    const hashedPassword = await bcrypt.hash('driver@123', 10);
    console.log(`🔑 Password hashed: driver@123`);

    // 4. Build documents
    const docs = driverList.map(d => ({
      ...d,
      password:            hashedPassword,
      role:                'Driver',
      salary:              12000,
      dailyWage:           0,
      commissionPerUnit:   0,
      commissionSaleSource:'both',
      active:              true,
      creditLimit:         0,
      bottleVariance:      0,
    }));

    // 5. Insert
    const inserted = await Driver.insertMany(docs, { ordered: false });
    console.log(`\n✅ Inserted ${inserted.length} driver(s):\n`);

    inserted.forEach((d, i) =>
      console.log(`  ${String(i+1).padStart(2)}. ${d.name.padEnd(22)} 📞 ${d.phone}`)
    );

    // 6. Final count incl. preserved admins
    const total = await Driver.countDocuments();
    console.log(`\n  Total drivers in DB now: ${total}`);

  } catch (err) {
    console.error('❌ Error:', err.message);
    if (err.writeErrors) {
      err.writeErrors.forEach(we => console.error('   -', we.errmsg));
    }
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected. Done.');
  }
}

run();

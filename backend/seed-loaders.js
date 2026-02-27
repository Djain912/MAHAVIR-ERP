/**
 * seed-loaders.js
 * ─────────────────────────────────────────────────────
 * Deletes ALL existing loaders and inserts real-world
 * loader data from 1-shift and 2-shift lists.
 *
 * Run: node seed-loaders.js
 * ─────────────────────────────────────────────────────
 */

import mongoose from 'mongoose';

const MONGO_URI = 'mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp';

// ── Inline schema (mirrors Loader.js) ──────────────────
const loaderSchema = new mongoose.Schema({
  name:           { type: String, required: true, trim: true },
  phone:          { type: String, required: true, unique: true, trim: true },
  shiftCount:     { type: Number, enum: [1, 2], default: 1 },
  salaryType:     { type: String, enum: ['monthly', 'daily'], default: 'monthly' },
  monthlySalary:  { type: Number, default: 8000 },
  dailyWage:      { type: Number, default: 0 },
  salary:         { type: Number, default: 8000 },
  sundayWorking:  { type: Boolean, default: true },
  active:         { type: Boolean, default: true },
  address:        { type: String },
  emergencyContact: { type: String },
  joiningDate:    { type: Date, default: Date.now },
  remarks:        { type: String }
}, { timestamps: true });

const Loader = mongoose.model('Loader', loaderSchema);

// ── Real data from images ──────────────────────────────
// shiftCount = 1  →  1st Shift
// shiftCount = 2  →  2nd Shift
// "Extra XX" rows are placeholders — NOT inserted.
// Loaders with no phone get a unique placeholder number.

const shift1Loaders = [
  { name: 'Daya Mama',   phone: '9999900001' }, // no number in list
  { name: 'Parshuram',   phone: '9321547843' },
  { name: 'Kisan',       phone: '9321785112' },
  { name: 'Kamble',      phone: '9323172023' },
  { name: 'Javed',       phone: '9004580266' },
  { name: 'Rokde Mama',  phone: '9999900002' }, // no number in list
  // Extra placeholder slots (1st shift)
  { name: 'Extra 01',    phone: '8800010101' },
  { name: 'Extra 02',    phone: '8800010102' },
  { name: 'Extra 03',    phone: '8800010103' },
  { name: 'Extra 04',    phone: '8800010104' },
  { name: 'Extra 05',    phone: '8800010105' },
  { name: 'Extra 06',    phone: '8800010106' },
  { name: 'Extra 07',    phone: '8800010107' },
  { name: 'Extra 08',    phone: '8800010108' },
  { name: 'Extra 09',    phone: '8800010109' },
  { name: 'Extra 10',    phone: '8800010110' },
  { name: 'Extra 11',    phone: '8800010111' },
  { name: 'Extra 12',    phone: '8800010112' },
  { name: 'Extra 13',    phone: '8800010113' },
  { name: 'Extra 14',    phone: '8800010114' },
];

const shift2Loaders = [
  { name: 'Anwar',              phone: '7379689629' },
  { name: 'Sultan',             phone: '9967302133' },
  { name: 'Chande Alam',        phone: '9565013909' },
  { name: 'Nankau',             phone: '7408816957' },
  { name: 'Jibrail',            phone: '9076010295' },
  { name: 'Sahil',              phone: '7084385237' },
  { name: 'Sufiyan',            phone: '9327865039' },
  { name: 'Gufran',             phone: '7348280377' },
  { name: 'Imran',              phone: '9664605326' },
  { name: 'Fajal',              phone: '9369210260' },
  { name: 'Monish',             phone: '7738906339' },
  { name: 'Mama',               phone: '8356035621' },
  { name: 'Insan Ali (Naku)',   phone: '9565879350' },
  { name: 'Firoj',              phone: '8115074932' },
  { name: 'Sharukh',            phone: '9892472527' },
  { name: 'Samim',              phone: '8433731300' },
  { name: 'Shakil (Mama Bhanja)', phone: '8108985244' },
  { name: 'Mehtab',             phone: '9670816792' },
  { name: 'Sonu Anwar Bhai',    phone: '9324861647' },
  { name: 'Kalu',               phone: '9125761946' },
  { name: 'W',                  phone: '7045985246' },
  { name: 'Aktar',              phone: '9599788363' },
  { name: 'Vakil',              phone: '8795137749' },
  { name: 'Adab',               phone: '9211428905' },
  // Extra placeholder slots (2nd shift)
  { name: 'Extra 01',           phone: '8800020101' },
  { name: 'Extra 02',           phone: '8800020102' },
  { name: 'Extra 03',           phone: '8800020103' },
  { name: 'Extra 04',           phone: '8800020104' },
  { name: 'Extra 05',           phone: '8800020105' },
  { name: 'Extra 06',           phone: '8800020106' },
  { name: 'Extra 07',           phone: '8800020107' },
  { name: 'Extra 08',           phone: '8800020108' },
  { name: 'Extra 09',           phone: '8800020109' },
  { name: 'Extra 10',           phone: '8800020110' },
  { name: 'Extra 11',           phone: '8800020111' },
  { name: 'Extra 12',           phone: '8800020112' },
  { name: 'Extra 13',           phone: '8800020113' },
  { name: 'Extra 14',           phone: '8800020114' },
  { name: 'Extra 15',           phone: '8800020115' },
  { name: 'Extra 16',           phone: '8800020116' },
];

// Build final insert array with all shared defaults
const buildDocs = (list, shiftCount) =>
  list.map(l => ({
    ...l,
    shiftCount,
    salaryType:    'monthly',
    monthlySalary: 8000,
    salary:        8000,
    dailyWage:     0,
    sundayWorking: true,
    active:        true,
  }));

const allLoaders = [
  ...buildDocs(shift1Loaders, 1),
  ...buildDocs(shift2Loaders, 2),
];

// ── Main ───────────────────────────────────────────────
async function run() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // 1. Count + show existing loaders
    const existingCount = await Loader.countDocuments();
    console.log(`   Existing loaders in DB: ${existingCount}`);

    // 2. Delete ALL existing loaders
    const deleted = await Loader.deleteMany({});
    console.log(`🗑️  Deleted ${deleted.deletedCount} existing loader(s)`);

    // 3. Insert real loaders
    const inserted = await Loader.insertMany(allLoaders, { ordered: false });
    console.log(`\n✅ Inserted ${inserted.length} loaders:\n`);

    // 4. Print summary
    console.log('  ── 1st Shift Loaders ──────────────────');
    inserted
      .filter(l => l.shiftCount === 1)
      .forEach((l, i) => console.log(`  ${String(i + 1).padStart(2)}. ${l.name.padEnd(25)} 📞 ${l.phone}`));

    console.log(`\n  ── 2nd Shift Loaders ──────────────────`);
    inserted
      .filter(l => l.shiftCount === 2)
      .forEach((l, i) => console.log(`  ${String(i + 1).padStart(2)}. ${l.name.padEnd(25)} 📞 ${l.phone}`));

    console.log(`\n  Total: ${inserted.length} loaders (${inserted.filter(l=>l.shiftCount===1).length} in 1st shift, ${inserted.filter(l=>l.shiftCount===2).length} in 2nd shift)`);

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

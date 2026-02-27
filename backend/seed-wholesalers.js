/**
 * seed-wholesalers.js
 * ─────────────────────────────────────────────────────
 * 1. Deletes only the old dummy-phone records (9123456XXX)
 * 2. Upserts all real W/S outlet data from the list
 *    (update if name already exists, insert if new)
 * 3. Adds Extra 01–12 placeholder slots
 * 4. Preserves untouched records (DARSHANJAIN, TUSHAR JAIN, Eraya etc.)
 *
 * Run: node seed-wholesalers.js
 * ─────────────────────────────────────────────────────
 */

import mongoose from 'mongoose';

const MONGO_URI = 'mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp';

const wholesalerSchema = new mongoose.Schema({
  name:               { type: String, required: true, trim: true },
  businessName:       { type: String, trim: true },
  phone:              { type: String, required: true, unique: true, trim: true },
  active:             { type: Boolean, default: true },
  creditLimit:        { type: Number, default: 0 },
  outstandingBalance: { type: Number, default: 0 },
  totalCreditBalance: { type: Number, default: 0 },
  notes:              { type: String },
}, { strict: false, timestamps: true });

const Wholesaler = mongoose.model('Wholesaler', wholesalerSchema);

// ── Real data from image ──────────────────────────────
// name        = outlet business name  (shown in bold/blue in image)
// contactName = contact person name
// phone       = number from image; placeholders for blanks
const wholesalers = [
  { name: 'Counter',                       contactName: '',                    phone: '8800040001' },
  { name: 'R S Enterprises',               contactName: 'Sandeep Bhai',        phone: '9004992411' },
  { name: 'Arjun Soda Water',              contactName: 'Arjun',               phone: '9869569430' },
  { name: 'New Shetty',                    contactName: 'Lalman',              phone: '9137132839' },
  { name: 'Kocktail Enterprises',          contactName: 'Shailesh Bhai',       phone: '9867111234' },
  { name: 'Siddhakala',                    contactName: 'Vinit Dist',          phone: '9773293338' },
  { name: 'Dhani Enterprises',             contactName: 'Rajesh Bhai Matunga', phone: '9702402511' },
  { name: 'A G Khan',                      contactName: 'A G Khan Chacha',     phone: '9769436486' },
  { name: 'Chintamani Enterprises',        contactName: 'Vishal',              phone: '9082397526' },
  { name: 'Shree Bhram',                   contactName: 'Jeevan & Ankit',      phone: '9172701286' },
  { name: 'Laxmi Sales',                   contactName: 'Shukla Ji',           phone: '9820254771' },
  { name: 'Shree Enterprises',             contactName: 'Vipul RTO/Villas',    phone: '9821439358' },
  { name: 'JK Enterprises',               contactName: 'Jhangir RTO',         phone: '8454989090' },
  { name: 'Bitwain Chaudhary',             contactName: 'Baledin',             phone: '7045131194' },
  { name: 'Ramesh Enterprises',            contactName: 'Ramesh',              phone: '9920754231' },
  { name: 'Alvi Enterprises',              contactName: '',                    phone: '7977835644' },
  { name: 'Z N Tradelinks',               contactName: 'Javed Bhai',          phone: '9702311483' },
  { name: 'Sabnam',                        contactName: '',                    phone: '8655551182' },
  { name: 'King Coldrink',                 contactName: '',                    phone: '7977917778' },
  { name: 'Amin & Sons',                   contactName: '',                    phone: '9004746882' },
  { name: 'Sania Coldrink',               contactName: 'Arif Bhai',           phone: '9892148834' },
  { name: 'S I Water',                     contactName: '',                    phone: '9022036775' },
  { name: 'Badshah Coldrink',             contactName: '',                    phone: '9320617352' },
  { name: 'Tirupati Enterprises',          contactName: 'Ratnesh Bhai',        phone: '8169759604' },
  { name: 'S P Gupta',                     contactName: 'Bunty',               phone: '8108410513' },
  { name: 'Sarfaraj',                      contactName: 'Sarfaraj',            phone: '9321668625' },
  // Driver Counters
  { name: 'Sanjay Driver Counter',         contactName: 'Sanjay',              phone: '8850349733' },
  { name: 'Shailesh Driver Counter',       contactName: 'Shailesh',            phone: '9821192674' },
  { name: 'Manoj Driver Counter',          contactName: 'Manoj',               phone: '7045667858' },
  { name: 'Musa Driver Counter',           contactName: 'Musa',                phone: '8779083055' },
  { name: 'Prashant Driver Counter',       contactName: 'Prashant',            phone: '8692096160' },
  { name: 'Choudhary Driver Counter',      contactName: 'Choudhary',           phone: '9167612113' },
  { name: 'Sonu Punjab Driver Counter',    contactName: 'Sonu Punjab',         phone: '9877052250' },
  { name: 'Sonu Forklift Driver Counter',  contactName: 'Sonu Forklift',       phone: '9324122809' },
  { name: 'Rajesh Driver Counter',         contactName: 'Rajesh',              phone: '9082547057' },
  { name: 'Awdesh Driver Counter',         contactName: 'Awdesh',              phone: '9768606344' },
  { name: 'Arun Driver Counter',           contactName: 'Arun',                phone: '9779632387' },
  { name: 'Imran Khan Driver Counter',     contactName: 'Imran Khan',          phone: '7420926164' },
  // Extra placeholder slots
  { name: 'Extra 01',                      contactName: '',                    phone: '8800040101' },
  { name: 'Extra 02',                      contactName: '',                    phone: '8800040102' },
  { name: 'Extra 03',                      contactName: '',                    phone: '8800040103' },
  { name: 'Extra 04',                      contactName: '',                    phone: '8800040104' },
  { name: 'Extra 05',                      contactName: '',                    phone: '8800040105' },
  { name: 'Extra 06',                      contactName: '',                    phone: '8800040106' },
  { name: 'Extra 07',                      contactName: '',                    phone: '8800040107' },
  { name: 'Extra 08',                      contactName: '',                    phone: '8800040108' },
  { name: 'Extra 09',                      contactName: '',                    phone: '8800040109' },
  { name: 'Extra 10',                      contactName: '',                    phone: '8800040110' },
  { name: 'Extra 11',                      contactName: '',                    phone: '8800040111' },
  { name: 'Extra 12',                      contactName: '',                    phone: '8800040112' },
];

async function run() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB\n');

    // 1. Delete only dummy-phone sample records
    const dummyDeleted = await Wholesaler.deleteMany({
      phone: { $regex: /^9123456/ }
    });
    console.log(`🗑️  Deleted ${dummyDeleted.deletedCount} dummy sample record(s) (9123456XXX phones)\n`);

    // 2. Upsert all real records — match by name, update phone + contactName, insert if missing
    const ops = wholesalers.map(w => ({
      updateOne: {
        filter: { name: w.name },
        update: {
          $set: {
            name:         w.name,
            businessName: w.name,
            phone:        w.phone,
            ...(w.contactName ? { notes: `Contact: ${w.contactName}` } : {}),
            active:       true,
          }
        },
        upsert: true
      }
    }));

    const result = await Wholesaler.bulkWrite(ops, { ordered: false });
    console.log(`✅ Bulk upsert complete:`);
    console.log(`   Inserted  : ${result.upsertedCount}`);
    console.log(`   Updated   : ${result.modifiedCount}`);
    console.log(`   Matched   : ${result.matchedCount}`);

    // 3. Print final list
    const all = await Wholesaler.find({}, 'name phone notes').sort({ createdAt: 1 }).lean();
    console.log(`\n   Total wholesalers in DB now: ${all.length}\n`);
    all.forEach((w, i) =>
      console.log(`  ${String(i+1).padStart(3)}. ${w.name.padEnd(35)} 📞 ${w.phone}  ${w.notes || ''}`)
    );

  } catch (err) {
    console.error('❌ Error:', err.message);
    if (err.result?.writeErrors) {
      err.result.writeErrors.forEach(we => console.error('   -', we.errmsg));
    }
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected. Done.');
  }
}

run();

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Product from './src/models/Product.js';

dotenv.config();

const TARGET_QTY = 100000;

const rawCodes = [
  'MZM1.2',
  'MZM1750',
  'MZRT135',
  'MMMF135',
  'MMNM135',
  'MZRT150',
  'KO100015',
  'FO100015',
  'KNW115',
  'KNW115NF',
  'LIM100015',
  'SP100015',
  'TU100015',
  'KO2.25',
  'FO2.25',
  'LIM2.25',
  'SP2.25',
  'TU2.25',
  'KOC200/KOC200P',
  'FNO200/FNO200P',
  'LIM200/LIM200P',
  'MMM200P',
  'SPR200/SPR200P',
  'TUP200/TUP200P',
  'KOZ250KZ',
  'FO25028',
  'KNS250_ASSP',
  'SPLM250',
  'LIM25028',
  'MZM250P',
  'MMNM250',
  'MM250_3',
  'PRM25030',
  'PEP250',
  'RZFIZ250',
  'SP25028',
  'SPZ250',
  'CTU25028',
  'TU25028',
  'TUPX250',
  'KNW2.0NF',
  'KOCC300',
  'DKO300',
  'COKEZERO',
  'FNOC300',
  'LIMC300',
  'SPRC300',
  'TUPC300',
  'TUPX300',
  'KOC300/KOC300P',
  'FNO300/FNO300P',
  'KNS300',
  'LIM300/LIM300P',
  'SPR300/SPR300P',
  'TUP300/TUP300P',
  'PRE300',
  'SGAC300',
  'SSWSC30',
  'STW300',
  'MON350',
  'KOC400',
  'KOZ400',
  'SPZ400',
  'TASPP400',
  'KNW500NF',
  'MZM600',
  'KOPT740',
  'FNO740',
  'LIM740',
  'SPR740',
  'TUP740',
  'KNS750',
  'GSW750_12NF',
  'MZM850',
  'CRT',
  'PAILLOT',
  'SHEET'
];

const codes = [...new Set([
  ...rawCodes.map(code => code.trim().toUpperCase()),
  ...rawCodes.flatMap(code => code.split('/').map(part => part.trim().toUpperCase()))
].filter(Boolean))];

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const existing = await Product.find({ code: { $in: codes } })
      .select('code brandFullName quantity')
      .lean();

    const foundCodes = new Set(existing.map(p => (p.code || '').toUpperCase()));
    const missingCodes = codes.filter(code => !foundCodes.has(code));

    const updateResult = await Product.updateMany(
      { code: { $in: codes } },
      { $set: { quantity: TARGET_QTY } }
    );

    const verification = await Product.find({ code: { $in: codes } })
      .select('code brandFullName quantity')
      .sort({ code: 1, brandFullName: 1 })
      .lean();

    const mismatch = verification.filter(item => item.quantity !== TARGET_QTY);

    console.log(`✅ Matched: ${updateResult.matchedCount}`);
    console.log(`✅ Modified: ${updateResult.modifiedCount}`);
    console.log(`✅ Requested code count: ${codes.length}`);
    console.log(`✅ Found code count: ${foundCodes.size}`);
    console.log(`✅ Verification rows: ${verification.length}`);

    if (missingCodes.length) {
      console.log('\n⚠️ Missing codes (not found in DB):');
      missingCodes.forEach(code => console.log(`  - ${code}`));
    }

    if (mismatch.length) {
      console.log('\n❌ Rows not at target quantity:');
      mismatch.forEach(item => console.log(`  - ${item.code} | ${item.brandFullName} | qty=${item.quantity}`));
      process.exit(1);
    }

    console.log('\n📦 Updated rows (sample up to 25):');
    verification.slice(0, 25).forEach(item => {
      console.log(`  - ${item.code} | ${item.brandFullName} | qty=${item.quantity}`);
    });

    console.log('\n🎉 Floor stock update completed successfully.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error updating floor stock quantities:', error);
    process.exit(1);
  }
};

run();
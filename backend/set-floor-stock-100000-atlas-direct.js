import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Product from './src/models/Product.js';

dotenv.config();

const TARGET_QTY = 100000;

const codes = [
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
  'PWR25030',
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

const directAtlasUri = process.env.MONGODB_URI_DIRECT ||
  'mongodb://zootechxai_db_user:RnGF8oggYXsbv89o@ac-dgaeqlt-shard-00-00.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-01.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-02.sb0amk4.mongodb.net:27017/cocacola_erp?authSource=admin&replicaSet=atlas-g0s7ej-shard-0&ssl=true&retryWrites=true&w=majority';

const normalizedCodes = [...new Set([
  ...codes.map(code => code.trim().toUpperCase()),
  ...codes.flatMap(code => code.split('/').map(part => part.trim().toUpperCase()))
])].filter(Boolean);

const run = async () => {
  try {
    await mongoose.connect(directAtlasUri);
    console.log('✅ Connected to MongoDB Atlas via direct host URI');

    const updateResult = await Product.updateMany(
      { code: { $in: normalizedCodes } },
      { $set: { quantity: TARGET_QTY } }
    );

    const existing = await Product.find({ code: { $in: normalizedCodes } })
      .select('code')
      .lean();
    const foundCodes = new Set(existing.map(p => (p.code || '').toUpperCase()));
    const missingCodes = normalizedCodes.filter(code => !foundCodes.has(code));

    console.log(`✅ Matched: ${updateResult.matchedCount}`);
    console.log(`✅ Modified: ${updateResult.modifiedCount}`);
    console.log(`✅ Requested code count: ${normalizedCodes.length}`);
    console.log(`✅ Found in DB: ${foundCodes.size}`);

    if (missingCodes.length) {
      console.warn('⚠️ Missing codes (not present in DB):');
      missingCodes.forEach(code => console.warn(`  - ${code}`));
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error updating floor stock quantities:', error);
    process.exit(1);
  }
};

run();

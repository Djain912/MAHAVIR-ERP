import mongoose from 'mongoose';
import Product from './src/models/Product.js';

const uri = 'mongodb://zootechxai_db_user:RnGF8oggYXsbv89o@ac-dgaeqlt-shard-00-00.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-01.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-02.sb0amk4.mongodb.net:27017/cocacola_erp?authSource=admin&replicaSet=atlas-g0s7ej-shard-0&ssl=true&retryWrites=true&w=majority';
const TARGET_QTY = 100000;
const codes = [
  'SPR200/SPR200P',
  'TUP200/TUP200P',
  'SPR300/SPR300P',
  'TUP300/TUP300P'
];

const run = async () => {
  try {
    await mongoose.connect(uri);
    const result = await Product.updateMany(
      { code: { $in: codes } },
      { $set: { quantity: TARGET_QTY } }
    );

    console.log('Matched:', result.matchedCount);
    console.log('Modified:', result.modifiedCount);

    const updated = await Product.find({ code: { $in: codes } })
      .select('code quantity brandFullName')
      .lean();
    updated.forEach(p => console.log(`${p.code} => ${p.quantity} | ${p.brandFullName}`));

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
};

run();

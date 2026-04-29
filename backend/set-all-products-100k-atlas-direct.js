import mongoose from 'mongoose';
import Product from './src/models/Product.js';

const TARGET_QTY = 100000;

const atlasUri = process.env.MONGODB_URI_DIRECT ||
  'mongodb://zootechxai_db_user:RnGF8oggYXsbv89o@ac-dgaeqlt-shard-00-00.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-01.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-02.sb0amk4.mongodb.net:27017/cocacola_erp?authSource=admin&replicaSet=atlas-g0s7ej-shard-0&ssl=true&retryWrites=true&w=majority';

const run = async () => {
  try {
    await mongoose.connect(atlasUri, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('✅ Connected to MongoDB Atlas');

    const result = await Product.updateMany({}, { $set: { quantity: TARGET_QTY } });
    console.log(`✅ Updated ${result.modifiedCount} product(s) to quantity ${TARGET_QTY}`);

    const total = await Product.countDocuments();
    const atTarget = await Product.countDocuments({ quantity: TARGET_QTY });
    console.log(`📊 Total products: ${total}`);
    console.log(`📊 Products with ${TARGET_QTY}: ${atTarget}`);

    if (total !== atTarget) {
      console.warn('⚠️ Some products still do not have the target quantity.');
      const remaining = await Product.find({ quantity: { $ne: TARGET_QTY } })
        .select('code brandFullName quantity')
        .lean();
      remaining.forEach(p => console.log(`  - ${p.code || '[no code]'} | ${p.brandFullName || '[no name]'} | ${p.quantity}`));
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error updating all products:', error);
    process.exit(1);
  }
};

run();

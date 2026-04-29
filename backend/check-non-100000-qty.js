import mongoose from 'mongoose';
import Product from './src/models/Product.js';

const uri = 'mongodb://zootechxai_db_user:RnGF8oggYXsbv89o@ac-dgaeqlt-shard-00-00.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-01.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-02.sb0amk4.mongodb.net:27017/cocacola_erp?authSource=admin&replicaSet=atlas-g0s7ej-shard-0&ssl=true&retryWrites=true&w=majority';

const run = async () => {
  try {
    await mongoose.connect(uri);
    const products = await Product.find({ quantity: { $ne: 100000 } })
      .select('code brandFullName quantity')
      .sort({ code: 1 })
      .lean();
    console.log('count', products.length);
    products.forEach(p => console.log(p.code, p.quantity, p.brandFullName));
    await mongoose.disconnect();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
};

run();

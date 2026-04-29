import mongoose from 'mongoose';
import Product from './src/models/Product.js';

const uri = 'mongodb://zootechxai_db_user:RnGF8oggYXsbv89o@ac-dgaeqlt-shard-00-00.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-01.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-02.sb0amk4.mongodb.net:27017/cocacola_erp?authSource=admin&replicaSet=atlas-g0s7ej-shard-0&ssl=true&retryWrites=true&w=majority';

const codes = ['KOC200','KOC200P','FNO200','FNO200P','LIM200','LIM200P','SPR200','SPR200P','TUP200','TUP200P','KOC300','KOC300P','FNO300','FNO300P','LIM300','LIM300P','SPR300','SPR300P','TUP300','TUP300P'];
const names = [
  '200ML RGB Coca Cola RS. 10 (Pack of 24)',
  '200ML RGB Fanta RS. 10 (Pack of 24)',
  '200ML RGB Limca RS. 10 (Pack of 24)',
  '200ML RGB Sprite RS. 10 (Pack of 24)',
  '200ML RGB Thumps Up RS. 10 (Pack of 24)',
  '300ML RGB Coca Cola RS. 25 (Pack of 24)',
  '300ML RGB Fanta RS. 25 (Pack of 24)',
  '300ML RGB Limca RS. 25 (Pack of 24)',
  '300ML RGB Sprite RS. 25 (Pack of 24)',
  '300ML RGB Thumps Up RS. 25 (Pack of 24)'
];

const run = async () => {
  try {
    await mongoose.connect(uri);
    console.log('connected');
    const byCode = await Product.find({ code: { $in: codes } }).select('code brandFullName quantity').lean();
    console.log('by code', byCode.length);
    byCode.forEach(p => console.log(p.code, p.quantity, p.brandFullName));
    const byName = await Product.find({ brandFullName: { $in: names } }).select('code brandFullName quantity').lean();
    console.log('by name', byName.length);
    byName.forEach(p => console.log(p.code, p.quantity, p.brandFullName));
    await mongoose.disconnect();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
};

run();

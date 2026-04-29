import mongoose from 'mongoose';
import Product from './src/models/Product.js';

const uri = 'mongodb://zootechxai_db_user:RnGF8oggYXsbv89o@ac-dgaeqlt-shard-00-00.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-01.sb0amk4.mongodb.net:27017,ac-dgaeqlt-shard-00-02.sb0amk4.mongodb.net:27017/cocacola_erp?authSource=admin&replicaSet=atlas-g0s7ej-shard-0&ssl=true&retryWrites=true&w=majority';
const TARGET_QTY = 100000;

const products = [
  {
    code: 'KOC200',
    brandFullName: '200ML RGB Coca Cola RS. 10 (Pack of 24)',
    ml: '200ML',
    type: 'RGB',
    brand: 'Coca Cola',
    purchaseRate: 150,
    mrp: 'RS. 10',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'KOC200P',
    brandFullName: '200ML RGB Coca Cola RS. 10 (Pack of 24)',
    ml: '200ML',
    type: 'RGB',
    brand: 'Coca Cola',
    purchaseRate: 150,
    mrp: 'RS. 10',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'FNO200',
    brandFullName: '200ML RGB Fanta RS. 10 (Pack of 24)',
    ml: '200ML',
    type: 'RGB',
    brand: 'Fanta',
    purchaseRate: 150,
    mrp: 'RS. 10',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'FNO200P',
    brandFullName: '200ML RGB Fanta RS. 10 (Pack of 24)',
    ml: '200ML',
    type: 'RGB',
    brand: 'Fanta',
    purchaseRate: 150,
    mrp: 'RS. 10',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'LIM200',
    brandFullName: '200ML RGB Limca RS. 10 (Pack of 24)',
    ml: '200ML',
    type: 'RGB',
    brand: 'Limca',
    purchaseRate: 150,
    mrp: 'RS. 10',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'LIM200P',
    brandFullName: '200ML RGB Limca RS. 10 (Pack of 24)',
    ml: '200ML',
    type: 'RGB',
    brand: 'Limca',
    purchaseRate: 150,
    mrp: 'RS. 10',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'SPR200',
    brandFullName: '200ML RGB Sprite RS. 10 (Pack of 24)',
    ml: '200ML',
    type: 'RGB',
    brand: 'Sprite',
    purchaseRate: 150,
    mrp: 'RS. 10',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'SPR200P',
    brandFullName: '200ML RGB Sprite RS. 10 (Pack of 24)',
    ml: '200ML',
    type: 'RGB',
    brand: 'Sprite',
    purchaseRate: 150,
    mrp: 'RS. 10',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'TUP200',
    brandFullName: '200ML RGB Thumps Up RS. 10 (Pack of 24)',
    ml: '200ML',
    type: 'RGB',
    brand: 'Thumps Up',
    purchaseRate: 150,
    mrp: 'RS. 10',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'TUP200P',
    brandFullName: '200ML RGB Thumps Up RS. 10 (Pack of 24)',
    ml: '200ML',
    type: 'RGB',
    brand: 'Thumps Up',
    purchaseRate: 150,
    mrp: 'RS. 10',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'KOC300',
    brandFullName: '300ML RGB Coca Cola RS. 25 (Pack of 24)',
    ml: '300ML',
    type: 'RGB',
    brand: 'Coca Cola',
    purchaseRate: 380,
    mrp: 'RS. 25',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'KOC300P',
    brandFullName: '300ML RGB Coca Cola RS. 25 (Pack of 24)',
    ml: '300ML',
    type: 'RGB',
    brand: 'Coca Cola',
    purchaseRate: 380,
    mrp: 'RS. 25',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'FNO300',
    brandFullName: '300ML RGB Fanta RS. 25 (Pack of 24)',
    ml: '300ML',
    type: 'RGB',
    brand: 'Fanta',
    purchaseRate: 380,
    mrp: 'RS. 25',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'FNO300P',
    brandFullName: '300ML RGB Fanta RS. 25 (Pack of 24)',
    ml: '300ML',
    type: 'RGB',
    brand: 'Fanta',
    purchaseRate: 380,
    mrp: 'RS. 25',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'LIM300',
    brandFullName: '300ML RGB Limca RS. 25 (Pack of 24)',
    ml: '300ML',
    type: 'RGB',
    brand: 'Limca',
    purchaseRate: 380,
    mrp: 'RS. 25',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'LIM300P',
    brandFullName: '300ML RGB Limca RS. 25 (Pack of 24)',
    ml: '300ML',
    type: 'RGB',
    brand: 'Limca',
    purchaseRate: 380,
    mrp: 'RS. 25',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'SPR300',
    brandFullName: '300ML RGB Sprite RS. 25 (Pack of 24)',
    ml: '300ML',
    type: 'RGB',
    brand: 'Sprite',
    purchaseRate: 380,
    mrp: 'RS. 25',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'SPR300P',
    brandFullName: '300ML RGB Sprite RS. 25 (Pack of 24)',
    ml: '300ML',
    type: 'RGB',
    brand: 'Sprite',
    purchaseRate: 380,
    mrp: 'RS. 25',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'TUP300',
    brandFullName: '300ML RGB Thumps Up RS. 25 (Pack of 24)',
    ml: '300ML',
    type: 'RGB',
    brand: 'Thumps Up',
    purchaseRate: 380,
    mrp: 'RS. 25',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  },
  {
    code: 'TUP300P',
    brandFullName: '300ML RGB Thumps Up RS. 25 (Pack of 24)',
    ml: '300ML',
    type: 'RGB',
    brand: 'Thumps Up',
    purchaseRate: 380,
    mrp: 'RS. 25',
    packSize: '(Pack of 24)',
    gstRate: 40,
    hsnCode: '22021010'
  }
];

const run = async () => {
  try {
    await mongoose.connect(uri);
    const results = [];

    for (const product of products) {
      const update = await Product.findOneAndUpdate(
        { code: product.code },
        {
          $set: {
            ...product,
            quantity: TARGET_QTY,
            active: true
          }
        },
        { upsert: true, new: true }
      );
      results.push({ code: product.code, id: update._id.toString() });
    }

    console.log(`✅ Upserted ${results.length} missing/required products with quantity ${TARGET_QTY}.`);
    results.forEach(r => console.log(`  - ${r.code}`));
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error upserting missing products:', err);
    process.exit(1);
  }
};

run();

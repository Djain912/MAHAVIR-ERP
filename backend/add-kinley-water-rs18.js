import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

const productSchema = new mongoose.Schema({
  name: String,
  size: String,
  pricePerUnit: Number,
  headBrand: String,
  serialNumber: Number,
  srNo: Number,
  brandName: String,
  subSrNo: Number,
  code: { type: String, uppercase: true, trim: true },
  brandFullName: String,
  ml: String,
  type: String,
  brand: String,
  mrp: String,
  packSize: String,
  purchaseRate: Number,
  hsnCode: String,
  gstRate: Number,
  quantity: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const Product = mongoose.model('Product', productSchema);

async function addKinleyWater() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Check if Kinley Water RS. 18 already exists
    const existing = await Product.findOne({
      code: 'KNW115',
      mrp: 'RS. 18'
    });

    if (existing) {
      console.log('⏭️  Product already exists:');
      console.log(`   Code: ${existing.code}`);
      console.log(`   Brand: ${existing.brand}`);
      console.log(`   MRP: ${existing.mrp}`);
      console.log('\n✅ No action needed!');
      process.exit(0);
    }

    // Add the missing Kinley Water RS. 18
    const newProduct = {
      name: 'Kinley Water',
      size: '1L',
      pricePerUnit: 130,
      headBrand: 'Kinley',
      serialNumber: 581,
      srNo: 8,
      brandName: 'Kinley',
      subSrNo: 41,
      code: 'KNW115',
      brandFullName: '1L PET Kinley Water (Regular) RS. 18 (Pack of 15)',
      ml: '1L',
      type: 'PET',
      brand: 'Kinley Water',
      mrp: 'RS. 18',
      packSize: '(Pack of 15)',
      purchaseRate: 130,
      hsnCode: '22011010',
      gstRate: 5,
      quantity: 0,
      active: true
    };

    await Product.create(newProduct);

    console.log('✅ Successfully added:');
    console.log(`   Code: KNW115`);
    console.log(`   Brand: Kinley Water`);
    console.log(`   MRP: RS. 18`);
    console.log(`   Purchase Rate: ₹130`);
    
    console.log('\n📊 Now there are TWO products with code KNW115:');
    const bothProducts = await Product.find({ code: 'KNW115' }).sort({ mrp: 1 });
    bothProducts.forEach((p, i) => {
      console.log(`   ${i + 1}. ${p.brand} - ${p.mrp}`);
    });

    console.log('\n✅ Product added successfully!');
    console.log('⚠️  Next step: Update picklist extraction logic to match by code + MRP');
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

addKinleyWater();

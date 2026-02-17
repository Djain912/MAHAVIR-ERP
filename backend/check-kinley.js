import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const productSchema = new mongoose.Schema({}, { strict: false });
const Product = mongoose.model('Product', productSchema);

async function checkProducts() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  const products = await Product.find({
    code: { $in: ['KNW115', 'KNW115NF'] }
  }).select('code brand mrp brandFullName');
  
  console.log('Found products:');
  products.forEach(p => {
    console.log(`\nCode: ${p.code}`);
    console.log(`Brand: ${p.brand}`);
    console.log(`MRP: ${p.mrp}`);
    console.log(`Full Name: ${p.brandFullName}`);
  });
  
  process.exit(0);
}

checkProducts();

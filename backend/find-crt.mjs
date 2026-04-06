import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const productSchema = new mongoose.Schema({
  name: String,
  brandFullName: String,
  quantity: Number,
}, { collection: 'products' });

const Product = mongoose.model('Product', productSchema);

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('🔍 Searching for CRT products...\n');
    
    const products = await Product.find({
      $or: [
        { name: /crate/i },
        { brandFullName: /crate/i },
        { name: 'CRT' }
      ]
    }).select('name brandFullName quantity').limit(10);

    if (products.length > 0) {
      console.log('Found products:');
      products.forEach((p, i) => {
        console.log(`${i + 1}. Name: ${p.name || 'N/A'} | Brand: ${p.brandFullName || 'N/A'} | Qty: ${p.quantity}`);
      });
    } else {
      console.log('No CRT/Crate products found');
    }
    
    await mongoose.connection.close();
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
})();

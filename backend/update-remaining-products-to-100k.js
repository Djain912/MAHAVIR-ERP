const mongoose = require('mongoose');
require('dotenv').config();

// Direct Atlas URI (bypassing SRV issues)
const atlasUri = 'mongodb://mahavirerpmongo:mahavirerpmongo@cluster0-shard-00-00.3v1pq.mongodb.net:27017,cluster0-shard-00-01.3v1pq.mongodb.net:27017,cluster0-shard-00-02.3v1pq.mongodb.net:27017/mahavir-erp?ssl=true&replicaSet=atlas-13q9qj-shard-0&authSource=admin&retryWrites=true&w=majority';

const ProductSchema = new mongoose.Schema({
  code: String,
  brandFullName: String,
  quantity: Number,
  // other fields...
});

const Product = mongoose.model('Product', ProductSchema);

async function updateRemainingProducts() {
  try {
    await mongoose.connect(atlasUri);
    console.log('Connected to MongoDB Atlas');

    const codesToUpdate = [
      'MZRT150',
      'KNW115NF',
      'MZM250P',
      'MMNF250',
      'MM250_3',
      'PEP250',
      'RZFIZ250',
      'SP25028',
      'TU25028',
      'KNS300',
      'KOC400',
      'KNW500NF',
      'MZM600',
      'KOPT740',
      'FNO740',
      'LIM740',
      'SPR740',
      'TUP740',
      'RGB BOTTELS'
    ];

    const result = await Product.updateMany(
      { code: { $in: codesToUpdate } },
      { $set: { quantity: 100000 } }
    );

    console.log(`Updated ${result.modifiedCount} products to quantity 100000`);

    // Verify the updates
    const updatedProducts = await Product.find({ code: { $in: codesToUpdate } }, 'code quantity');
    console.log('Verification:');
    updatedProducts.forEach(product => {
      console.log(`${product.code}: ${product.quantity}`);
    });

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
}

updateRemainingProducts();
    const updatedProducts = await Product.find({ code: { $in: codesToUpdate } }, 'code quantity');
    console.log('Verification:');
    updatedProducts.forEach(product => {
      console.log(`${product.code}: ${product.quantity}`);
    });

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
}

updateRemainingProducts();
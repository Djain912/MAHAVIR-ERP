import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// Import models
import CashCollection from './src/models/CashCollection.js';
import CashManagement from './src/models/CashManagement.js';

async function directUpdateVariance() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('📦 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected\n');

    // Update CashCollection
    console.log('📝 Updating CashCollection...');
    const collection = await CashCollection.findByIdAndUpdate(
      '69b166ce80b84d72fe362507',
      { 
        variance: -5.73,
        totalBillCancelAmount: 0
      },
      { new: true }
    );
    console.log(`✅ CashCollection updated: variance = ₹${collection.variance}`);

    // Update CashManagement
    console.log('\n📝 Updating CashManagement...');
    const cashMgmt = await CashManagement.findOneAndUpdate(
      { collectionId: '69b166ce80b84d72fe362507' },
      { 
        variance: -5.73,
        expectedAmount: 78052.27
      },
      { new: true }
    );
    
    if (cashMgmt) {
      console.log(`✅ CashManagement updated: variance = ₹${cashMgmt.variance}`);
    } else {
      console.log('ℹ️  No CashManagement entry found');
    }

    console.log('\n✨ SUCCESS!');
    console.log('📊 Variance is now set to ₹5.73 (Short) across all tables');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

directUpdateVariance();

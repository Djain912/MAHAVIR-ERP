/**
 * Reset stock flags for testing
 * Run this to reset stockReduced flags on picklists and counter sales
 * so you can test the finalize flow from scratch
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';

async function resetStockFlags() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    
    const PickListExtracted = mongoose.model('PickListExtracted', new mongoose.Schema({}, { strict: false }), 'picklistextracteds');
    const CounterSaleOrder = mongoose.model('CounterSaleOrder', new mongoose.Schema({}, { strict: false }), 'countersaleorders');
    const DriverLoad = mongoose.model('DriverLoad', new mongoose.Schema({}, { strict: false }), 'driverloads');
    
    // Reset picklist stock flags
    const picklistResult = await PickListExtracted.updateMany(
      { stockReduced: true },
      { 
        $set: { 
          stockReduced: false,
          stockReducedAt: null
        }
      }
    );
    console.log(`📋 Reset stockReduced for ${picklistResult.modifiedCount} picklists`);
    
    // Reset counter sale order stock flags  
    const counterSaleResult = await CounterSaleOrder.updateMany(
      { stockDeducted: true },
      {
        $set: {
          stockDeducted: false,
          stockDeductedAt: null
        }
      }
    );
    console.log(`🛒 Reset stockDeducted for ${counterSaleResult.modifiedCount} counter sale orders`);
    
    // Reset picklist assignment status
    const picklistAssignmentResult = await PickListExtracted.updateMany(
      { status: 'Assigned' },
      {
        $set: {
          status: 'pending',
          assignedDriver: null,
          assignedDriverName: null,
          assignedAt: null
        }
      }
    );
    console.log(`📋 Reset assignment status for ${picklistAssignmentResult.modifiedCount} picklists`);
    
    // Reset counter sale order delivery status
    const counterSaleAssignmentResult = await CounterSaleOrder.updateMany(
      { deliveryStatus: { $in: ['Assigned', 'Pending'] } },
      {
        $set: {
          deliveryStatus: 'NotAssigned',
          assignedDriver: null,
          assignedDriverName: null,
          assignedAt: null,
          driverLoadId: null
        }
      }
    );
    console.log(`🛒 Reset deliveryStatus for ${counterSaleAssignmentResult.modifiedCount} counter sale orders`);
    
    // Delete all draft and assigned loads for fresh testing
    const loadResult = await DriverLoad.deleteMany({
      status: { $in: ['Draft', 'Assigned'] }
    });
    console.log(`🚚 Deleted ${loadResult.deletedCount} draft/assigned loads`);
    
    console.log('\n✅ All stock flags reset! You can now test the finalize flow.');
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.disconnect();
  }
}

resetStockFlags();

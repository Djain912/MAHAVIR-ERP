import mongoose from 'mongoose';
import CounterSaleOrder from './src/models/CounterSaleOrder.js';
import PickListExtracted from './src/models/PickListExtracted.js';

const MONGODB_URI = 'mongodb://localhost:27017/cashcollection';

async function resetAssignments() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Reset all counter sale orders to Unassigned
    const counterSaleResult = await CounterSaleOrder.updateMany(
      {},
      {
        $unset: {
          assignedDriver: "",
          assignedDriverName: "",
          assignedAt: "",
          driverLoadId: ""
        },
        $set: {
          deliveryStatus: 'Pending'
        }
      }
    );

    console.log(`\n✅ Reset ${counterSaleResult.modifiedCount} counter sale orders to Unassigned`);

    // Reset all picklists to Confirmed (not Assigned)
    const picklistResult = await PickListExtracted.updateMany(
      { status: 'Assigned' },
      {
        $unset: {
          assignedDriver: "",
          assignedDriverName: "",
          assignedAt: "",
          assignedBy: "",
          driverLoadId: ""
        },
        $set: {
          status: 'confirmed'
        }
      }
    );

    console.log(`✅ Reset ${picklistResult.modifiedCount} picklists to Confirmed (not Assigned)`);

    console.log('\n✅ All assignments reset successfully!');

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ Connection closed');
  }
}

resetAssignments();

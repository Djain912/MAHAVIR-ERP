import mongoose from 'mongoose';
import DriverLoad from './src/models/DriverLoad.js';
import CounterSaleOrder from './src/models/CounterSaleOrder.js';
import Product from './src/models/Product.js';

const MONGODB_URI = 'mongodb://localhost:27017/cashcollection';

async function checkLoadStock() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const loadId = '6943a41597438917dd706576';
    const load = await DriverLoad.findById(loadId);

    if (!load) {
      console.log('❌ Load not found');
      return;
    }

    console.log('\n=== DRIVER LOAD STOCK CHECK ===');
    console.log('Load ID:', loadId);
    console.log('Driver:', load.driverName);
    console.log('Status:', load.status);

    // Check picklist items
    if (load.pickListItems && load.pickListItems.length > 0) {
      console.log('\n--- PICKLIST ITEMS ---');
      for (const item of load.pickListItems) {
        const product = await Product.findOne({
          $or: [
            { code: item.itemCode },
            { code: item.productCode },
            { code: { $regex: `^${item.itemCode}/`, $options: 'i' } }
          ]
        });

        const needed = item.sellQty || 0;
        const available = product ? product.quantity : 0;
        const status = available >= needed ? '✅' : '❌';

        console.log(`${status} ${item.itemName}`);
        console.log(`   Code: ${item.itemCode}, Need: ${needed}, Available: ${available}`);
      }
    }

    // Check counter sale orders
    if (load.counterSaleOrders && load.counterSaleOrders.length > 0) {
      console.log('\n--- COUNTER SALE ITEMS ---');
      for (const orderRef of load.counterSaleOrders) {
        const order = await CounterSaleOrder.findById(orderRef.orderId);
        if (order && order.items) {
          console.log(`\nOrder: ${order.orderNumber}`);
          for (const item of order.items) {
            const product = await Product.findOne({
              $or: [
                { code: item.productCode },
                { code: item.productName },
                { code: { $regex: `^${item.productCode}/`, $options: 'i' } }
              ]
            });

            const needed = item.quantity || 0;
            const available = product ? product.quantity : 0;
            const status = available >= needed ? '✅' : '❌';

            console.log(`  ${status} ${item.productName}`);
            console.log(`     Code: ${item.productCode}, Need: ${needed}, Available: ${available}`);
          }
        }
      }
    }

    // Check manual products
    if (load.manualProducts && load.manualProducts.length > 0) {
      console.log('\n--- MANUAL PRODUCTS ---');
      for (const item of load.manualProducts) {
        const product = await Product.findOne({
          $or: [
            { code: item.productCode },
            { code: item.productName },
            { code: { $regex: `^${item.productCode}/`, $options: 'i' } }
          ]
        });

        const needed = item.quantity || 0;
        const available = product ? product.quantity : 0;
        const status = available >= needed ? '✅' : '❌';

        console.log(`${status} ${item.productName}`);
        console.log(`   Code: ${item.productCode}, Need: ${needed}, Available: ${available}`);
      }
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ Connection closed');
  }
}

checkLoadStock();

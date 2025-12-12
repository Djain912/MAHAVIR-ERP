import mongoose from 'mongoose';
import DriverLoad from './src/models/DriverLoad.js';
import CounterSale from './src/models/CounterSale.js';
import CounterSaleOrder from './src/models/CounterSaleOrder.js';
import dotenv from 'dotenv';

dotenv.config();

const updateCounterSaleCodes = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Code mapping: incorrect -> correct
    const codeMapping = {
      'FA300': 'FNO300/FNO300P',    // Fanta 300ml
      'LM300': 'LIM300/LIM300P',    // Limca 300ml
      'SP600': 'SPZ400',            // Sprite (closest to 600ml)
      'CC1500': 'KOPT740'           // Coca Cola (closest to 1.5L)
    };

    console.log('\n🔄 Code Mapping:');
    Object.entries(codeMapping).forEach(([old, newCode]) => {
      console.log(`  ${old} → ${newCode}`);
    });

    // Update in DriverLoad counterSales
    console.log('\n📦 Updating DriverLoad counter sales...');
    const driverLoads = await DriverLoad.find({
      'counterSales.0': { $exists: true }
    });

    let loadsUpdated = 0;
    let itemsUpdated = 0;

    for (const load of driverLoads) {
      let loadModified = false;
      
      for (const sale of load.counterSales) {
        for (const item of sale.items) {
          if (codeMapping[item.itemCode]) {
            console.log(`  Load ${load.loadNumber}: ${item.itemCode} → ${codeMapping[item.itemCode]}`);
            item.itemCode = codeMapping[item.itemCode];
            itemsUpdated++;
            loadModified = true;
          }
        }
      }

      if (loadModified) {
        await load.save();
        loadsUpdated++;
      }
    }

    console.log(`\n✅ Updated ${itemsUpdated} items in ${loadsUpdated} driver loads`);

    // Update standalone CounterSale documents
    console.log('\n📋 Updating CounterSale documents...');
    const counterSales = await CounterSale.find({});

    let salesUpdated = 0;
    let salesItemsUpdated = 0;

    for (const sale of counterSales) {
      let saleModified = false;
      
      for (const item of sale.items) {
        if (codeMapping[item.itemCode]) {
          console.log(`  Sale ${sale.billNumber}: ${item.itemCode} → ${codeMapping[item.itemCode]}`);
          item.itemCode = codeMapping[item.itemCode];
          salesItemsUpdated++;
          saleModified = true;
        }
      }

      if (saleModified) {
        await sale.save();
        salesUpdated++;
      }
    }

    console.log(`\n✅ Updated ${salesItemsUpdated} items in ${salesUpdated} counter sales`);

    // Update CounterSaleOrder documents
    console.log('\n📝 Updating CounterSaleOrder documents...');
    const counterSaleOrders = await CounterSaleOrder.find({});

    let ordersUpdated = 0;
    let orderItemsUpdated = 0;

    for (const order of counterSaleOrders) {
      let orderModified = false;
      
      for (const item of order.items) {
        if (codeMapping[item.productCode]) {
          console.log(`  Order ${order.orderNumber}: ${item.productCode} → ${codeMapping[item.productCode]}`);
          item.productCode = codeMapping[item.productCode];
          orderItemsUpdated++;
          orderModified = true;
        }
      }

      if (orderModified) {
        await order.save();
        ordersUpdated++;
      }
    }

    console.log(`\n✅ Updated ${orderItemsUpdated} items in ${ordersUpdated} counter sale orders`);

    // Update DriverLoad counterSaleOrders embedded items
    console.log('\n📦 Updating DriverLoad counterSaleOrders...');
    const allLoads = await DriverLoad.find({
      'counterSaleOrders.0': { $exists: true }
    });

    let loadOrdersUpdated = 0;
    let loadOrderItemsUpdated = 0;

    for (const load of allLoads) {
      let loadModified = false;
      
      for (const order of load.counterSaleOrders) {
        for (const item of order.items) {
          if (codeMapping[item.productCode]) {
            console.log(`  Load ${load.loadNumber}, Order ${order.orderNumber}: ${item.productCode} → ${codeMapping[item.productCode]}`);
            item.productCode = codeMapping[item.productCode];
            loadOrderItemsUpdated++;
            loadModified = true;
          }
        }
      }

      if (loadModified) {
        await load.save();
        loadOrdersUpdated++;
      }
    }

    console.log(`\n✅ Updated ${loadOrderItemsUpdated} items in ${loadOrdersUpdated} driver load orders`);

    console.log('\n✅ All counter sale codes updated successfully!');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

updateCounterSaleCodes();

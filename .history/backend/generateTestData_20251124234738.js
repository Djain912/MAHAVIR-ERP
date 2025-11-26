/**
 * Generate Test Data for Driver Collection Segregation
 * Creates 3 test scenarios with different payment types
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Driver from './src/models/Driver.js';
import Retailer from './src/models/Retailer.js';
import Product from './src/models/Product.js';
import DriverDispatch from './src/models/DriverDispatch.js';
import CashCollection from './src/models/CashCollection.js';

dotenv.config();

const generateTestData = async () => {
  try {
    console.log('🚀 Starting test data generation...');
    
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Fetch existing data
    const drivers = await Driver.find().limit(3);
    const retailers = await Retailer.find().limit(10);
    const products = await Product.find().limit(20);

    if (drivers.length === 0 || retailers.length === 0 || products.length === 0) {
      throw new Error('Not enough data! Need at least 3 drivers, 10 retailers, and 20 products');
    }

    console.log(`✅ Found ${drivers.length} drivers, ${retailers.length} retailers, ${products.length} products`);
    
    // Debug: Check product prices
    console.log('\n🔍 Product Prices Check:');
    console.log(`   Product 1: ${products[0].brandName} - MRP: ${products[0].mrp || 'N/A'}`);
    console.log(`   Product 2: ${products[1].brandName} - MRP: ${products[1].mrp || 'N/A'}`);

    // ============================================
    // TEST SCENARIO 1: Simple Collection (Cash + Cheque)
    // ============================================
    console.log('\n📋 Creating Test Scenario 1: Simple Collection with Cash + Cheque');
    
    // Calculate stock value (50 units of product 1 + 30 units of product 2)
    // Using fallback prices if MRP is not available (strip "RS." prefix if present)
    const product1Price = parseFloat((products[0].mrp || products[0].pricePerUnit || '20').toString().replace(/RS\.\s*/i, ''));
    const product2Price = parseFloat((products[1].mrp || products[1].pricePerUnit || '30').toString().replace(/RS\.\s*/i, ''));
    const dispatch1StockValue = (50 * product1Price) + (30 * product2Price);
    console.log(`   Using prices: Product1=₹${product1Price}, Product2=₹${product2Price}`);
    
    const dispatch1 = new DriverDispatch({
      driverId: drivers[0]._id,
      date: new Date('2025-11-03'),
      totalStockValue: dispatch1StockValue,
      totalCashValue: dispatch1StockValue,
      status: 'Active'
    });
    await dispatch1.save();
    console.log(`✅ Dispatch 1 created: ${dispatch1._id} - Stock Value: ₹${dispatch1StockValue}`);

    const collection1 = new CashCollection({
      driverId: drivers[0]._id,
      dispatchId: dispatch1._id,
      collectionDate: new Date('2025-11-03T18:00:00'),
      expectedCash: dispatch1.totalStockValue,
      denominations: [
        { noteValue: 500, noteCount: 20, totalValue: 10000 },
        { noteValue: 200, noteCount: 15, totalValue: 3000 },
        { noteValue: 100, noteCount: 10, totalValue: 1000 }
      ],
      coins: 250,
      totalCashCollected: 14250,
      totalChequeReceived: 5000,
      chequeNumber: 'CHQ001122',
      bankName: 'State Bank of India',
      chequeDate: new Date('2025-11-05'),
      totalOnlineReceived: 0,
      totalCreditGiven: 0,
      creditReceivedCash: 0,
      creditReceivedCheque: 0,
      bounceReceivedCash: 0,
      bounceReceivedCheque: 0,
      emptyBottlesReceived: 45,
      status: 'Submitted',
      notes: 'Test collection 1 - Cash + Cheque only',
      segregationStatus: 'Pending'
    });
    await collection1.save();
    console.log(`✅ Collection 1 created: ${collection1._id} - Total: ₹${collection1.totalCashCollected + collection1.totalChequeReceived}\n`);

    // ============================================
    // TEST SCENARIO 2: Complex Collection (All Types)
    // ============================================
    console.log('📋 Creating Test Scenario 2: Complex Collection with ALL payment types');
    
    // Calculate stock value (100 units of product 3 + 75 units of product 4 + 50 units of product 5)
    const product3Price = parseFloat((products[2].mrp || products[2].pricePerUnit || '25').toString().replace(/RS\.\s*/i, ''));
    const product4Price = parseFloat((products[3].mrp || products[3].pricePerUnit || '35').toString().replace(/RS\.\s*/i, ''));
    const product5Price = parseFloat((products[4].mrp || products[4].pricePerUnit || '40').toString().replace(/RS\.\s*/i, ''));
    const dispatch2StockValue = (100 * product3Price) + (75 * product4Price) + (50 * product5Price);
    
    const dispatch2 = new DriverDispatch({
      driverId: drivers[1] ? drivers[1]._id : drivers[0]._id,
      date: new Date('2025-11-04'),
      totalStockValue: dispatch2StockValue,
      totalCashValue: dispatch2StockValue,
      status: 'Active'
    });
    await dispatch2.save();
    console.log(`✅ Dispatch 2 created: ${dispatch2._id} - Stock Value: ₹${dispatch2StockValue}`);

    // Complex collection with ALL payment types
    const collection2 = new CashCollection({
      driverId: drivers[1] ? drivers[1]._id : drivers[0]._id,
      dispatchId: dispatch2._id,
      collectionDate: new Date('2025-11-04T19:00:00'),
      expectedCash: dispatch2.totalStockValue,
      
      // CASH
      denominations: [
        { noteValue: 2000, noteCount: 10, totalValue: 20000 },
        { noteValue: 500, noteCount: 15, totalValue: 7500 },
        { noteValue: 200, noteCount: 20, totalValue: 4000 },
        { noteValue: 100, noteCount: 15, totalValue: 1500 }
      ],
      coins: 250.50,
      totalCashCollected: 33250.50,
      
      // CHEQUES (to be segregated by retailer)
      totalChequeReceived: 12000,
      chequeDetails: [
        {
          chequeNumber: 'CHQ223344',
          amount: 8000,
          bankName: 'HDFC Bank',
          chequeDate: new Date('2025-11-08')
        },
        {
          chequeNumber: 'CHQ223345',
          amount: 4000,
          bankName: 'ICICI Bank',
          chequeDate: new Date('2025-11-08')
        }
      ],
      
      // ONLINE PAYMENTS (to be segregated by retailer)
      totalOnlineReceived: 5000,
      onlineDetails: [
        { paymentMode: 'UPI', amount: 3000, transactionId: 'TXN123456789' },
        { paymentMode: 'Card', amount: 2000, transactionId: 'TXN987654321' }
      ],
      
      // CREDIT GIVEN (driver gave credit to retailers)
      totalCreditGiven: 8000,
      creditGivenDetails: [
        { retailerName: retailers[0].shopName, amount: 5000, remarks: 'Next delivery payment' },
        { retailerName: retailers[1].shopName, amount: 2000, remarks: 'Partial payment' },
        { retailerName: retailers[2].shopName, amount: 1000, remarks: 'Small balance' }
      ],
      
      // CREDIT RECEIVED (retailers paid back old credit)
      creditReceivedCash: 3000,
      creditReceivedCheque: 2000,
      creditReceivedDetails: [
        { retailerName: retailers[3].shopName, amount: 3000, mode: 'Cash' },
        { retailerName: retailers[4].shopName, amount: 2000, mode: 'Cheque', chequeNumber: 'CHQ445566' }
      ],
      
      // BOUNCE RECOVERED (recovered from bounced cheques)
      bounceReceivedCash: 1500,
      bounceReceivedCheque: 0,
      bounceRecoveredDetails: [
        {
          chequeNumber: 'CHQ999888',
          amount: 1500,
          recoveryMode: 'Cash',
          originalRetailer: retailers[5].shopName
        }
      ],
      
      emptyBottlesReceived: 120,
      status: 'Submitted',
      notes: 'Test collection 2 - ALL payment types for segregation testing',
      segregationStatus: 'Pending'
    });
    await collection2.save();
    
    const collection2Total = 
      collection2.totalCashCollected + 
      collection2.totalChequeReceived + 
      collection2.totalOnlineReceived + 
      collection2.creditReceivedCash + 
      collection2.creditReceivedCheque + 
      collection2.bounceReceivedCash;
    
    console.log(`✅ Collection 2 created: ${collection2._id}`);
    console.log(`   💰 Cash: ₹${collection2.totalCashCollected}`);
    console.log(`   📄 Cheques: ₹${collection2.totalChequeReceived} (2 cheques)`);
    console.log(`   💳 Online: ₹${collection2.totalOnlineReceived} (2 transactions)`);
    console.log(`   ➕ Credit Given: ₹${collection2.totalCreditGiven} (3 retailers)`);
    console.log(`   ➖ Credit Received: ₹${collection2.creditReceivedCash + collection2.creditReceivedCheque}`);
    console.log(`   🔄 Bounce Recovered: ₹${collection2.bounceReceivedCash}`);
    console.log(`   🎯 TOTAL COLLECTED: ₹${collection2Total}\n`);

    // ============================================
    // TEST SCENARIO 3: Multi-Retailer Collection
    // ============================================
    console.log('📋 Creating Test Scenario 3: Multi-Retailer Collection');
    
    // Calculate stock value (80 units of product 6 + 60 units of product 7)
    const product6Price = parseFloat((products[5].mrp || products[5].pricePerUnit || '45').toString().replace(/RS\.\s*/i, ''));
    const product7Price = parseFloat((products[6].mrp || products[6].pricePerUnit || '50').toString().replace(/RS\.\s*/i, ''));
    const dispatch3StockValue = (80 * product6Price) + (60 * product7Price);
    
    const dispatch3 = new DriverDispatch({
      driverId: drivers[2] ? drivers[2]._id : drivers[0]._id,
      date: new Date('2025-11-05'),
      totalStockValue: dispatch3StockValue,
      totalCashValue: dispatch3StockValue,
      status: 'Active'
    });
    await dispatch3.save();
    console.log(`✅ Dispatch 3 created: ${dispatch3._id} - Stock Value: ₹${dispatch3StockValue}`);

    const collection3 = new CashCollection({
      driverId: drivers[2] ? drivers[2]._id : drivers[0]._id,
      dispatchId: dispatch3._id,
      collectionDate: new Date('2025-11-05T20:00:00'),
      expectedCash: dispatch3.totalStockValue,
      
      denominations: [
        { noteValue: 500, noteCount: 40, totalValue: 20000 },
        { noteValue: 200, noteCount: 25, totalValue: 5000 },
        { noteValue: 100, noteCount: 20, totalValue: 2000 }
      ],
      coins: 450,
      totalCashCollected: 27450,
      
      // Multiple cheques from different retailers
      totalChequeReceived: 18000,
      chequeDetails: [
        {
          chequeNumber: 'CHQ334455',
          amount: 10000,
          bankName: 'Axis Bank',
          chequeDate: new Date('2025-11-10')
        },
        {
          chequeNumber: 'CHQ334456',
          amount: 5000,
          bankName: 'Kotak Bank',
          chequeDate: new Date('2025-11-12')
        },
        {
          chequeNumber: 'CHQ334457',
          amount: 3000,
          bankName: 'PNB',
          chequeDate: new Date('2025-11-15')
        }
      ],
      
      // Online payments from multiple retailers
      totalOnlineReceived: 6500,
      onlineDetails: [
        { paymentMode: 'UPI', amount: 4000, transactionId: 'UPI789456123' },
        { paymentMode: 'UPI', amount: 2500, transactionId: 'UPI654987321' }
      ],
      
      // Credits to multiple retailers
      totalCreditGiven: 3000,
      creditGivenDetails: [
        { retailerName: retailers[6].shopName, amount: 1500, remarks: 'Monthly credit' },
        { retailerName: retailers[7].shopName, amount: 1000, remarks: 'Emergency credit' },
        { retailerName: retailers[8].shopName, amount: 500, remarks: 'Small advance' }
      ],
      
      creditReceivedCash: 0,
      creditReceivedCheque: 0,
      bounceReceivedCash: 0,
      bounceReceivedCheque: 0,
      
      emptyBottlesReceived: 85,
      status: 'Submitted',
      notes: 'Test collection 3 - Multiple retailers with various payment modes',
      segregationStatus: 'Pending'
    });
    await collection3.save();
    
    const collection3Total = 
      collection3.totalCashCollected + 
      collection3.totalChequeReceived + 
      collection3.totalOnlineReceived;
    
    console.log(`✅ Collection 3 created: ${collection3._id}`);
    console.log(`   💰 Cash: ₹${collection3.totalCashCollected}`);
    console.log(`   📄 Cheques: ₹${collection3.totalChequeReceived} (3 cheques)`);
    console.log(`   💳 Online: ₹${collection3.totalOnlineReceived} (2 transactions)`);
    console.log(`   ➕ Credit Given: ₹${collection3.totalCreditGiven} (3 retailers)`);
    console.log(`   🎯 TOTAL COLLECTED: ₹${collection3Total}\n`);

    // ============================================
    // SUMMARY
    // ============================================
    console.log('\n' + '='.repeat(60));
    console.log('✅ TEST DATA GENERATION COMPLETE!');
    console.log('='.repeat(60));
    console.log('\n📊 SUMMARY:');
    console.log(`   • Created 3 Driver Dispatches`);
    console.log(`   • Created 3 Cash Collections`);
    console.log(`   • Total Collections Value: ₹${(collection1.totalCashCollected + collection1.totalChequeReceived + collection2Total + collection3Total).toFixed(2)}`);
    console.log('\n🎯 READY FOR TESTING:');
    console.log(`   1. Collection 1 (${collection1._id}): Simple - Cash + Cheque`);
    console.log(`   2. Collection 2 (${collection2._id}): Complex - ALL payment types`);
    console.log(`   3. Collection 3 (${collection3._id}): Multi-Retailer`);
    console.log('\n📝 NEXT STEPS:');
    console.log('   • Test segregation API with Collection 2 (has all payment types)');
    console.log('   • Verify auto-created cheques in Cheque Management');
    console.log('   • Check Credit Ledger updates');
    console.log('   • Test multi-retailer assignment with Collection 3');
    console.log('\n' + '='.repeat(60) + '\n');

  } catch (error) {
    console.error('❌ Error generating test data:', error.message);
    console.error(error);
  } finally {
    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB');
  }
};

// Run the script
generateTestData();

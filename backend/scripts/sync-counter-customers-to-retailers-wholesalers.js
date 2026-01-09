/**
 * Migration Script: Sync Counter Sale Customers to Retailers/Wholesalers Tables
 * 
 * This script finds all CounterSaleCustomers that don't have corresponding
 * entries in Retailer/Wholesaler tables and creates them.
 * 
 * Run: node scripts/sync-counter-customers-to-retailers-wholesalers.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CounterSaleCustomer from '../src/models/CounterSaleCustomer.js';
import Retailer from '../src/models/Retailer.js';
import Wholesaler from '../src/models/Wholesaler.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://djain:Dzyn0912@cluster0.e0jydhd.mongodb.net/cocacola_erp?retryWrites=true&w=majority&appName=Cluster0';

async function syncCounterCustomers() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // Get all counter sale customers without originalCustomerId
    const customersToSync = await CounterSaleCustomer.find({
      $or: [
        { originalCustomerId: { $exists: false } },
        { originalCustomerId: null }
      ]
    });

    console.log(`\n📊 Found ${customersToSync.length} counter sale customers to sync\n`);

    let retailersCreated = 0;
    let wholesalersCreated = 0;
    let alreadyExists = 0;
    let errors = 0;

    for (const customer of customersToSync) {
      try {
        console.log(`Processing: ${customer.name} (${customer.phone}) - ${customer.customerType}`);

        if (customer.customerType === 'Retailer') {
          // Check if retailer already exists with this phone
          const existingRetailer = await Retailer.findOne({ phone: customer.phone });
          
          if (existingRetailer) {
            console.log(`  ⏭️ Retailer already exists, linking...`);
            customer.originalCustomerId = existingRetailer._id;
            customer.originalCustomerType = 'Retailer';
            await customer.save();
            
            // Update retailer with counter sale reference
            if (!existingRetailer.counterSaleCustomerId) {
              existingRetailer.counterSaleCustomerId = customer._id;
              existingRetailer.isCounterCustomer = true;
              await existingRetailer.save();
            }
            alreadyExists++;
          } else {
            // Create new retailer
            const newRetailer = await Retailer.create({
              name: customer.name,
              phone: customer.phone,
              route: 'Counter Sale',
              address: '',
              isCounterCustomer: true,
              counterSaleCustomerId: customer._id,
              active: true
            });

            // Update counter sale customer with reference
            customer.originalCustomerId = newRetailer._id;
            customer.originalCustomerType = 'Retailer';
            await customer.save();

            console.log(`  ✅ Created Retailer: ${newRetailer.name}`);
            retailersCreated++;
          }
        } else if (customer.customerType === 'Wholesaler') {
          // Check if wholesaler already exists with this phone
          const existingWholesaler = await Wholesaler.findOne({ phone: customer.phone });
          
          if (existingWholesaler) {
            console.log(`  ⏭️ Wholesaler already exists, linking...`);
            customer.originalCustomerId = existingWholesaler._id;
            customer.originalCustomerType = 'Wholesaler';
            await customer.save();
            
            // Update wholesaler with counter sale reference
            if (!existingWholesaler.counterSaleCustomerId) {
              existingWholesaler.counterSaleCustomerId = customer._id;
              existingWholesaler.isCounterCustomer = true;
              await existingWholesaler.save();
            }
            alreadyExists++;
          } else {
            // Create new wholesaler
            const newWholesaler = await Wholesaler.create({
              name: customer.name,
              businessName: customer.name,  // Use same name for business name
              phone: customer.phone,
              address: 'Counter Sale Customer',
              isCounterCustomer: true,
              counterSaleCustomerId: customer._id,
              active: true
            });

            // Update counter sale customer with reference
            customer.originalCustomerId = newWholesaler._id;
            customer.originalCustomerType = 'Wholesaler';
            await customer.save();

            console.log(`  ✅ Created Wholesaler: ${newWholesaler.name}`);
            wholesalersCreated++;
          }
        }
      } catch (err) {
        console.error(`  ❌ Error processing ${customer.name}: ${err.message}`);
        errors++;
      }
    }

    console.log('\n' + '='.repeat(50));
    console.log('📊 SYNC SUMMARY');
    console.log('='.repeat(50));
    console.log(`Total processed: ${customersToSync.length}`);
    console.log(`Retailers created: ${retailersCreated}`);
    console.log(`Wholesalers created: ${wholesalersCreated}`);
    console.log(`Already existed (linked): ${alreadyExists}`);
    console.log(`Errors: ${errors}`);
    console.log('='.repeat(50));

    // Show counter sale customers in each table
    const counterRetailers = await Retailer.countDocuments({ isCounterCustomer: true });
    const counterWholesalers = await Wholesaler.countDocuments({ isCounterCustomer: true });
    console.log(`\n🏪 Counter Sale Retailers in DB: ${counterRetailers}`);
    console.log(`🏢 Counter Sale Wholesalers in DB: ${counterWholesalers}`);

  } catch (error) {
    console.error('❌ Migration error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
    process.exit(0);
  }
}

syncCounterCustomers();

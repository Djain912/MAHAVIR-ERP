/**
 * Database Index Creation Script
 * Run this script once after deployment to create all optimized indexes
 * 
 * Usage: node src/scripts/createIndexes.js
 * 
 * This will significantly improve query performance for:
 * - Collection listings and lookups
 * - Order searches
 * - Customer ledger queries
 * - Product searches
 * - Cheque management
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';

// Index definitions for each collection
const indexDefinitions = {
  // ==========================================
  // CASH COLLECTIONS - Most Critical
  // ==========================================
  cashcollections: [
    { 
      fields: { driverLoadId: 1 }, 
      options: { name: 'idx_driverLoad', background: true },
      reason: 'Lookup collection by driver load (very frequent)'
    },
    { 
      fields: { dispatchId: 1 }, 
      options: { name: 'idx_dispatch', background: true },
      reason: 'Lookup collection by dispatch'
    },
    { 
      fields: { driverId: 1, collectionDate: -1 }, 
      options: { name: 'idx_driver_date', background: true },
      reason: 'Get driver collections sorted by date'
    },
    { 
      fields: { status: 1, collectionDate: -1 }, 
      options: { name: 'idx_status_date', background: true },
      reason: 'Filter pending/verified collections'
    },
    { 
      fields: { collectionDate: -1, status: 1 }, 
      options: { name: 'idx_date_status', background: true },
      reason: 'Dashboard date-range queries'
    },
    { 
      fields: { createdAt: -1 }, 
      options: { name: 'idx_created', background: true },
      reason: 'Recent collections listing'
    },
    // NEW: Compound index for segregation status filtering
    {
      fields: { segregationStatus: 1, collectionDate: -1 },
      options: { name: 'idx_segregation_date', background: true },
      reason: 'Filter by segregation status with date sort'
    },
    {
      fields: { segregationStatus: 1, driverId: 1, collectionDate: -1 },
      options: { name: 'idx_segregation_driver_date', background: true },
      reason: 'Driver monthly and cumulative settlement reports'
    },
    // NEW: Covering index for list views (includes commonly selected fields)
    {
      fields: { collectionDate: -1, driverId: 1, status: 1, totalCashCollected: 1 },
      options: { name: 'idx_list_covering', background: true },
      reason: 'Covering index for frequent list queries'
    }
  ],

  // ==========================================
  // DRIVER LOADS - High Frequency
  // ==========================================
  driverloads: [
    { 
      fields: { scheduledDate: -1, status: 1 }, 
      options: { name: 'idx_scheduled_status', background: true },
      reason: 'Today\'s loads listing'
    },
    { 
      fields: { driverId: 1, scheduledDate: -1 }, 
      options: { name: 'idx_driver_date', background: true },
      reason: 'Driver load history'
    },
    { 
      fields: { pickListId: 1 }, 
      options: { name: 'idx_picklist', background: true },
      reason: 'Lookup by picklist'
    },
    { 
      fields: { loadNumber: 1 }, 
      options: { name: 'idx_load_number', background: true },
      reason: 'Search by load number'
    },
    { 
      fields: { status: 1, createdAt: -1 }, 
      options: { name: 'idx_status_created', background: true },
      reason: 'Active loads listing'
    },
    // NEW: loadDate index for date-range queries
    {
      fields: { loadDate: -1, status: 1 },
      options: { name: 'idx_loadDate_status', background: true },
      reason: 'Date-based load queries with status filter'
    },
    // NEW: collectionId for settlement lookup
    {
      fields: { collectionId: 1 },
      options: { name: 'idx_collectionId', sparse: true, background: true },
      reason: 'Lookup loads with settlements'
    },
    // NEW: Compound for driver assignment checks
    {
      fields: { driverId: 1, loadDate: -1, status: 1 },
      options: { name: 'idx_driver_loadDate_status', background: true },
      reason: 'Check driver loads for specific date'
    }
  ],

  // ==========================================
  // COUNTER SALE ORDERS
  // ==========================================
  countersaleorders: [
    { 
      fields: { customerId: 1, createdAt: -1 }, 
      options: { name: 'idx_customer_date', background: true },
      reason: 'Customer order history'
    },
    { 
      fields: { status: 1, createdAt: -1 }, 
      options: { name: 'idx_status_date', background: true },
      reason: 'Pending orders listing'
    },
    {
      fields: { status: 1, approvedAt: -1 },
      options: { name: 'idx_status_approved_date', background: true },
      reason: 'Approved counter-sale analytics by date'
    },
    { 
      fields: { paymentStatus: 1, status: 1 }, 
      options: { name: 'idx_payment_status', background: true },
      reason: 'Credited/unpaid orders'
    },
    { 
      fields: { orderNumber: 1 }, 
      options: { name: 'idx_order_number', unique: true, sparse: true, background: true },
      reason: 'Search by order number'
    },
    { 
      fields: { createdAt: -1 }, 
      options: { name: 'idx_created', background: true },
      reason: 'Recent orders listing'
    }
  ],

  // ==========================================
  // PRODUCTS
  // ==========================================
  products: [
    { 
      fields: { code: 1 }, 
      options: { name: 'idx_code', background: true },
      reason: 'Lookup by product code'
    },
    { 
      fields: { active: 1 }, 
      options: { name: 'idx_active', background: true },
      reason: 'Active products filter'
    },
    { 
      fields: { brandFullName: 'text', name: 'text', code: 'text', brandName: 'text' }, 
      options: { name: 'idx_text_search', background: true },
      reason: 'Full-text search on products'
    },
    { 
      fields: { headBrand: 1, active: 1 }, 
      options: { name: 'idx_brand_active', background: true },
      reason: 'Brand-wise product listing'
    }
  ],

  // ==========================================
  // CREDIT LEDGER - Analytics Heavy
  // ==========================================
  creditledgers: [
    { 
      fields: { customerId: 1, createdAt: -1 }, 
      options: { name: 'idx_customer_date', background: true },
      reason: 'Customer ledger history'
    },
    { 
      fields: { invoiceNumber: 1 }, 
      options: { name: 'idx_invoice', background: true },
      reason: 'Lookup by invoice'
    },
    { 
      fields: { transactionType: 1, createdAt: -1 }, 
      options: { name: 'idx_type_date', background: true },
      reason: 'Transaction type reports'
    },
    { 
      fields: { customerType: 1, customerName: 1 }, 
      options: { name: 'idx_customer_type_name', background: true },
      reason: 'Customer search'
    },
    { 
      fields: { driverId: 1, createdAt: -1 }, 
      options: { name: 'idx_driver_date', background: true },
      reason: 'Driver collection reports'
    },
    { 
      fields: { invoiceDate: -1 }, 
      options: { name: 'idx_invoice_date', background: true },
      reason: 'Date-wise invoice listing'
    }
  ],

  // ==========================================
  // CHEQUE MANAGEMENT
  // ==========================================
  chequemanagements: [
    { 
      fields: { status: 1, depositDate: -1 }, 
      options: { name: 'idx_status_date', background: true },
      reason: 'Pending cheques listing'
    },
    { 
      fields: { chequeNumber: 1 }, 
      options: { name: 'idx_cheque_number', background: true },
      reason: 'Search by cheque number'
    },
    { 
      fields: { retailerId: 1, status: 1 }, 
      options: { name: 'idx_retailer_status', background: true },
      reason: 'Retailer cheques'
    },
    { 
      fields: { wholesalerId: 1, status: 1 }, 
      options: { name: 'idx_wholesaler_status', background: true },
      reason: 'Wholesaler cheques'
    },
    { 
      fields: { collectionId: 1 }, 
      options: { name: 'idx_collection', background: true },
      reason: 'Lookup by collection'
    },
    { 
      fields: { chequeDate: -1 }, 
      options: { name: 'idx_cheque_date', background: true },
      reason: 'Date-wise cheque listing'
    }
  ],

  // ==========================================
  // RETAILERS
  // ==========================================
  retailers: [
    { 
      fields: { route: 1, active: 1 }, 
      options: { name: 'idx_route_active', background: true },
      reason: 'Route-based active retailers'
    },
    { 
      fields: { phone: 1 }, 
      options: { name: 'idx_phone', background: true },
      reason: 'Lookup by phone'
    },
    { 
      fields: { name: 'text', managerName: 'text' }, 
      options: { name: 'idx_text_search', background: true },
      reason: 'Text search on retailers'
    },
    { 
      fields: { totalCreditBalance: -1 }, 
      options: { name: 'idx_credit_balance', background: true },
      reason: 'Credit balance reports'
    }
  ],

  // ==========================================
  // WHOLESALERS
  // ==========================================
  wholesalers: [
    { 
      fields: { active: 1 }, 
      options: { name: 'idx_active', background: true },
      reason: 'Active wholesalers'
    },
    { 
      fields: { phone: 1 }, 
      options: { name: 'idx_phone', background: true },
      reason: 'Lookup by phone'
    },
    { 
      fields: { name: 'text' }, 
      options: { name: 'idx_text_search', background: true },
      reason: 'Text search'
    }
  ],

  // ==========================================
  // DRIVERS
  // ==========================================
  drivers: [
    { 
      fields: { name: 1 }, 
      options: { name: 'idx_name', background: true },
      reason: 'Lookup by driver name'
    },
    { 
      fields: { active: 1 }, 
      options: { name: 'idx_active', background: true },
      reason: 'Active drivers'
    },
    { 
      fields: { phone: 1 }, 
      options: { name: 'idx_phone', unique: true, sparse: true, background: true },
      reason: 'Lookup by phone (login)'
    }
  ],

  // ==========================================
  // PICKLIST EXTRACTED
  // ==========================================
  picklistextracteds: [
    { 
      fields: { pickListNumber: 1 }, 
      options: { name: 'idx_picklist_number', background: true },
      reason: 'Lookup by picklist number'
    },
    { 
      fields: { extractedDate: -1 }, 
      options: { name: 'idx_extracted_date', background: true },
      reason: 'Date-wise picklists'
    },
    { 
      fields: { salesMan: 1, extractedDate: -1 }, 
      options: { name: 'idx_salesman_date', background: true },
      reason: 'Salesman picklists'
    },
    { 
      fields: { route: 1, extractedDate: -1 }, 
      options: { name: 'idx_route_date', background: true },
      reason: 'Route-wise picklists'
    }
  ],

  // ==========================================
  // COUNTER SALE CUSTOMERS
  // ==========================================
  countersalecustomers: [
    { 
      fields: { phone: 1 }, 
      options: { name: 'idx_phone', unique: true, background: true },
      reason: 'Phone lookup (login)'
    },
    { 
      fields: { customerType: 1, active: 1 }, 
      options: { name: 'idx_type_active', background: true },
      reason: 'Customer type filter'
    },
    { 
      fields: { name: 'text', shopName: 'text' }, 
      options: { name: 'idx_text_search', background: true },
      reason: 'Text search'
    }
  ],

  // ==========================================
  // EXPENSES
  // ==========================================
  expenses: [
    { 
      fields: { date: -1 }, 
      options: { name: 'idx_date', background: true },
      reason: 'Date-wise expenses'
    },
    { 
      fields: { category: 1, date: -1 }, 
      options: { name: 'idx_category_date', background: true },
      reason: 'Category-wise reports'
    },
    { 
      fields: { driverId: 1, date: -1 }, 
      options: { name: 'idx_driver_date', background: true },
      reason: 'Driver expenses'
    }
  ],

  // ==========================================
  // ATTENDANCE
  // ==========================================
  attendances: [
    { 
      fields: { date: -1 }, 
      options: { name: 'idx_date', background: true },
      reason: 'Date-wise attendance'
    },
    { 
      fields: { driverId: 1, date: -1 }, 
      options: { name: 'idx_driver_date', background: true },
      reason: 'Driver attendance history'
    },
    { 
      fields: { status: 1, date: -1 }, 
      options: { name: 'idx_status_date', background: true },
      reason: 'Status-wise listing'
    }
  ]
};

// Connect to MongoDB
async function connectDB() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    console.log(`   URI: ${MONGODB_URI.replace(/\/\/[^:]+:[^@]+@/, '//<credentials>@')}`);
    
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB successfully!\n');
    return true;
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
    return false;
  }
}

// Create indexes for a collection
async function createIndexesForCollection(collectionName, indexes) {
  const db = mongoose.connection.db;
  const collection = db.collection(collectionName);
  
  console.log(`\n📦 Collection: ${collectionName.toUpperCase()}`);
  console.log('─'.repeat(50));
  
  let created = 0;
  let skipped = 0;
  let errors = 0;
  
  for (const indexDef of indexes) {
    try {
      const indexName = indexDef.options.name;
      
      // Check if index already exists
      const existingIndexes = await collection.indexes();
      const exists = existingIndexes.some(idx => idx.name === indexName);
      
      if (exists) {
        console.log(`   ⏭️  ${indexName} - Already exists (skipped)`);
        skipped++;
        continue;
      }
      
      // Create the index
      await collection.createIndex(indexDef.fields, indexDef.options);
      console.log(`   ✅ ${indexName} - Created`);
      console.log(`      └─ Reason: ${indexDef.reason}`);
      created++;
      
    } catch (error) {
      if (error.code === 85 || error.code === 86) {
        // Index already exists with different options
        console.log(`   ⚠️  ${indexDef.options.name} - Exists with different options`);
        skipped++;
      } else {
        console.log(`   ❌ ${indexDef.options.name} - Error: ${error.message}`);
        errors++;
      }
    }
  }
  
  return { created, skipped, errors };
}

// Main execution
async function main() {
  console.log('═'.repeat(60));
  console.log('   MAHAVIR-ERP Database Index Creation Script');
  console.log('   This will optimize query performance significantly');
  console.log('═'.repeat(60));
  console.log('');
  
  const connected = await connectDB();
  if (!connected) {
    process.exit(1);
  }
  
  const stats = {
    totalCreated: 0,
    totalSkipped: 0,
    totalErrors: 0,
    collections: 0
  };
  
  console.log('🚀 Starting index creation...');
  
  for (const [collectionName, indexes] of Object.entries(indexDefinitions)) {
    const result = await createIndexesForCollection(collectionName, indexes);
    stats.totalCreated += result.created;
    stats.totalSkipped += result.skipped;
    stats.totalErrors += result.errors;
    stats.collections++;
  }
  
  console.log('\n' + '═'.repeat(60));
  console.log('   INDEX CREATION SUMMARY');
  console.log('═'.repeat(60));
  console.log(`   📊 Collections processed: ${stats.collections}`);
  console.log(`   ✅ Indexes created: ${stats.totalCreated}`);
  console.log(`   ⏭️  Indexes skipped (already exist): ${stats.totalSkipped}`);
  console.log(`   ❌ Errors: ${stats.totalErrors}`);
  console.log('═'.repeat(60));
  
  if (stats.totalCreated > 0) {
    console.log('\n🎉 Index creation completed successfully!');
    console.log('   Your queries should now be significantly faster.');
  } else if (stats.totalSkipped > 0 && stats.totalErrors === 0) {
    console.log('\n✅ All indexes already exist. Database is optimized!');
  }
  
  await mongoose.connection.close();
  console.log('\n🔌 Database connection closed.');
  process.exit(0);
}

// Run the script
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

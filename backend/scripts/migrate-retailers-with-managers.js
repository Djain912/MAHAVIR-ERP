/**
 * Migration Script: Populate Retailers with Outlet Names and Manager Associations
 * 
 * This script:
 * 1. Clears existing retailers
 * 2. Clears credit-related data (CreditManagement, CreditLedger)
 * 3. Inserts 268 outlets with proper names, manager names, and routes
 * 
 * Run: node scripts/migrate-retailers-with-managers.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// Manager to Route mapping
const managerRoutes = {
  'Prajapati': 'Mahalaxmi Route',
  'Divakar': 'Fort Route',
  'Ajay': 'Marine Drive Route',
  'Salman': 'Walkeshwar Route',
  'Vaishali': 'Altamount Road Route',
  'Satish': 'Kalbadevi Route',
  'Uday': 'Dhobi Talaw Route',
  'Pradeep': 'Mumbai Central Route',
  'Jeeshan': 'Madanpura Route',
  'Vikas': 'Worli Koliwada Route',
  'Vivek': 'Worli Koliwada Route', // Same as Vikas (likely same area)
  'W/S': 'Wholesale Route' // Wholesalers
};

// All 268 outlets with their managers
const outlets = [
  { name: '3 Big Dots Hospitality', managerName: 'Ajay' },
  { name: '3 Ka Manghani', managerName: 'Pradeep' },
  { name: 'Aahar Rest', managerName: 'Uday' },
  { name: 'Aapki', managerName: 'Ajay' },
  { name: 'Aarey', managerName: 'Ajay' },
  { name: 'Aarey 1/2', managerName: 'Vaishali' },
  { name: 'Aarey 107', managerName: 'Ajay' },
  { name: 'Aarey 187', managerName: 'Vaishali' },
  { name: 'Aarey 25', managerName: 'Salman' },
  { name: 'Aarey 27', managerName: 'Ajay' },
  { name: 'Aarey 58', managerName: 'Vaishali' },
  { name: 'Aarey Sarita No 30', managerName: 'Ajay' },
  { name: 'Aasha', managerName: 'Vikas' },
  { name: 'Aaysha', managerName: 'Divakar' },
  { name: 'Adarsh Annapurna Veg', managerName: 'Satish' },
  { name: 'Adarsh Dairy', managerName: 'Satish' },
  { name: 'Adarsh Pan Bhandar', managerName: 'Vaishali' },
  { name: 'Ajay MGR', managerName: 'Ajay' },
  { name: 'Almed', managerName: 'Uday' },
  { name: 'Alok & Manish Comunication', managerName: 'Satish' },
  { name: 'Amar Fast Food', managerName: 'Ajay' },
  { name: 'Ambar Medical', managerName: 'Jeeshan' },
  { name: 'Amber Medical', managerName: 'Pradeep' },
  { name: 'Ambica Medical', managerName: 'Satish' },
  { name: 'AMIN & SONS', managerName: 'W/S' },
  { name: 'Amit Bar & Rest', managerName: 'Satish' },
  { name: 'Anadatta Ahar Kendra', managerName: 'Pradeep' },
  { name: 'Anopchand Dhulaji', managerName: 'Salman' },
  { name: 'Apna Store', managerName: 'Divakar' },
  { name: 'Arey Kendra BCMD', managerName: 'Vaishali' },
  { name: 'Arjun Soda Water', managerName: 'W/S' },
  { name: 'Arrey', managerName: 'Vikas' },
  { name: 'Ashish Juice', managerName: 'Pradeep' },
  { name: 'Ashok Bar', managerName: 'Uday' },
  { name: 'Ashok Pan Shop', managerName: 'Vaishali' },
  { name: 'Asian', managerName: 'Vikas' },
  { name: 'Asian 2', managerName: 'Vikas' },
  { name: 'Aslone', managerName: 'Vikas' },
  { name: 'Awdesh Driver', managerName: 'Divakar' },
  { name: 'Ayaan Hospitality', managerName: 'Vaishali' },
  { name: 'Babulnath Dosa', managerName: 'Ajay' },
  { name: 'Bademiya Kabab', managerName: 'Divakar' },
  { name: 'Bagdadi Rest', managerName: 'Divakar' },
  { name: 'Balaji Dosa', managerName: 'Vaishali' },
  { name: 'Baroda', managerName: 'Divakar' },
  { name: 'Bashte Shop', managerName: 'Satish' },
  { name: 'Beach Candey Swiming', managerName: 'Salman' },
  { name: 'Benzer Department', managerName: 'Salman' },
  { name: 'Bharat Kumar Grain Store', managerName: 'Vaishali' },
  { name: 'Bhaskar Stores', managerName: 'Vaishali' },
  { name: 'Bhavani Vada Pav', managerName: 'Vaishali' },
  { name: 'Blue Star Hospitality', managerName: 'Vaishali' },
  { name: 'Bogeto Café', managerName: 'Pradeep' },
  { name: 'Bombay Medico', managerName: 'Ajay' },
  { name: 'Café Badariya', managerName: 'Uday' },
  { name: 'Café Leopold', managerName: 'Divakar' },
  { name: 'Café Shriniwas', managerName: 'Ajay' },
  { name: 'Cake & Choclate', managerName: 'Uday' },
  { name: 'Center Point Super Mrkt', managerName: 'Pradeep' },
  { name: 'Central Chana Bhandar', managerName: 'Pradeep' },
  { name: 'Chamoonda', managerName: 'Ajay' },
  { name: 'Choudhary Driver', managerName: 'Uday' },
  { name: 'Chedda Super', managerName: 'Vaishali' },
  { name: 'Chetan Bhai', managerName: 'Vaishali' },
  { name: 'Chedda ST', managerName: 'Salman' },
  { name: 'Colaba Juicey', managerName: 'Divakar' },
  { name: 'Conveni Express (Marine)', managerName: 'Ajay' },
  { name: 'Conveni Express (Altamount)', managerName: 'Vaishali' },
  { name: 'Creative Food', managerName: 'Ajay' },
  { name: 'Darshna Stores', managerName: 'Salman' },
  { name: 'Deepak Store', managerName: 'Salman' },
  { name: 'Delhi Bhojanalaya', managerName: 'Pradeep' },
  { name: 'Estern Emporium', managerName: 'Ajay' },
  { name: 'Everest', managerName: 'Divakar' },
  { name: 'Everfresh Super Market (Marine)', managerName: 'Ajay' },
  { name: 'Everfresh Super Market (Fort)', managerName: 'Divakar' },
  { name: 'Famous Sharma', managerName: 'Satish' },
  { name: 'Farid Gen Store', managerName: 'Divakar' },
  { name: 'Fhuzan', managerName: 'Vikas' },
  { name: 'Fleshiya Bar', managerName: 'Uday' },
  { name: 'Food Inn', managerName: 'Divakar' },
  { name: 'Fortune', managerName: 'Uday' },
  { name: 'Ganesh Food', managerName: 'Ajay' },
  { name: 'Ganga Jamuna', managerName: 'Ajay' },
  { name: 'Geekay', managerName: 'Ajay' },
  { name: 'Geeta Bhavan', managerName: 'Uday' },
  { name: 'GENERAL MEDICAL LLP', managerName: 'Pradeep' },
  { name: 'Ghetto Rest', managerName: 'Vaishali' },
  { name: 'GK Store', managerName: 'Ajay' },
  { name: 'Golden Tea', managerName: 'Satish' },
  { name: 'Good Luck Bedi Shop', managerName: 'Uday' },
  { name: 'Grand Centre', managerName: 'Ajay' },
  { name: 'Gujjubhai Ni Thali', managerName: 'Ajay' },
  { name: 'HATTYA', managerName: 'Divakar' },
  { name: 'Hayaat Plus Medical', managerName: 'Pradeep' },
  { name: 'HI Teck', managerName: 'Vaishali' },
  { name: 'Hira Store', managerName: 'Vaishali' },
  { name: 'Hospital Chemist', managerName: 'Salman' },
  { name: 'Hotel Ayodhya', managerName: 'Ajay' },
  { name: 'Hotel Diplomat', managerName: 'Divakar' },
  { name: 'Hotel Shardha', managerName: 'Satish' },
  { name: 'Hungry Table', managerName: 'Ajay' },
  { name: 'J H Bindal', managerName: 'Uday' },
  { name: 'Jai Hanuman', managerName: 'Ajay' },
  { name: 'Jai Jawan', managerName: 'Ajay' },
  { name: 'Janhit Dugdhalaya', managerName: 'Vivek' },
  { name: 'Javed Stores', managerName: 'Divakar' },
  { name: 'Jay Ambey', managerName: 'Uday' },
  { name: 'Jijau', managerName: 'Ajay' },
  { name: 'Jyoti Coldring', managerName: 'Vaishali' },
  { name: 'K A COCONUT', managerName: 'Ajay' },
  { name: 'Kali Prasad', managerName: 'Vaishali' },
  { name: 'Kamala Catring', managerName: 'Pradeep' },
  { name: 'Kapil', managerName: 'Divakar' },
  { name: 'Keshavji Padamshri', managerName: 'Vaishali' },
  { name: 'KGN Chinese Corner', managerName: 'Vaishali' },
  { name: 'Kiran Coldring', managerName: 'Salman' },
  { name: 'Kling Hospitality LLP', managerName: 'Vaishali' },
  { name: 'Kobe Sizzelers', managerName: 'Ajay' },
  { name: 'Kocktail International', managerName: 'W/S' },
  { name: 'Kokan', managerName: 'Vikas' },
  { name: 'Krishna Palace Residency', managerName: 'Pradeep' },
  { name: 'Krishna Super Bazar', managerName: 'Salman' },
  { name: 'Krishnas Pan', managerName: 'Salman' },
  { name: 'Krishnas Pharmacy', managerName: 'Pradeep' },
  { name: 'Kutty Bidi', managerName: 'Satish' },
  { name: 'Labde Bidi', managerName: 'Satish' },
  { name: 'Lalman', managerName: 'Satish' },
  { name: 'Legend Super Bazar', managerName: 'Salman' },
  { name: 'Lucky Stores', managerName: 'Vaishali' },
  { name: 'M.K.Provisions', managerName: 'Salman' },
  { name: 'M/S Benzer Deparment', managerName: 'Salman' },
  { name: 'MA Mahalaxmi Genral Stores', managerName: 'Vaishali' },
  { name: 'Maaslli Seafood', managerName: 'Ajay' },
  { name: 'Mahalaxmi Canteen', managerName: 'Vaishali' },
  { name: 'Mahalaxmi Dairy', managerName: 'Vaishali' },
  { name: 'Mahalaxmi Fast Food', managerName: 'Vaishali' },
  { name: 'Mahalaxmi Kandi Peda', managerName: 'Vaishali' },
  { name: 'Maharashtra Hindu Hotel', managerName: 'Ajay' },
  { name: 'Mehboob', managerName: 'Salman' },
  { name: 'Mahesh Milk', managerName: 'Vaishali' },
  { name: 'Malabar Hill Club', managerName: 'Salman' },
  { name: 'Malti Hotels PVT', managerName: 'Ajay' },
  { name: 'Manish Genral Stores', managerName: 'Vaishali' },
  { name: 'Manish Stores', managerName: 'Salman' },
  { name: 'Manohar Hindu Hotel', managerName: 'Vaishali' },
  { name: 'Manoj Driver', managerName: 'Salman' },
  { name: 'Mansuri Caterers', managerName: 'Divakar' },
  { name: 'Marteen', managerName: 'Divakar' },
  { name: 'Martruchaya', managerName: 'Vikas' },
  { name: 'Mavshi Snacks', managerName: 'Vaishali' },
  { name: 'Meherster', managerName: 'Vikas' },
  { name: 'Mehta Tea House', managerName: 'Ajay' },
  { name: 'Mishra Dairy', managerName: 'Satish' },
  { name: 'Morday', managerName: 'Vikas' },
  { name: 'Mordern Lunch Home', managerName: 'Pradeep' },
  { name: 'MS Kamala Catering Servies', managerName: 'Pradeep' },
  { name: 'Mumbai Bar', managerName: 'Uday' },
  { name: 'Mumbai Magic', managerName: 'W/S' },
  { name: 'Musa Stores', managerName: 'Divakar' },
  { name: 'Nanu', managerName: 'Ajay' },
  { name: 'Narayan Dosa', managerName: 'Salman' },
  { name: 'Nathulal Bhajiyawala', managerName: 'Satish' },
  { name: 'National Sport Club of India', managerName: 'Vaishali' },
  { name: 'New Gentelman Rest', managerName: 'Ajay' },
  { name: 'New National Stores', managerName: 'Salman' },
  { name: 'New Persian Rest', managerName: 'Vaishali' },
  { name: 'New Rezashah', managerName: 'Pradeep' },
  { name: 'New Super Point', managerName: 'Uday' },
  { name: 'New Udipi Niketan', managerName: 'Pradeep' },
  { name: 'New Yash Cehmist', managerName: 'Pradeep' },
  { name: 'New York Provision Store', managerName: 'Ajay' },
  { name: 'Nishrin Trading', managerName: 'Pradeep' },
  { name: 'Nitesh', managerName: 'Salman' },
  { name: 'Nutan Stores', managerName: 'Vaishali' },
  { name: 'Offer Shopiee', managerName: 'Divakar' },
  { name: 'Orchid Mart', managerName: 'Jeeshan' },
  { name: 'Padmaja', managerName: 'Uday' },
  { name: 'Prabhakar Tea House', managerName: 'Vaishali' },
  { name: 'Prashant Driver', managerName: 'Satish' },
  { name: 'Pravina Snacks', managerName: 'Vaishali' },
  { name: 'Press Club', managerName: 'Uday' },
  { name: 'R S ENTERPRISES', managerName: 'W/S' },
  { name: 'Radio Club', managerName: 'Divakar' },
  { name: 'Rajaram C.D.', managerName: 'Divakar' },
  { name: 'Rajat Stores', managerName: 'Salman' },
  { name: 'Rakhangi', managerName: 'Vikas' },
  { name: 'Ram Ashish Juice', managerName: 'Pradeep' },
  { name: 'Ramesh Enterprises', managerName: 'W/S' },
  { name: 'Rashtriya Dairy', managerName: 'Ajay' },
  { name: 'Regal Cinema Canteen', managerName: 'Divakar' },
  { name: 'Renuka', managerName: 'Uday' },
  { name: 'Roman Stores', managerName: 'Vaishali' },
  { name: 'Royal Bombay Yatch Club', managerName: 'Divakar' },
  { name: 'RSP Gourmet Foods', managerName: 'Ajay' },
  { name: 'S. K. Gupta', managerName: 'Vikas' },
  { name: 'S. S. Corner', managerName: 'Divakar' },
  { name: 'S.G. Rane Bidi Shop', managerName: 'Ajay' },
  { name: 'S.J. Enterprises', managerName: 'Satish' },
  { name: 'S.R. Shatey', managerName: 'Vaishali' },
  { name: 'Sadak Shop', managerName: 'Ajay' },
  { name: 'Sagar Dairy Farm', managerName: 'Uday' },
  { name: 'Sagar Medical', managerName: 'Salman' },
  { name: 'Sai Electrical', managerName: 'Salman' },
  { name: 'Sai Krupa', managerName: 'Vikas' },
  { name: 'Sai Vada Paav', managerName: 'Uday' },
  { name: 'Salman MGR', managerName: 'Salman' },
  { name: 'Sangeeta Gruh Udyog', managerName: 'Satish' },
  { name: 'Sania Enterprises', managerName: 'W/S' },
  { name: 'Sanjay Driver', managerName: 'Prajapati' },
  { name: 'Sankar', managerName: 'Salman' },
  { name: 'Sansare', managerName: 'Ajay' },
  { name: 'Santosh Sagar 7977055463', managerName: 'Salman' },
  { name: 'Satkar Caterers', managerName: 'Pradeep' },
  { name: 'Shah Devji Hemraj & Co.', managerName: 'Salman' },
  { name: 'Shailesh Driver', managerName: 'Ajay' },
  { name: 'Shalimar Hotel', managerName: 'Vaishali' },
  { name: 'Shetty Genral Store', managerName: 'Vaishali' },
  { name: 'Shivneri Zunka Bhakar', managerName: 'Divakar' },
  { name: 'Shree Ballaleshwar', managerName: 'Uday' },
  { name: 'Shree Mahalaxmi Cold', managerName: 'Pradeep' },
  { name: 'Shree Samarth Hindu', managerName: 'Pradeep' },
  { name: 'Shree Vrindhavan Bhuvan', managerName: 'Satish' },
  { name: 'Siddhi Sai', managerName: 'Vikas' },
  { name: 'Siddhivinayak', managerName: 'Salman' },
  { name: 'Siddu', managerName: 'Vikas' },
  { name: 'SN Tailor', managerName: 'Uday' },
  { name: 'Sonu Punjab Driver', managerName: 'Pradeep' },
  { name: 'Sopiya College', managerName: 'Vaishali' },
  { name: 'SP Gupta', managerName: 'W/S' },
  { name: 'Stall No. 3', managerName: 'Ajay' },
  { name: 'Stall No. 8', managerName: 'Ajay' },
  { name: 'Stall No. 26', managerName: 'Ajay' },
  { name: 'Stall No. 5', managerName: 'Ajay' },
  { name: 'Star', managerName: 'Uday' },
  { name: 'Subhash', managerName: 'Vikas' },
  { name: 'Sudama', managerName: 'Ajay' },
  { name: 'Sudha Provision', managerName: 'Salman' },
  { name: 'Sudha Sweets & Ice Cream', managerName: 'Vaishali' },
  { name: 'Sudhama', managerName: 'Ajay' },
  { name: 'Sukla', managerName: 'Vikas' },
  { name: 'Sumeet Coldring', managerName: 'Satish' },
  { name: 'Sunil Sir', managerName: 'Ajay' },
  { name: 'Sunlight', managerName: 'Uday' },
  { name: 'Super Point', managerName: 'Uday' },
  { name: 'Suy Monark', managerName: 'Vikas' },
  { name: 'Symphony Bar & Rest', managerName: 'Ajay' },
  { name: 'Tarang Restaurant', managerName: 'Vaishali' },
  { name: 'Thackers Caterers', managerName: 'Ajay' },
  { name: 'The Bombay Presidency Radio Club', managerName: 'Divakar' },
  { name: 'United Serices Club', managerName: 'Divakar' },
  { name: 'Urban View', managerName: 'Divakar' },
  { name: 'Vaibhav Genral', managerName: 'Vaishali' },
  { name: 'Vijay Tea', managerName: 'Divakar' },
  { name: 'Vimal Coldring', managerName: 'Vaishali' },
  { name: 'Vimal Narayan Gosavi', managerName: 'Pradeep' },
  { name: 'Vinod PCO', managerName: 'Ajay' },
  { name: 'Vrindhavan', managerName: 'Divakar' },
  { name: 'Welcome Super', managerName: 'Pradeep' },
  { name: 'Wellness Forever', managerName: 'Vaishali' },
  { name: 'West End Hotel', managerName: 'Uday' },
  { name: 'Willingdon Sport Club', managerName: 'Vaishali' },
  { name: 'Wilson College', managerName: 'Ajay' },
  { name: 'Yaduvanshi Store', managerName: 'Pradeep' },
  { name: 'Zhorashtriyan', managerName: 'Ajay' },
  { name: 'Zunka Bhakar', managerName: 'Salman' },
  { name: 'Musa Driver', managerName: 'Vaishali' },
  { name: 'Awdesh Driver (Satish)', managerName: 'Satish' }
];

async function migrateRetailers() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    // Get collection references
    const db = mongoose.connection.db;
    const retailersCollection = db.collection('retailers');
    const creditManagementCollection = db.collection('creditmanagements');
    const creditLedgerCollection = db.collection('creditledgers');
    const retailerCreditLedgerCollection = db.collection('retailercreditledgers');

    // Step 1: Count existing data
    const existingRetailers = await retailersCollection.countDocuments();
    const existingCreditMgmt = await creditManagementCollection.countDocuments();
    const existingCreditLedger = await creditLedgerCollection.countDocuments();
    
    console.log('\n📊 Current Data:');
    console.log(`   - Retailers: ${existingRetailers}`);
    console.log(`   - Credit Management entries: ${existingCreditMgmt}`);
    console.log(`   - Credit Ledger entries: ${existingCreditLedger}`);

    // Step 2: Clear existing data
    console.log('\n🗑️  Clearing existing data...');
    
    await retailersCollection.deleteMany({});
    console.log('   ✅ Cleared retailers collection');
    
    await creditManagementCollection.deleteMany({});
    console.log('   ✅ Cleared credit management collection');
    
    await creditLedgerCollection.deleteMany({});
    console.log('   ✅ Cleared credit ledger collection');

    // Also clear retailer credit ledger if exists
    try {
      await retailerCreditLedgerCollection.deleteMany({});
      console.log('   ✅ Cleared retailer credit ledger collection');
    } catch (e) {
      // Collection may not exist
    }

    // Step 3: Prepare retailer documents
    console.log('\n📝 Preparing retailer data...');
    
    const retailerDocuments = outlets.map((outlet, index) => {
      const route = managerRoutes[outlet.managerName] || 'General Route';
      return {
        name: outlet.name,
        managerName: outlet.managerName,
        address: '',
        phone: '',
        route: route,
        active: true,
        totalCreditBalance: 0,
        createdAt: new Date(),
        updatedAt: new Date()
      };
    });

    // Step 4: Insert new retailers
    console.log(`\n📥 Inserting ${retailerDocuments.length} retailers...`);
    const result = await retailersCollection.insertMany(retailerDocuments);
    console.log(`   ✅ Inserted ${result.insertedCount} retailers`);

    // Step 5: Summary by manager
    console.log('\n📊 Summary by Manager:');
    const managerCounts = {};
    outlets.forEach(outlet => {
      managerCounts[outlet.managerName] = (managerCounts[outlet.managerName] || 0) + 1;
    });
    
    Object.entries(managerCounts)
      .sort((a, b) => b[1] - a[1])
      .forEach(([manager, count]) => {
        const route = managerRoutes[manager] || 'General Route';
        console.log(`   ${manager}: ${count} outlets (${route})`);
      });

    console.log('\n✅ Migration completed successfully!');
    console.log(`   Total outlets inserted: ${retailerDocuments.length}`);

  } catch (error) {
    console.error('❌ Migration failed:', error);
    throw error;
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

// Run migration
migrateRetailers().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('Migration error:', error);
  process.exit(1);
});

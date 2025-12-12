import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// Define schemas inline
const retailerSchema = new mongoose.Schema({
  name: String,
  phone: String,
  address: String,
  partyType: { type: String, default: 'Retailer' }
}, { timestamps: true });

const wholesalerSchema = new mongoose.Schema({
  name: String,
  phone: String,
  address: String,
  partyType: { type: String, default: 'Wholesaler' }
}, { timestamps: true });

const userSchema = new mongoose.Schema({
  name: String,
  email: String,
  role: String
}, { timestamps: true });

const counterSaleOrderSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true },
  customerName: String,
  customerPhone: String,
  customerType: String,
  items: [{
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    productName: String,
    productCode: String,
    quantity: Number,
    mrp: Number,
    sellingPrice: Number,
    total: Number
  }],
  totalAmount: Number,
  status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Approved' },
  paymentStatus: { type: String, enum: ['Pending', 'Paid', 'Credited'], default: 'Credited' },
  paymentMethod: String,
  deliveryStatus: { type: String, enum: ['NotAssigned', 'Assigned', 'Delivered'], default: 'NotAssigned' },
  paymentDetails: Array,
  orderNumber: String,
  approvedAt: Date,
  approvedBy: mongoose.Schema.Types.ObjectId,
  creditManagementId: mongoose.Schema.Types.ObjectId
}, { timestamps: true });

const CounterSaleOrder = mongoose.model('CounterSaleOrder', counterSaleOrderSchema);
const Retailer = mongoose.models.Retailer || mongoose.model('Retailer', retailerSchema);
const Wholesaler = mongoose.models.Wholesaler || mongoose.model('Wholesaler', wholesalerSchema);
const User = mongoose.models.User || mongoose.model('User', userSchema);

const parties = [
  { name: 'Rajesh Stores', phone: '9100000010', type: 'Retailer' },
  { name: 'Sunita Traders', phone: '9100000011', type: 'Wholesaler' },
  { name: 'Ramesh & Sons', phone: '9100000012', type: 'Retailer' },
  { name: 'Kavita Enterprises', phone: '9100000013', type: 'Wholesaler' },
  { name: 'Suresh General Store', phone: '9100000014', type: 'Retailer' },
  { name: 'Priya Wholesale', phone: '9100000015', type: 'Wholesaler' },
  { name: 'Amit Retail Shop', phone: '9100000016', type: 'Retailer' },
  { name: 'Deepak Trading Co', phone: '9100000017', type: 'Wholesaler' },
  { name: 'Neha Mart', phone: '9100000018', type: 'Retailer' },
  { name: 'Vikas Distributors', phone: '9100000019', type: 'Wholesaler' }
];

const products = [
  { name: 'Coca Cola 300ml', code: 'CC300', mrp: 20, sp: 18 },
  { name: 'Coca Cola 600ml', code: 'CC600', mrp: 40, sp: 36 },
  { name: 'Coca Cola 1.5L', code: 'CC1500', mrp: 70, sp: 63 },
  { name: 'Sprite 300ml', code: 'SP300', mrp: 20, sp: 18 },
  { name: 'Sprite 600ml', code: 'SP600', mrp: 40, sp: 36 },
  { name: 'Fanta 300ml', code: 'FA300', mrp: 20, sp: 18 },
  { name: 'Thums Up 300ml', code: 'TU300', mrp: 20, sp: 18 },
  { name: 'Thums Up 600ml', code: 'TU600', mrp: 40, sp: 36 },
  { name: 'Maaza 600ml', code: 'MZ600', mrp: 40, sp: 36 },
  { name: 'Limca 300ml', code: 'LM300', mrp: 20, sp: 18 }
];

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomElement(arr) {
  return arr[randomInt(0, arr.length - 1)];
}

async function createOrders() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('📡 Connected to database');
    
    // Fetch existing parties from both collections
    const existingRetailers = await Retailer.find().limit(10);
    const existingWholesalers = await Wholesaler.find().limit(10);
    const existingParties = [...existingRetailers, ...existingWholesalers];
    console.log(`📋 Found ${existingParties.length} existing parties (${existingRetailers.length} retailers, ${existingWholesalers.length} wholesalers)`);
    
    const adminUser = await User.findOne({ role: 'admin' });
    const adminId = adminUser ? adminUser._id : new mongoose.Types.ObjectId();
    
    let lastOrderNum = await CounterSaleOrder.findOne().sort({ createdAt: -1 }).select('orderNumber');
    let orderCounter = 1;
    if (lastOrderNum && lastOrderNum.orderNumber) {
      const match = lastOrderNum.orderNumber.match(/CS-(\d+)/);
      if (match) orderCounter = parseInt(match[1]) + 1;
    }
    console.log(`🔢 Starting from order number: CS-${String(orderCounter).padStart(6, '0')}`);
    
    const ordersToCreate = [];
    
    for (let i = 0; i < 15; i++) {
      let party;
      if (existingParties.length > 0 && Math.random() > 0.3) {
        party = randomElement(existingParties);
      } else {
        const partyData = randomElement(parties);
        party = {
          _id: new mongoose.Types.ObjectId(),
          name: partyData.name,
          phone: partyData.phone,
          partyType: partyData.type
        };
      }
      
      const numItems = randomInt(1, 5);
      const items = [];
      let totalAmount = 0;
      
      for (let j = 0; j < numItems; j++) {
        const product = randomElement(products);
        const quantity = randomInt(5, 50);
        const sellingPrice = party.partyType === 'Wholesaler' ? product.sp - randomInt(1, 3) : product.sp;
        const total = quantity * sellingPrice;
        
        items.push({
          productId: new mongoose.Types.ObjectId(),
          productName: product.name,
          productCode: product.code,
          quantity: quantity,
          mrp: product.mrp,
          sellingPrice: sellingPrice,
          total: total
        });
        
        totalAmount += total;
      }
      
      const orderNumber = 'CS-' + String(orderCounter).padStart(6, '0');
      orderCounter++;
      
      const order = {
        customerId: party._id,
        customerName: party.name,
        customerPhone: party.phone,
        customerType: party.partyType || party.type,
        items: items,
        totalAmount: totalAmount,
        status: 'Approved',
        paymentStatus: 'Credited',
        paymentMethod: null,
        deliveryStatus: 'NotAssigned',
        paymentDetails: [],
        orderNumber: orderNumber,
        approvedAt: new Date(Date.now() - randomInt(0, 7200000)), // Random time within last 2 hours
        approvedBy: adminId
      };
      
      ordersToCreate.push(order);
    }
    
    const created = await CounterSaleOrder.insertMany(ordersToCreate);
    console.log(`\n✅ Successfully created ${created.length} counter sale orders\n`);
    
    console.log('📦 Order Summary:');
    console.log('━'.repeat(80));
    created.forEach(order => {
      console.log(`${order.orderNumber} | ${order.customerName.padEnd(25)} | ${order.customerType.padEnd(11)} | ₹${String(order.totalAmount).padStart(6)} | ${order.items.length} items`);
    });
    console.log('━'.repeat(80));
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

createOrders();

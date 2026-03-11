import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';
const schema = new mongoose.Schema(
  { customerId: mongoose.Schema.Types.ObjectId, customerName: String, customerType: String,
    transactionType: String, amount: Number, invoiceNumber: String, invoiceDate: Date,
    paymentMode: String, source: String, managerName: String,
    runningBalance: { type: Number, default: 0 }, previousBalance: { type: Number, default: 0 },
    description: String, transactionDate: { type: Date, default: null } },
  { timestamps: true }
);
schema.statics.getCurrentBalance = async function(id) {
  const last = await this.findOne({ customerId: id }, { runningBalance: 1 }).sort({ createdAt: -1 }).lean();
  return last ? last.runningBalance : 0;
};
const CL = mongoose.model('CreditLedger', schema);
await mongoose.connect(MONGODB_URI);
const inv = 'INV-110326-009';
const given = await CL.findOne({ invoiceNumber: inv, transactionType: 'CREDIT_GIVEN' }).lean();
if (!given) { console.log('NOT FOUND:', inv); process.exit(1); }
const dup = await CL.findOne({ invoiceNumber: inv, transactionType: 'CREDIT_RECEIVED' }).lean();
if (dup) { console.log('ALREADY PAID:', inv, given.customerName); process.exit(0); }
const bankDate = new Date('2026-03-10');
const prev = await CL.getCurrentBalance(given.customerId);
await CL.create({
  customerId: given.customerId, customerName: given.customerName,
  customerType: given.customerType, transactionType: 'CREDIT_RECEIVED',
  amount: -1500, invoiceNumber: inv, invoiceDate: given.invoiceDate,
  paymentMode: 'ICICI', source: 'MANUAL_ADJUSTMENT', managerName: given.managerName || '',
  runningBalance: prev + (-1500), previousBalance: prev,
  description: 'ICICI 4433 GPay — ROYAL BAR', transactionDate: bankDate, createdAt: bankDate
});
console.log('CREATED:', inv, given.customerName, 'Rs.1,500 txnDate=2026-03-10');
await mongoose.disconnect();

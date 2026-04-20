import mongoose from 'mongoose';

const denominationSchema = new mongoose.Schema({
  noteValue: { type: Number, required: true },
  noteCount: { type: Number, required: true, default: 0 },
  totalAmount: { type: Number, default: 0 }
}, { _id: false });

const manualCashEntrySchema = new mongoose.Schema({
  customerName: { type: String, required: true, trim: true },
  customerType: {
    type: String,
    enum: ['Retailer', 'Wholesaler', 'Counter Sale', 'Driver', 'Other'],
    default: 'Retailer'
  },
  driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  driverName: { type: String, trim: true, default: '' },
  date: { type: Date, required: true },
  billNumber: { type: String, trim: true, default: '' },
  loadNumber: { type: String, trim: true, default: '' },
  amount: { type: Number, required: true, min: 0 },
  denominations: { type: [denominationSchema], default: [] },
  coins: { type: Number, default: 0 },
  remarks: { type: String, trim: true, default: '' },
  createdBy: { type: String, trim: true, default: 'Admin' }
}, {
  timestamps: true
});

const ManualCashEntry = mongoose.model('ManualCashEntry', manualCashEntrySchema);
export default ManualCashEntry;

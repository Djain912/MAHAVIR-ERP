/**
 * Loader Model
 * Represents loaders who load/unload products at warehouse
 * Loaders can have 1 or 2 shifts per day
 */

import mongoose from 'mongoose';

const loaderSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Loader name is required'],
    trim: true,
    minlength: [2, 'Name must be at least 2 characters long'],
    maxlength: [100, 'Name cannot exceed 100 characters']
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    unique: true,
    trim: true,
    match: [/^[0-9]{10}$/, 'Please enter a valid 10-digit phone number']
  },
  // Number of shifts this loader works (1 or 2)
  shiftCount: {
    type: Number,
    enum: [1, 2],
    default: 2,
    required: true
  },
  // Salary calculation type:
  // 'monthly' = Fixed monthly salary / days in month = per day rate
  // 'daily'   = Fixed daily wage × days present
  salaryType: {
    type: String,
    enum: ['monthly', 'daily'],
    default: 'monthly',
    required: true
  },
  // Used when salaryType = 'monthly'
  monthlySalary: {
    type: Number,
    default: 8000,
    min: [0, 'Monthly salary cannot be negative']
  },
  // Used when salaryType = 'daily'
  dailyWage: {
    type: Number,
    default: 0,
    min: [0, 'Daily wage cannot be negative']
  },
  // Legacy field kept for backward compat (= monthlySalary)
  salary: {
    type: Number,
    default: 8000,
    min: [0, 'Salary cannot be negative']
  },
  // Month-based salary schedule. Each entry applies from its selected month
  // through the month before the next entry, including salary-type switches.
  salaryRateHistory: [{
    effectiveMonth: { type: Number, required: true, min: 1, max: 12 },
    effectiveYear: { type: Number, required: true, min: 2000 },
    salaryType: { type: String, enum: ['monthly', 'daily'], required: true },
    monthlySalary: { type: Number, default: 0, min: 0 },
    dailyWage: { type: Number, default: 0, min: 0 },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver', default: null }
  }],
  // Whether this loader works on Sundays (affects salary calculation)
  sundayWorking: {
    type: Boolean,
    default: true
  },
  active: {
    type: Boolean,
    default: true
  },
  // Optional: Additional info
  address: {
    type: String,
    trim: true
  },
  emergencyContact: {
    type: String,
    trim: true
  },
  joiningDate: {
    type: Date,
    default: Date.now
  },
  remarks: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

// Index for active loaders
loaderSchema.index({ active: 1 });
loaderSchema.index({ name: 1 });

// Keep salary field in sync with monthlySalary for backward compatibility
loaderSchema.pre('save', function(next) {
  if (this.isModified('monthlySalary')) {
    this.salary = this.monthlySalary;
  }
  next();
});

// Virtual for safe object (exclude sensitive data if any)
loaderSchema.methods.toSafeObject = function() {
  const obj = this.toObject();
  return obj;
};

const Loader = mongoose.model('Loader', loaderSchema);

export default Loader;

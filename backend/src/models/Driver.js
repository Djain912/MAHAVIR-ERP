/**
 * Driver Model
 * Represents drivers who deliver products to retailers
 * Supports Admin, Supervisor, and Driver roles
 */

import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

const driverSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Driver name is required'],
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
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters long'],
    select: false // Don't return password by default in queries
  },
  role: {
    type: String,
    enum: ['Admin', 'Supervisor', 'Driver'],
    default: 'Driver',
    required: true
  },
  mgr: {
    type: String,
    trim: true,
    default: ''
  },
  salary: {
    type: Number,
    default: 12000,
    min: [0, 'Salary cannot be negative']
  },
  // Driver salary = dailyWage × days present + commissionPerUnit × sale qty
  dailyWage: {
    type: Number,
    default: 0,
    min: [0, 'Daily wage cannot be negative']
  },
  commissionPerUnit: {
    type: Number,
    default: 0,
    min: [0, 'Commission per unit cannot be negative']
  },
  // Which sale qty to use for commission: 'both' (picklist + counter), 'picklist' only, 'counter' only
  commissionSaleSource: {
    type: String,
    enum: ['both', 'picklist', 'counter'],
    default: 'both'
  },
  active: {
    type: Boolean,
    default: true
  },
  // Credit limit for non-premium store allocations (0 = unlimited)
  creditLimit: {
    type: Number,
    default: 0,
    min: [0, 'Credit limit cannot be negative']
  },
  // RGB Bottle Variance Tracking (Cumulative)
  bottleVariance: {
    type: Number,
    default: 0,
    // Positive = Driver owes bottles (short)
    // Negative = Driver has extra bottles
    // Updated with each picklist
  },
  lastBottleUpdate: {
    type: Date
  },

  // Salary Rate History — records every change to salary-related fields
  // Each entry is a snapshot of the rates at a given effective date.
  // Used by salary calculation to apply the correct rate for each attendance day.
  salaryHistory: [{
    effectiveDate: {
      type: Date,
      required: true
    },
    dailyWage: {
      type: Number,
      default: 0
    },
    salary: {
      type: Number,
      default: 0
    },
    commissionPerUnit: {
      type: Number,
      default: 0
    },
    commissionSaleSource: {
      type: String,
      enum: ['both', 'picklist', 'counter'],
      default: 'both'
    },
    note: {
      type: String,
      default: ''
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null
    }
  }],

  // Month-based salary rate schedule. Each entry applies from the selected
  // month through the month before the next entry. This is kept separate from
  // salaryHistory so old date-based audit records remain untouched.
  salaryRateHistory: [{
    effectiveMonth: {
      type: Number,
      required: true,
      min: 1,
      max: 12
    },
    effectiveYear: {
      type: Number,
      required: true,
      min: 2000
    },
    salary: {
      type: Number,
      default: 0,
      min: 0
    },
    dailyWage: {
      type: Number,
      default: 0,
      min: 0
    },
    commissionPerUnit: {
      type: Number,
      default: 0,
      min: 0
    },
    commissionSaleSource: {
      type: String,
      enum: ['both', 'picklist', 'counter'],
      default: 'both'
    },
    changedAt: {
      type: Date,
      default: Date.now
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null
    }
  }],

  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Hash password before saving
driverSchema.pre('save', async function(next) {
  // Only hash the password if it has been modified (or is new)
  if (!this.isModified('password')) {
    return next();
  }
  
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Method to compare password for login
driverSchema.methods.comparePassword = async function(candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

// Method to get driver without sensitive data
driverSchema.methods.toSafeObject = function() {
  const driver = this.toObject();
  delete driver.password;
  return driver;
};

// Indexes for performance optimization
// Note: phone already has unique: true in schema, no need for duplicate index
driverSchema.index({ role: 1, active: 1 }); // Role-based filtering
driverSchema.index({ active: 1, createdAt: -1 }); // Active users listing
driverSchema.index({ name: 'text' }); // Text search on name

const Driver = mongoose.model('Driver', driverSchema);

export default Driver;

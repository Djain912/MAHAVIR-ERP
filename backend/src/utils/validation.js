/**
 * Validation Schemas using Joi
 * Centralized validation rules for all API endpoints
 */

import Joi from 'joi';

// Driver Validation Schemas
export const driverValidation = {
  create: Joi.object({
    name: Joi.string().min(2).max(100).required(),
    phone: Joi.string().pattern(/^[0-9]{10}$/).required(),
    password: Joi.string().min(6).required(),
    role: Joi.string().valid('Admin', 'Supervisor', 'Driver').default('Driver'),
    mgr: Joi.string().max(100).allow('').optional(),
    salary: Joi.number().min(0).optional(),
    dailyWage: Joi.number().min(0).optional(),
    commissionPerUnit: Joi.number().min(0).optional(),
    commissionSaleSource: Joi.string().valid('both', 'picklist', 'counter').optional(),
    creditLimit: Joi.number().min(0).optional()
  }),
  
  update: Joi.object({
    name: Joi.string().min(2).max(100),
    phone: Joi.string().pattern(/^[0-9]{10}$/),
    password: Joi.string().min(6).optional(),
    role: Joi.string().valid('Admin', 'Supervisor', 'Driver'),
    mgr: Joi.string().max(100).allow(''),
    active: Joi.boolean(),
    creditLimit: Joi.number().min(0)
  }).min(1),

  // Salary changes are never accepted by the ordinary user-management update.
  // A complete set of values and an effective payroll month are required.
  updateSalaryRates: Joi.object({
    effectiveMonth: Joi.number().integer().min(1).max(12).required(),
    effectiveYear: Joi.number().integer().min(2000).required(),
    salary: Joi.number().min(0).required(),
    dailyWage: Joi.number().min(0).required(),
    commissionPerUnit: Joi.number().min(0).required(),
    commissionSaleSource: Joi.string().valid('both', 'picklist', 'counter').required()
  }),
  
  updatePassword: Joi.object({
    newPassword: Joi.string().min(6).required()
  }),
  
  login: Joi.object({
    phone: Joi.string().pattern(/^[0-9]{10}$/).required(),
    password: Joi.string().required()
  })
};

export const loaderValidation = {
  updateSalaryRates: Joi.object({
    effectiveMonth: Joi.number().integer().min(1).max(12).required(),
    effectiveYear: Joi.number().integer().min(2000).required(),
    salaryType: Joi.string().valid('monthly', 'daily').required(),
    monthlySalary: Joi.number().min(0).required(),
    dailyWage: Joi.number().min(0).required()
  })
};

// Retailer Validation Schemas
export const retailerValidation = {
  create: Joi.object({
    name: Joi.string().min(2).max(200).required(),
    managerName: Joi.string().max(100).allow('').optional(),
    address: Joi.string().max(500).allow('').optional(),
    phone: Joi.string().allow('').pattern(/^[0-9]{10}$/).optional(),
    route: Joi.string().max(100).required(),
    isPremium: Joi.boolean().optional()
  }),
  
  update: Joi.object({
    name: Joi.string().min(2).max(200),
    managerName: Joi.string().max(100).allow(''),
    address: Joi.string().max(500).allow(''),
    phone: Joi.string().allow('').pattern(/^[0-9]{10}$/),
    route: Joi.string().max(100),
    active: Joi.boolean(),
    isPremium: Joi.boolean()
  }).min(1)
};

// Product Validation Schemas
export const productValidation = {
  create: Joi.object({
    name: Joi.string().max(200),
    size: Joi.string().max(50),
    pricePerUnit: Joi.number().min(0),
    headBrand: Joi.string().allow('').optional(),
    serialNumber: Joi.alternatives().try(Joi.number(), Joi.string()).allow('').optional(),
    brandName: Joi.string().allow('').optional(),
    subSrNo: Joi.alternatives().try(Joi.number(), Joi.string()).allow('').optional(),
    code: Joi.string().allow('').optional(),
    brandFullName: Joi.string().allow('').optional(),
    ml: Joi.string().allow('').optional(),
    type: Joi.string().allow('').optional(),
    brand: Joi.string().allow('').optional(),
    mrp: Joi.alternatives().try(Joi.number(), Joi.string()).allow('').optional(),
    packSize: Joi.alternatives().try(Joi.number(), Joi.string()).allow('').optional(),
    purchaseRate: Joi.number().min(0).allow('').optional(),
    gstRate: Joi.number().min(0).max(100).allow('').optional(),
    hsnCode: Joi.string().max(20).allow('').optional()
  }),
  
  update: Joi.object({
    name: Joi.string().max(200),
    size: Joi.string().max(50),
    pricePerUnit: Joi.number().min(0),
    headBrand: Joi.string().allow('').optional(),
    serialNumber: Joi.alternatives().try(Joi.number(), Joi.string()).allow('').optional(),
    brandName: Joi.string().allow('').optional(),
    subSrNo: Joi.alternatives().try(Joi.number(), Joi.string()).allow('').optional(),
    code: Joi.string().allow('').optional(),
    brandFullName: Joi.string().allow('').optional(),
    ml: Joi.string().allow('').optional(),
    type: Joi.string().allow('').optional(),
    brand: Joi.string().allow('').optional(),
    mrp: Joi.alternatives().try(Joi.number(), Joi.string()).allow('').optional(),
    packSize: Joi.alternatives().try(Joi.number(), Joi.string()).allow('').optional(),
    purchaseRate: Joi.number().min(0).allow('').optional(),
    gstRate: Joi.number().min(0).max(100).allow('').optional(),
    hsnCode: Joi.string().max(20).allow('').optional(),
    active: Joi.boolean()
  }).min(1)
};

// Stock Validation Schema - Simplified (No batch tracking)
export const stockValidation = {
  create: Joi.object({
    productId: Joi.string().regex(/^[0-9a-fA-F]{24}$/).required().messages({
      'string.pattern.base': 'Invalid product ID format',
      'any.required': 'Product is required'
    }),
    product: Joi.string().optional(), // Allow but will be mapped to productId
    quantity: Joi.number().integer().min(1).required().messages({
      'number.min': 'Quantity must be at least 1',
      'any.required': 'Quantity is required'
    }),
    // Batch tracking removed - these are now optional for backward compatibility
    batchNo: Joi.string().max(100).optional(),
    batchNumber: Joi.string().optional(),
    dateReceived: Joi.date().optional(),
    expiryDate: Joi.date().optional(),
    ratePerUnit: Joi.number().min(0).optional(),
    purchaseRate: Joi.number().min(0).required().messages({
      'number.min': 'Purchase rate cannot be negative',
      'any.required': 'Purchase rate is required'
    }),
    isDamaged: Joi.boolean().optional(),
    damageReason: Joi.string().max(500).optional(),
    damagedQuantity: Joi.number().min(0).optional()
  }),
  
  return: Joi.object({
    damageReason: Joi.string().max(500).required().messages({
      'string.max': 'Damage reason cannot exceed 500 characters',
      'any.required': 'Damage reason is required'
    }),
    damagedQuantity: Joi.number().integer().min(1).required().messages({
      'number.min': 'Damaged quantity must be at least 1',
      'any.required': 'Damaged quantity is required'
    })
  })
};

// Driver Dispatch Validation Schema
export const driverDispatchValidation = {
  create: Joi.object({
    driverId: Joi.string().regex(/^[0-9a-fA-F]{24}$/).required(),
    date: Joi.date().required(),
    items: Joi.array().items(
      Joi.object({
        productId: Joi.string().regex(/^[0-9a-fA-F]{24}$/).required(),
        quantity: Joi.number().integer().min(1).required(),
        ratePerUnit: Joi.number().min(0).optional(), // Optional - will use product's price if not provided
        itemType: Joi.string().valid('Retail', 'Wholesale').optional().default('Retail')
      })
    ).min(1).required(),
    cashDenominations: Joi.array().items(
      Joi.object({
        noteValue: Joi.number().valid(1, 2, 5, 10, 20, 50, 100, 200, 500, 2000).required(),
        noteCount: Joi.number().integer().required()
      })
    ).optional().default([]) // Allow empty array or omit entirely
  })
};

// Sale Validation Schema
export const saleValidation = {
  create: Joi.object({
    driverId: Joi.string().regex(/^[0-9a-fA-F]{24}$/).required(),
    retailerId: Joi.string().regex(/^[0-9a-fA-F]{24}$/).required(),
    dispatchId: Joi.string().regex(/^[0-9a-fA-F]{24}$/).required(),
    saleDate: Joi.date().default(Date.now),
    productsSold: Joi.array().items(
      Joi.object({
        productId: Joi.string().regex(/^[0-9a-fA-F]{24}$/).required(),
        quantity: Joi.number().integer().min(1).required(),
        ratePerUnit: Joi.number().min(0).required(),
        amount: Joi.number().min(0).required()
      })
    ).min(1).required(),
    payments: Joi.object({
      cash: Joi.number().min(0).default(0),
      cheque: Joi.array().items(
        Joi.object({
          chequeNumber: Joi.string().required(),
          amount: Joi.number().min(0).required(),
          photoUrl: Joi.string().uri().required()
        })
      ).default([]),
      credit: Joi.number().min(0).default(0)
    }).required(),
    totalAmount: Joi.number().min(0).required(),
    totalPaid: Joi.number().min(0).required(),
    emptyBottlesReturned: Joi.number().integer().min(0).default(0),
    geoLocation: Joi.object({
      latitude: Joi.number().min(-90).max(90),
      longitude: Joi.number().min(-180).max(180)
    }).optional()
  })
};

// Report Query Validation
export const reportValidation = {
  dateRange: Joi.object({
    startDate: Joi.date().required(),
    endDate: Joi.date().min(Joi.ref('startDate')).required(),
    driverId: Joi.string().regex(/^[0-9a-fA-F]{24}$/).optional()
  })
};

/**
 * Retailer Credit Ledger Controller
 * Handles credit tracking for retailers
 */

import RetailerCreditLedger from '../models/RetailerCreditLedger.js';
import Retailer from '../models/Retailer.js';

/**
 * Get credit ledger history for a retailer
 */
export const getRetailerCreditHistory = async (req, res, next) => {
  try {
    const { retailerId } = req.params;
    const limit = parseInt(req.query.limit) || 50;
    
    // Validate retailer exists
    const retailer = await Retailer.findById(retailerId);
    if (!retailer) {
      return res.status(404).json({
        success: false,
        message: 'Retailer not found'
      });
    }
    
    // Get transaction history
    const history = await RetailerCreditLedger.getRetailerHistory(retailerId, limit);
    
    // Get current outstanding balance
    const outstandingBalance = await RetailerCreditLedger.getOutstandingBalance(retailerId);
    
    res.status(200).json({
      success: true,
      data: {
        retailer: {
          id: retailer._id,
          name: retailer.name,
          phone: retailer.phone,
          route: retailer.route
        },
        outstandingBalance,
        transactions: history
      }
    });
  } catch (error) {
    console.error('❌ Error getting retailer credit history:', error);
    next(error);
  }
};

/**
 * Get all retailers with outstanding credits
 */
export const getAllOutstandingCredits = async (req, res, next) => {
  try {
    const outstanding = await RetailerCreditLedger.getAllOutstanding();
    
    // Calculate summary
    const summary = {
      totalRetailers: outstanding.length,
      totalOutstanding: outstanding.reduce((sum, r) => sum + r.outstandingBalance, 0),
      totalCreditGiven: outstanding.reduce((sum, r) => sum + r.totalCreditGiven, 0),
      totalCreditReceived: outstanding.reduce((sum, r) => sum + r.totalCreditReceived, 0)
    };
    
    res.status(200).json({
      success: true,
      data: {
        summary,
        retailers: outstanding
      }
    });
  } catch (error) {
    console.error('❌ Error getting outstanding credits:', error);
    next(error);
  }
};

/**
 * Get outstanding balance for a specific retailer
 */
export const getRetailerOutstandingBalance = async (req, res, next) => {
  try {
    const { retailerId } = req.params;
    
    const balance = await RetailerCreditLedger.getOutstandingBalance(retailerId);
    
    res.status(200).json({
      success: true,
      data: {
        retailerId,
        outstandingBalance: balance
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Manual adjustment to credit ledger (Admin only)
 */
export const createManualAdjustment = async (req, res, next) => {
  try {
    const { retailerId, amount, description, notes } = req.body;
    const userId = req.user._id;
    
    // Validate retailer exists
    const retailer = await Retailer.findById(retailerId);
    if (!retailer) {
      return res.status(404).json({
        success: false,
        message: 'Retailer not found'
      });
    }
    
    // Create adjustment entry
    const adjustment = new RetailerCreditLedger({
      retailerId,
      retailerName: retailer.name,
      collectionId: null,
      driverId: req.user._id, // Admin making adjustment
      driverName: req.user.name || 'Admin',
      transactionType: 'Manual Adjustment',
      amount: Math.abs(amount), // Store as positive
      description: description || 'Manual credit adjustment',
      transactionDate: new Date(),
      notes: notes || '',
      createdBy: userId
    });
    
    await adjustment.save();
    
    console.log(`✅ Manual adjustment created for ${retailer.name}: ₹${amount}. New balance: ₹${adjustment.runningBalance}`);
    
    res.status(201).json({
      success: true,
      message: 'Manual adjustment created successfully',
      data: {
        adjustment,
        newBalance: adjustment.runningBalance
      }
    });
  } catch (error) {
    console.error('❌ Error creating manual adjustment:', error);
    next(error);
  }
};

/**
 * Get credit ledger summary by date range
 */
export const getCreditLedgerSummary = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    
    const matchQuery = {};
    if (startDate && endDate) {
      matchQuery.transactionDate = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }
    
    const summary = await RetailerCreditLedger.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: '$transactionType',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);
    
    res.status(200).json({
      success: true,
      data: summary
    });
  } catch (error) {
    console.error('❌ Error getting credit ledger summary:', error);
    next(error);
  }
};

export default {
  getRetailerCreditHistory,
  getAllOutstandingCredits,
  getRetailerOutstandingBalance,
  createManualAdjustment,
  getCreditLedgerSummary
};

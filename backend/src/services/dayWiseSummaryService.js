/**
 * Day-Wise Summary Service
 * Aggregates collections, cheques, credits by date ranges
 * Provides day-wise breakdown for business intelligence
 */

import CashCollection from '../models/CashCollection.js';
import ChequeManagement from '../models/ChequeManagement.js';
import CreditManagement from '../models/CreditManagement.js';
import RetailerCreditLedger from '../models/RetailerCreditLedger.js';
import mongoose from 'mongoose';

/**
 * Get day-wise cash collection summary
 * @param {Date} startDate - Start date for range
 * @param {Date} endDate - End date for range
 * @param {String} driverId - Optional filter by driver
 * @returns {Array} Day-wise summary
 */
export const getDayWiseCashSummary = async (startDate, endDate, driverId = null) => {
  try {
    const match = {
      collectionDate: {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      },
      status: { $ne: 'Cancelled' }
    };
    
    if (driverId) {
      match.driverId = new mongoose.Types.ObjectId(driverId);
    }
    
    const summary = await CashCollection.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$collectionDate' }
          },
          totalCollections: { $sum: 1 },
          totalCash: { $sum: '$totalCashCollected' },
          totalCheque: { $sum: '$totalChequeReceived' },
          totalCredit: { $sum: '$totalCreditGiven' },
          totalCreditReceived: { $sum: '$creditReceivedCash' },
          totalBounceReceived: { $sum: '$bounceReceivedCash' },
          expectedCash: { $sum: '$expectedCashCalculated' },
          cashDifference: { $sum: '$cashDifference' },
          netSale: { $sum: '$netSale' },
          pendingCash: { $sum: '$pendingCash' },
          pendingCheques: { $sum: '$pendingCheques' },
          pendingCredits: { $sum: '$pendingCredits' },
          overallPending: { $sum: '$overallPendingAmount' },
          drivers: { $addToSet: '$driverName' }
        }
      },
      { $sort: { _id: 1 } }
    ]);
    
    return summary.map(day => ({
      date: day._id,
      totalCollections: day.totalCollections,
      totalCash: day.totalCash || 0,
      totalCheque: day.totalCheque || 0,
      totalCredit: day.totalCredit || 0,
      totalCreditReceived: day.totalCreditReceived || 0,
      totalBounceReceived: day.totalBounceReceived || 0,
      expectedCash: day.expectedCash || 0,
      cashDifference: day.cashDifference || 0,
      netSale: day.netSale || 0,
      pendingCash: day.pendingCash || 0,
      pendingCheques: day.pendingCheques || 0,
      pendingCredits: day.pendingCredits || 0,
      overallPending: day.overallPending || 0,
      drivers: day.drivers
    }));
  } catch (error) {
    console.error('Error in getDayWiseCashSummary:', error);
    throw error;
  }
};

/**
 * Get day-wise cheque summary
 * @param {Date} startDate - Start date for range
 * @param {Date} endDate - End date for range
 * @param {String} status - Optional filter by status
 * @returns {Array} Day-wise cheque summary
 */
export const getDayWiseChequeSummary = async (startDate, endDate, status = null) => {
  try {
    const match = {
      depositDate: {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      }
    };
    
    if (status) {
      match.status = status;
    }
    
    const summary = await ChequeManagement.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$depositDate' }
          },
          totalCheques: { $sum: 1 },
          totalAmount: { $sum: '$amount' },
          pending: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Pending'] }, '$amount', 0]
            }
          },
          pendingCount: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0]
            }
          },
          deposited: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Deposited'] }, '$amount', 0]
            }
          },
          depositedCount: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Deposited'] }, 1, 0]
            }
          },
          cleared: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Cleared'] }, '$amount', 0]
            }
          },
          clearedCount: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Cleared'] }, 1, 0]
            }
          },
          bounced: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Bounced'] }, '$amount', 0]
            }
          },
          bouncedCount: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Bounced'] }, 1, 0]
            }
          },
          outstandingBounces: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$status', 'Bounced'] }, { $gt: ['$outstandingAmount', 0] }] },
                '$outstandingAmount',
                0
              ]
            }
          }
        }
      },
      { $sort: { _id: 1 } }
    ]);
    
    return summary.map(day => ({
      date: day._id,
      totalCheques: day.totalCheques,
      totalAmount: day.totalAmount || 0,
      pending: {
        amount: day.pending || 0,
        count: day.pendingCount || 0
      },
      deposited: {
        amount: day.deposited || 0,
        count: day.depositedCount || 0
      },
      cleared: {
        amount: day.cleared || 0,
        count: day.clearedCount || 0
      },
      bounced: {
        amount: day.bounced || 0,
        count: day.bouncedCount || 0,
        outstanding: day.outstandingBounces || 0
      }
    }));
  } catch (error) {
    console.error('Error in getDayWiseChequeSummary:', error);
    throw error;
  }
};

/**
 * Get day-wise credit summary
 * @param {Date} startDate - Start date for range
 * @param {Date} endDate - End date for range
 * @param {String} partyType - Optional filter ('Retailer' or 'Wholesaler')
 * @returns {Array} Day-wise credit summary
 */
export const getDayWiseCreditSummary = async (startDate, endDate, partyType = null) => {
  try {
    const match = {
      transactionDate: {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      }
    };
    
    if (partyType) {
      match.partyType = partyType;
    }
    
    const summary = await RetailerCreditLedger.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$transactionDate' }
          },
          totalTransactions: { $sum: 1 },
          creditGiven: {
            $sum: {
              $cond: [
                { $eq: ['$transactionType', 'Credit Given'] },
                '$amount',
                0
              ]
            }
          },
          creditGivenCount: {
            $sum: {
              $cond: [{ $eq: ['$transactionType', 'Credit Given'] }, 1, 0]
            }
          },
          paymentReceived: {
            $sum: {
              $cond: [
                { $eq: ['$transactionType', 'Payment Received'] },
                '$amount',
                0
              ]
            }
          },
          paymentReceivedCount: {
            $sum: {
              $cond: [{ $eq: ['$transactionType', 'Payment Received'] }, 1, 0]
            }
          },
          bounceRecovery: {
            $sum: {
              $cond: [
                { $eq: ['$transactionType', 'Bounce Recovery'] },
                '$amount',
                0
              ]
            }
          },
          bounceRecoveryCount: {
            $sum: {
              $cond: [{ $eq: ['$transactionType', 'Bounce Recovery'] }, 1, 0]
            }
          },
          parties: { $addToSet: '$shopName' }
        }
      },
      { $sort: { _id: 1 } }
    ]);
    
    return summary.map(day => ({
      date: day._id,
      totalTransactions: day.totalTransactions,
      creditGiven: {
        amount: day.creditGiven || 0,
        count: day.creditGivenCount || 0
      },
      paymentReceived: {
        amount: day.paymentReceived || 0,
        count: day.paymentReceivedCount || 0
      },
      bounceRecovery: {
        amount: day.bounceRecovery || 0,
        count: day.bounceRecoveryCount || 0
      },
      netCredit: (day.creditGiven || 0) - (day.paymentReceived || 0) - (day.bounceRecovery || 0),
      parties: day.parties
    }));
  } catch (error) {
    console.error('Error in getDayWiseCreditSummary:', error);
    throw error;
  }
};

/**
 * Get overall pending amounts across the system
 * @returns {Object} Overall pending summary
 */
export const getOverallPendingSummary = async () => {
  try {
    // Run all 4 aggregates in parallel — independent queries across different collections
    const [cashPending, chequePending, bouncedPending, creditOutstanding] = await Promise.all([
      // Pending from cash collections
      CashCollection.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        {
          $group: {
            _id: null,
            totalPendingCash: { $sum: '$pendingCash' },
            totalPendingCheques: { $sum: '$pendingCheques' },
            totalPendingCredits: { $sum: '$pendingCredits' },
            totalPendingBounces: { $sum: '$pendingBounces' },
            totalPendingRGB: { $sum: '$pendingRGB' },
            overallPending: { $sum: '$overallPendingAmount' },
            collectionsCount: { $sum: 1 }
          }
        }
      ]),
      // Pending cheques from cheque management
      ChequeManagement.aggregate([
        { $match: { status: { $in: ['Pending', 'Deposited'] } } },
        {
          $group: {
            _id: null,
            totalPendingAmount: { $sum: '$amount' },
            totalCount: { $sum: 1 }
          }
        }
      ]),
      // Bounced cheques with outstanding
      ChequeManagement.aggregate([
        { $match: { status: 'Bounced', outstandingAmount: { $gt: 0 } } },
        {
          $group: {
            _id: null,
            totalOutstanding: { $sum: '$outstandingAmount' },
            totalCount: { $sum: 1 }
          }
        }
      ]),
      // Credit outstanding
      CreditManagement.aggregate([
        {
          $match: {
            outstandingBalance: { $gt: 0 },
            creditStatus: { $ne: 'Cleared' }
          }
        },
        {
          $group: {
            _id: null,
            totalOutstanding: { $sum: '$outstandingBalance' },
            totalParties: { $sum: 1 },
            overdueAmount: { $sum: '$overdueAmount' },
            overdueCount: {
              $sum: {
                $cond: [{ $gt: ['$daysPastDue', 0] }, 1, 0]
              }
            }
          }
        }
      ])
    ]);
    
    const cash = cashPending[0] || {};
    const cheques = chequePending[0] || {};
    const bounces = bouncedPending[0] || {};
    const credits = creditOutstanding[0] || {};
    
    return {
      pendingCash: {
        amount: cash.totalPendingCash || 0,
        collections: cash.collectionsCount || 0
      },
      pendingCheques: {
        amount: cheques.totalPendingAmount || 0,
        count: cheques.totalCount || 0
      },
      pendingBounces: {
        amount: bounces.totalOutstanding || 0,
        count: bounces.totalCount || 0
      },
      pendingCredits: {
        amount: credits.totalOutstanding || 0,
        parties: credits.totalParties || 0,
        overdueAmount: credits.overdueAmount || 0,
        overdueParties: credits.overdueCount || 0
      },
      pendingRGB: {
        amount: cash.totalPendingRGB || 0
      },
      overallPending: (cash.overallPending || 0) + 
                      (cheques.totalPendingAmount || 0) + 
                      (bounces.totalOutstanding || 0),
      summary: {
        totalCash: cash.totalPendingCash || 0,
        totalCheques: cheques.totalPendingAmount || 0,
        totalBounces: bounces.totalOutstanding || 0,
        totalCredits: credits.totalOutstanding || 0,
        totalRGB: cash.totalPendingRGB || 0,
        grandTotal: (cash.overallPending || 0) + 
                    (cheques.totalPendingAmount || 0) + 
                    (bounces.totalOutstanding || 0) +
                    (credits.totalOutstanding || 0)
      }
    };
  } catch (error) {
    console.error('Error in getOverallPendingSummary:', error);
    throw error;
  }
};

/**
 * Get day-wise details for a specific collection
 * @param {String} collectionId - Collection ID
 * @returns {Object} Detailed breakdown
 */
export const getCollectionDayWiseDetails = async (collectionId) => {
  try {
    const collection = await CashCollection.findById(collectionId)
      .populate('driverId', 'name phone')
      .lean();
    
    if (!collection) {
      throw new Error('Collection not found');
    }
    
    // Fetch cheques and credit transactions in parallel — independent queries
    const [cheques, credits] = await Promise.all([
      ChequeManagement.find({ collectionId }).select('chequeNumber amount status bankName depositDate').lean(),
      RetailerCreditLedger.find({ collectionId }).select('shopName transactionType amount transactionDate').lean()
    ]);
    
    return {
      collection,
      cheques,
      credits,
      summary: {
        totalCash: collection.totalCashCollected || 0,
        totalCheques: cheques.reduce((sum, c) => sum + c.amount, 0),
        totalCredits: collection.totalCreditGiven || 0,
        expectedCash: collection.expectedCashCalculated || 0,
        cashDifference: collection.cashDifference || 0,
        netSale: collection.netSale || 0,
        pendingAmount: collection.overallPendingAmount || 0
      }
    };
  } catch (error) {
    console.error('Error in getCollectionDayWiseDetails:', error);
    throw error;
  }
};

export default {
  getDayWiseCashSummary,
  getDayWiseChequeSummary,
  getDayWiseCreditSummary,
  getOverallPendingSummary,
  getCollectionDayWiseDetails
};

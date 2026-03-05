/**
 * Collection Segregation Service
 * Handles segregation of driver collections into:
 * - Cheques (auto-creates in ChequeManagement)
 * - Credits (updates RetailerCreditLedger)
 * - Online payments
 * - Bounce recoveries
 */

import CashCollection from '../models/CashCollection.js';
import ChequeManagement from '../models/ChequeManagement.js';
import RetailerCreditLedger from '../models/RetailerCreditLedger.js';
import Retailer from '../models/Retailer.js';
import mongoose from 'mongoose';

/**
 * Segregate a collection into cheques, credits, online payments, bounces
 */
export const segregateCollection = async (collectionId, segregationData, userId) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    // Get the collection
    const collection = await CashCollection.findById(collectionId)
      .populate('driverId', 'name phone')
      .session(session);
    
    if (!collection) {
      throw new Error('Collection not found');
    }
    
    if (collection.segregationStatus === 'Fully Segregated') {
      throw new Error('Collection already fully segregated');
    }
    
    const results = {
      cheques: [],
      credits: [],
      online: [],
      bounces: [],
      errors: []
    };
    
    // ============================================
    // 1. PROCESS CHEQUE ASSIGNMENTS
    // ============================================
    if (segregationData.cheques && segregationData.cheques.length > 0) {
      for (const cheque of segregationData.cheques) {
        try {
          // Validate retailer exists
          const retailer = await Retailer.findById(cheque.retailerId).session(session);
          if (!retailer) {
            results.errors.push(`Retailer not found for cheque ${cheque.chequeNumber}`);
            continue;
          }
          
          // Create cheque in ChequeManagement
          const chequeRecord = new ChequeManagement({
            chequeNumber: cheque.chequeNumber,
            amount: cheque.amount,
            depositDate: cheque.chequeDate,
            bankName: cheque.bankName,
            retailerId: cheque.retailerId,
            driverId: collection.driverId._id,
            collectionId: collection._id,
            source: 'Direct Collection',
            autoCreated: true,
            createdFrom: 'Driver Collection Segregation',
            status: 'Pending',
            chequePhotoUrl: cheque.chequePhotoUrl || 'placeholder-cheque-photo.jpg'
          });
          
          await chequeRecord.save({ session });
          
          // Add to collection's cheque assignments
          collection.chequeAssignments.push({
            amount: cheque.amount,
            chequeNumber: cheque.chequeNumber,
            bankName: cheque.bankName,
            chequeDate: cheque.chequeDate,
            retailerId: cheque.retailerId,
            retailerName: retailer.name,
            chequeManagementId: chequeRecord._id,
            assignedAt: new Date(),
            assignedBy: userId
          });
          
          results.cheques.push({
            chequeNumber: cheque.chequeNumber,
            amount: cheque.amount,
            retailer: retailer.name,
            chequeManagementId: chequeRecord._id
          });
          
          console.log(`✅ Cheque ${cheque.chequeNumber} assigned to ${retailer.name} and created in Cheque Management`);
        } catch (error) {
          results.errors.push(`Error processing cheque ${cheque.chequeNumber}: ${error.message}`);
          console.error(`❌ Error processing cheque ${cheque.chequeNumber}:`, error);
        }
      }
    }
    
    // ============================================
    // 2. PROCESS CREDIT ASSIGNMENTS
    // ============================================
    if (segregationData.credits && segregationData.credits.length > 0) {
      for (const credit of segregationData.credits) {
        try {
          // Validate retailer exists
          const retailer = await Retailer.findById(credit.retailerId).session(session);
          if (!retailer) {
            results.errors.push(`Retailer not found for credit of ₹${credit.amount}`);
            continue;
          }
          
          // Create credit ledger entry
          const ledgerEntry = new RetailerCreditLedger({
            retailerId: credit.retailerId,
            retailerName: retailer.name,
            collectionId: collection._id,
            driverId: collection.driverId._id,
            driverName: collection.driverId.name,
            transactionType: credit.type, // 'Credit Given' or 'Credit Received'
            amount: credit.amount,
            description: `${credit.type} via driver collection`,
            transactionDate: collection.collectionDate,
            notes: credit.notes || '',
            createdBy: userId
          });
          
          await ledgerEntry.save({ session });
          
          // Add to collection's credit assignments
          collection.creditAssignments.push({
            amount: credit.amount,
            retailerId: credit.retailerId,
            retailerName: retailer.name,
            type: credit.type,
            paymentMode: credit.paymentMode || 'Cash',
            notes: credit.notes || '',
            assignedAt: new Date(),
            assignedBy: userId
          });
          
          results.credits.push({
            type: credit.type,
            amount: credit.amount,
            retailer: retailer.name,
            newBalance: ledgerEntry.runningBalance
          });
          
          console.log(`✅ ${credit.type} of ₹${credit.amount} assigned to ${retailer.name}. New balance: ₹${ledgerEntry.runningBalance}`);
        } catch (error) {
          results.errors.push(`Error processing credit for ${credit.retailerId}: ${error.message}`);
          console.error(`❌ Error processing credit:`, error);
        }
      }
    }
    
    // ============================================
    // 3. PROCESS ONLINE PAYMENT ASSIGNMENTS
    // ============================================
    if (segregationData.online && segregationData.online.length > 0) {
      for (const online of segregationData.online) {
        try {
          // Validate retailer exists
          const retailer = await Retailer.findById(online.retailerId).session(session);
          if (!retailer) {
            results.errors.push(`Retailer not found for online payment of ₹${online.amount}`);
            continue;
          }
          
          // Add to collection's online assignments
          collection.onlineAssignments.push({
            amount: online.amount,
            retailerId: online.retailerId,
            retailerName: retailer.name,
            paymentMode: online.paymentMode,
            transactionId: online.transactionId || '',
            assignedAt: new Date(),
            assignedBy: userId
          });
          
          results.online.push({
            amount: online.amount,
            retailer: retailer.name,
            paymentMode: online.paymentMode,
            transactionId: online.transactionId
          });
          
          console.log(`✅ Online payment of ₹${online.amount} (${online.paymentMode}) assigned to ${retailer.name}`);
        } catch (error) {
          results.errors.push(`Error processing online payment: ${error.message}`);
          console.error(`❌ Error processing online payment:`, error);
        }
      }
    }
    
    // ============================================
    // 4. PROCESS BOUNCE RECOVERIES
    // ============================================
    if (segregationData.bounces && segregationData.bounces.length > 0) {
      for (const bounce of segregationData.bounces) {
        try {
          // Validate retailer exists
          const retailer = await Retailer.findById(bounce.retailerId).session(session);
          if (!retailer) {
            results.errors.push(`Retailer not found for bounce recovery of ₹${bounce.amount}`);
            continue;
          }
          
          // Add to collection's bounce assignments
          collection.bounceAssignments.push({
            amount: bounce.amount,
            chequeNumber: bounce.chequeNumber || '',
            retailerId: bounce.retailerId,
            retailerName: retailer.name,
            bounceDate: bounce.bounceDate || new Date(),
            bounceReason: bounce.bounceReason || '',
            recoveryType: bounce.recoveryType,
            assignedAt: new Date(),
            assignedBy: userId
          });
          
          // Create credit ledger entry for bounce recovery (reduces outstanding)
          const ledgerEntry = new RetailerCreditLedger({
            retailerId: bounce.retailerId,
            retailerName: retailer.name,
            collectionId: collection._id,
            driverId: collection.driverId._id,
            driverName: collection.driverId.name,
            transactionType: 'Bounce Recovery',
            amount: bounce.amount,
            description: `Bounce recovery via ${bounce.recoveryType}`,
            referenceNumber: bounce.chequeNumber || '',
            transactionDate: collection.collectionDate,
            notes: `Cheque bounced: ${bounce.bounceReason || 'No reason provided'}`,
            createdBy: userId
          });
          
          await ledgerEntry.save({ session });
          
          results.bounces.push({
            amount: bounce.amount,
            retailer: retailer.name,
            recoveryType: bounce.recoveryType,
            newBalance: ledgerEntry.runningBalance
          });
          
          console.log(`✅ Bounce recovery of ₹${bounce.amount} (${bounce.recoveryType}) from ${retailer.name}. New balance: ₹${ledgerEntry.runningBalance}`);
        } catch (error) {
          results.errors.push(`Error processing bounce recovery: ${error.message}`);
          console.error(`❌ Error processing bounce recovery:`, error);
        }
      }
    }
    
    // ============================================
    // 5. UPDATE SEGREGATION STATUS
    // ============================================
    
    // Calculate total assigned amounts
    const totalChequesAssigned = collection.chequeAssignments.reduce((sum, c) => sum + c.amount, 0);
    const totalCreditsAssigned = collection.creditAssignments.reduce((sum, c) => sum + c.amount, 0);
    const totalOnlineAssigned = collection.onlineAssignments.reduce((sum, o) => sum + o.amount, 0);
    const totalBouncesAssigned = collection.bounceAssignments.reduce((sum, b) => sum + b.amount, 0);
    
    const totalAssigned = totalChequesAssigned + totalCreditsAssigned + totalOnlineAssigned + totalBouncesAssigned;
    const totalToSegregateItems = [
      collection.totalChequeReceived > 0 ? 1 : 0,
      collection.totalCreditGiven > 0 ? 1 : 0,
      collection.totalOnlineReceived > 0 ? 1 : 0,
      (collection.bounceReceivedCash > 0 || collection.bounceReceivedCheque > 0) ? 1 : 0
    ].reduce((a, b) => a + b, 0);
    
    const segregatedItems = [
      collection.chequeAssignments.length > 0 ? 1 : 0,
      collection.creditAssignments.length > 0 ? 1 : 0,
      collection.onlineAssignments.length > 0 ? 1 : 0,
      collection.bounceAssignments.length > 0 ? 1 : 0
    ].reduce((a, b) => a + b, 0);
    
    if (segregatedItems === 0) {
      collection.segregationStatus = 'Pending';
    } else if (segregatedItems < totalToSegregateItems) {
      collection.segregationStatus = 'Partially Segregated';
    } else {
      collection.segregationStatus = 'Fully Segregated';
    }
    
    collection.segregatedAt = new Date();
    collection.segregatedBy = userId;
    
    await collection.save({ session });
    
    // Commit transaction
    await session.commitTransaction();
    
    console.log(`✅ Collection segregation completed. Status: ${collection.segregationStatus}`);
    
    return {
      success: true,
      collectionId: collection._id,
      segregationStatus: collection.segregationStatus,
      summary: {
        chequesProcessed: results.cheques.length,
        creditsProcessed: results.credits.length,
        onlineProcessed: results.online.length,
        bouncesProcessed: results.bounces.length,
        errors: results.errors.length
      },
      details: results
    };
    
  } catch (error) {
    await session.abortTransaction();
    console.error('❌ Error in segregateCollection:', error);
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Get segregation status for a collection
 */
export const getSegregationStatus = async (collectionId) => {
  const collection = await CashCollection.findById(collectionId)
    .populate('chequeAssignments.retailerId', 'name phone route')
    .populate('creditAssignments.retailerId', 'name phone route')
    .populate('onlineAssignments.retailerId', 'name phone route')
    .populate('bounceAssignments.retailerId', 'name phone route')
    .populate('chequeAssignments.chequeManagementId', 'status clearedAt bouncedAt')
    .lean();
  
  if (!collection) {
    throw new Error('Collection not found');
  }
  
  return {
    collectionId: collection._id,
    segregationStatus: collection.segregationStatus,
    segregatedAt: collection.segregatedAt,
    segregatedBy: collection.segregatedBy,
    totals: {
      totalChequeReceived: collection.totalChequeReceived,
      totalCreditGiven: collection.totalCreditGiven,
      totalOnlineReceived: collection.totalOnlineReceived,
      totalBounceReceived: (collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0)
    },
    assignments: {
      cheques: collection.chequeAssignments,
      credits: collection.creditAssignments,
      online: collection.onlineAssignments,
      bounces: collection.bounceAssignments
    }
  };
};

export default {
  segregateCollection,
  getSegregationStatus
};

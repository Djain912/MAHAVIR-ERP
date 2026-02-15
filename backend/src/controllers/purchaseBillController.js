/**
 * Purchase Bill Controller
 * Handles HTTP requests for bill-wise stock management
 */

import * as purchaseBillService from '../services/purchaseBillService.js';

/**
 * Create a new purchase bill
 * POST /api/purchase-bills
 */
export const createPurchaseBill = async (req, res) => {
  try {
    const result = await purchaseBillService.createPurchaseBill(req.body, req.user._id);
    res.status(201).json(result);
  } catch (error) {
    console.error('❌ Error creating purchase bill:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Get all purchase bills
 * GET /api/purchase-bills
 */
export const getAllPurchaseBills = async (req, res) => {
  try {
    const result = await purchaseBillService.getAllPurchaseBills(req.query);
    res.status(200).json(result);
  } catch (error) {
    console.error('❌ Error fetching purchase bills:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Get purchase bill by ID
 * GET /api/purchase-bills/:id
 */
export const getPurchaseBillById = async (req, res) => {
  try {
    const result = await purchaseBillService.getPurchaseBillById(req.params.id);
    res.status(200).json(result);
  } catch (error) {
    console.error('❌ Error fetching purchase bill:', error);
    res.status(404).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Return pieces from a bill item
 * POST /api/purchase-bills/:id/return/:itemIndex
 */
export const returnPiecesFromBill = async (req, res) => {
  try {
    const { id, itemIndex } = req.params;
    const result = await purchaseBillService.returnPiecesFromBill(
      id,
      parseInt(itemIndex),
      req.body,
      req.user._id
    );
    res.status(200).json(result);
  } catch (error) {
    console.error('❌ Error processing return:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Get purchase summary by product
 * GET /api/purchase-bills/summary/by-product
 */
export const getPurchaseSummaryByProduct = async (req, res) => {
  try {
    const result = await purchaseBillService.getPurchaseSummaryByProduct();
    res.status(200).json(result);
  } catch (error) {
    console.error('❌ Error fetching purchase summary:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Get bill statistics
 * GET /api/purchase-bills/stats
 */
export const getBillStats = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const result = await purchaseBillService.getBillStats(startDate, endDate);
    res.status(200).json(result);
  } catch (error) {
    console.error('❌ Error fetching bill stats:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Delete a purchase bill
 * DELETE /api/purchase-bills/:id
 */
export const deletePurchaseBill = async (req, res) => {
  try {
    const result = await purchaseBillService.deletePurchaseBill(req.params.id, req.user._id);
    res.status(200).json(result);
  } catch (error) {
    console.error('❌ Error deleting purchase bill:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Standalone return: return any product (not tied to a bill item)
 * POST /api/purchase-bills/return-standalone
 */
export const returnProductStandalone = async (req, res) => {
  try {
    const result = await purchaseBillService.returnProductStandalone(req.body, req.user._id);
    res.status(200).json(result);
  } catch (error) {
    console.error('❌ Error processing standalone return:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }};

/**
 * Return any product within an existing purchase bill
 * POST /api/purchase-bills/:id/return-product
 */
export const returnAnyProductInBill = async (req, res) => {
  try {
    const result = await purchaseBillService.returnAnyProductInBill(req.params.id, req.body, req.user._id);
    res.status(200).json(result);
  } catch (error) {
    console.error('\u274c Error processing in-bill return:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }};

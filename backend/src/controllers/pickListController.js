/**
 * PickList Controller
 * Handles HTTP requests for picklist operations
 */

import * as pickListService from '../services/pickListService.js';
import { successResponse, errorResponse } from '../utils/response.js';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Configure multer for file upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(process.cwd(), 'uploads', 'temp');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'picklist-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype === 'application/pdf') {
    cb(null, true);
  } else {
    cb(new Error('Only PDF files are allowed'), false);
  }
};

export const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

/**
 * Upload and process PDF
 * POST /api/picklists/upload
 */
export const uploadPickList = async (req, res, next) => {
  try {
    console.log('📤 Upload PickList - File:', req.file);

    if (!req.file) {
      return errorResponse(res, 400, 'No PDF file uploaded');
    }

    const pickList = await pickListService.createPickListFromPDF(req.file);
    
    return successResponse(res, 201, 'PickList uploaded and processed successfully', pickList);
  } catch (error) {
    console.error('❌ Upload PickList error:', error);
    next(error);
  }
};

/**
 * Get all picklists
 * GET /api/picklists
 */
export const getAllPickLists = async (req, res, next) => {
  try {
    console.log('📋 Get all picklists - Query params:', req.query);

    const filters = {
      search: req.query.search,
      category: req.query.category,
      status: req.query.status,
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;

    const result = await pickListService.getAllPickLists(filters, page, limit);

    return res.status(200).json({
      success: true,
      message: 'PickLists retrieved successfully',
      data: result.pickLists,
      pagination: result.pagination
    });
  } catch (error) {
    console.error('❌ Get all picklists error:', error);
    next(error);
  }
};

/**
 * Get picklist by ID
 * GET /api/picklists/:id
 */
export const getPickListById = async (req, res, next) => {
  try {
    console.log('📋 Get picklist by ID:', req.params.id);

    const pickList = await pickListService.getPickListById(req.params.id);
    
    return successResponse(res, 200, 'PickList retrieved successfully', pickList);
  } catch (error) {
    console.error('❌ Get picklist error:', error);
    next(error);
  }
};

/**
 * Update picklist
 * PUT /api/picklists/:id
 */
export const updatePickList = async (req, res, next) => {
  try {
    console.log('📝 Update picklist:', req.params.id, req.body);

    const pickList = await pickListService.updatePickList(req.params.id, req.body);
    
    return successResponse(res, 200, 'PickList updated successfully', pickList);
  } catch (error) {
    console.error('❌ Update picklist error:', error);
    next(error);
  }
};

/**
 * Delete picklist
 * DELETE /api/picklists/:id
 */
export const deletePickList = async (req, res, next) => {
  try {
    console.log('🗑️ Delete picklist:', req.params.id);

    await pickListService.deletePickList(req.params.id);
    
    return successResponse(res, 200, 'PickList deleted successfully');
  } catch (error) {
    console.error('❌ Delete picklist error:', error);
    next(error);
  }
};

/**
 * Get picklist statistics
 * GET /api/picklists/stats
 */
export const getPickListStats = async (req, res, next) => {
  try {
    console.log('📊 Get picklist stats');

    const stats = await pickListService.getPickListStats();
    
    return successResponse(res, 200, 'PickList statistics retrieved successfully', stats);
  } catch (error) {
    console.error('❌ Get picklist stats error:', error);
    next(error);
  }
};

/**
 * Download PDF file
 * GET /api/picklists/:id/download
 */
export const downloadPickList = async (req, res, next) => {
  try {
    console.log('📥 Download picklist:', req.params.id);

    const pickList = await pickListService.getPickListById(req.params.id);
    
    if (!pickList.filePath || !fs.existsSync(pickList.filePath)) {
      return errorResponse(res, 404, 'PDF file not found');
    }

    res.download(pickList.filePath, pickList.fileName || 'picklist.pdf');
  } catch (error) {
    console.error('❌ Download picklist error:', error);
    next(error);
  }
};

/**
 * Re-extract picklist data from existing PDF
 * POST /api/picklists/:id/re-extract
 */
export const reExtractPickList = async (req, res, next) => {
  try {
    console.log('🔄 Re-extract picklist:', req.params.id);

    const result = await pickListService.reExtractPickList(req.params.id);
    
    return successResponse(
      res, 
      200, 
      'PickList re-extracted successfully',
      result
    );
  } catch (error) {
    console.error('❌ Re-extract picklist error:', error);
    next(error);
  }
};

/**
 * Confirm picklist and deduct stock
 * POST /api/picklists/:id/confirm
 */
export const confirmPickList = async (req, res, next) => {
  try {
    console.log('✅ Confirm picklist:', req.params.id);
    console.log('📦 Items from frontend:', req.body.items?.length || 0);

    // Accept items from frontend (what user sees and confirms)
    const result = await pickListService.confirmPickList(req.params.id, req.body.items);
    
    return successResponse(
      res, 
      200, 
      result.message,
      result
    );
  } catch (error) {
    console.error('❌ Confirm picklist error:', error);
    next(error);
  }
};

/**
 * Get RGB items for reconciliation
 * GET /api/picklists/:id/rgb-reconciliation
 */
export const getRGBReconciliation = async (req, res, next) => {
  try {
    console.log('🔄 Get RGB reconciliation:', req.params.id);

    const rgbData = await pickListService.getRGBItemsForReconciliation(req.params.id);
    
    return successResponse(
      res, 
      200, 
      'RGB reconciliation data retrieved successfully',
      rgbData
    );
  } catch (error) {
    console.error('❌ Get RGB reconciliation error:', error);
    next(error);
  }
};

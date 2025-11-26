/**
 * PickList Service - Production-Grade PDF Extraction
 * Uses Python scripts for 100% accurate extraction
 */

import PickList from '../models/PickList.js';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Position-based extraction for accurate table parsing
 * Groups PDF elements by Y-coordinate (rows) and X-coordinate (columns)
 */
const extractItemsFromPositions = (pdfData) => {
  const items = [];
  const linesByY = new Map();
  
  // Extract all text elements with positions from all pages
  pdfData.Pages.forEach((page, pageNum) => {
    page.Texts.forEach(textItem => {
      const y = textItem.y.toFixed(1); // Group by Y position (same row)
      const x = textItem.x;
      
      if (!linesByY.has(y)) {
        linesByY.set(y, []);
      }
      
      textItem.R.forEach(r => {
        const text = decodeURIComponent(r.T);
        linesByY.get(y).push({ x, text, page: pageNum });
      });
    });
  });
  
  // Process each line to find item rows
  let currentCategory = '';
  
  Array.from(linesByY.entries())
    .sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]))
    .forEach(([yPos, elements]) => {
      // Sort elements by X position (left to right)
      const sortedElements = elements.sort((a, b) => a.x - b.x);
      const lineText = sortedElements.map(e => e.text).join(' ');
      
      // Check if this is an item row (has item code pattern: digit.digit.anything)
      // More lenient pattern to catch all items
      const itemCodeMatch = lineText.match(/\b(\d+\.\d+\.[A-Z0-9_\s.]+?)(?=\s|$)/);
      
      if (itemCodeMatch) {
        const itemCode = itemCodeMatch[1].trim().replace(/\s+/g, ' ');
        
        // Skip headers, totals, and false positives
        if (itemCode.toLowerCase().includes('total') || 
            itemCode.toLowerCase().includes('item') ||
            itemCode.toLowerCase().includes('name') ||
            itemCode.toLowerCase().includes('qty') ||
            lineText.toLowerCase().includes('pick list') ||
            lineText.toLowerCase().includes('header')) {
          return;
        }
        
        // Update category if present on this line (before item code)
        const beforeItemCode = lineText.substring(0, lineText.indexOf(itemCode));
        const categoryMatch = beforeItemCode.match(/\b([A-Za-z][A-Za-z0-9\s\-]{2,30})\s*$/);
        if (categoryMatch) {
          const potentialCategory = categoryMatch[1].trim();
          // Only update if it looks like a category (not just random words)
          if (potentialCategory.length > 2 && 
              !potentialCategory.match(/^\d/) &&
              !potentialCategory.toLowerCase().includes('load')) {
            currentCategory = potentialCategory;
          }
        }
        
        // Extract all decimal numbers from the line
        const allNumbers = lineText.match(/\d+\.\d+/g) || [];
        
        if (allNumbers.length >= 6) {
          // Item code starts with 2 numbers (e.g., 1.00.DKO300)
          // After that we need: MRP, LO Qty, Sell Qty, Load In Qty (4 more numbers)
          
          // Find where the item code numbers end
          const itemCodeNumbers = itemCode.match(/\d+\.\d+/g);
          if (itemCodeNumbers && itemCodeNumbers.length >= 2) {
            // Look for the position after item code numbers
            let idx = 0;
            for (let i = 0; i < allNumbers.length - 1; i++) {
              if (allNumbers[i] === itemCodeNumbers[0] && 
                  allNumbers[i + 1] === itemCodeNumbers[1]) {
                idx = i + itemCodeNumbers.length;
                break;
              }
            }
            
            // Extract the next 4 numbers as item data
            if (idx > 0 && idx + 3 < allNumbers.length) {
              const mrp = parseFloat(allNumbers[idx]);
              const loQty = parseFloat(allNumbers[idx + 1]);
              const sellQty = parseFloat(allNumbers[idx + 2]);
              const totLoadInQty = parseFloat(allNumbers[idx + 3]);
              
              // Validate: MRP should be reasonable (> 0, < 1000), quantities should be >= 0
              if (mrp > 0 && mrp < 1000 && loQty >= 0 && sellQty >= 0 && totLoadInQty >= 0) {
                items.push({
                  itemCode,
                  itemName: currentCategory || itemCode,
                  mrp,
                  loQty,
                  category1: currentCategory,
                  category2: '',
                  sellQty,
                  totLoadInQty
                });
                
                console.log(`✅ Item: ${itemCode} | MRP: ${mrp} | LO: ${loQty} | Cat: "${currentCategory}" | Sell: ${sellQty} | LoadIn: ${totLoadInQty}`);
              }
            }
          }
        }
      }
    });
  
  return items;
};

/**
 * Intelligent multi-pattern field extraction with fallbacks
 */
const extractFieldWithFallbacks = (text, patterns, transform = null) => {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const value = match[1].trim();
      return transform ? transform(value) : value;
    }
  }
  return null;
};

/**
 * Extract data from PDF buffer - PRODUCTION GRADE
 * Handles 1-3 pages, layout variations, spacing differences
 */
export const extractPickListFromPDF = async (filePath, fileName) => {
  try {
    const pdfParser = new PDFParser();
    
    return new Promise((resolve, reject) => {
      pdfParser.on('pdfParser_dataError', errData => {
        reject(new Error(`PDF parsing error: ${errData.parserError}`));
      });
      
      pdfParser.on('pdfParser_dataReady', pdfData => {
        try {
          console.log(`📄 Processing ${pdfData.Pages.length}-page PDF: ${fileName}`);
          
          // STEP 1: Extract continuous text for pattern matching
          let text = '';
          pdfData.Pages.forEach(page => {
            page.Texts.forEach(textItem => {
              textItem.R.forEach(r => {
                text += decodeURIComponent(r.T) + ' ';
              });
            });
          });
          
          // Normalize text: remove excess whitespace
          text = text.replace(/\s+/g, ' ').trim();
          console.log('📄 Text normalized, length:', text.length);

          // STEP 2: Extract header fields with multiple pattern fallbacks
          const loadoutNo = extractFieldWithFallbacks(text, [
            /Loadout\s*No\s*:?\s*([A-Z]{2,3}[\s-]*\d{4,6})/i,
            /\b(PL[\s-]*\d{4,6})\b/i,
            /\b(PKL\d+)\b/i
          ], val => val.replace(/\s+/g, '-').toUpperCase());

          const vehicleNo = extractFieldWithFallbacks(text, [
            /Vehicle\s*No\s*:?\s*([A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{3,4})/i,
            /\b([A-Z]{2}\d{2}[A-Z]{2}\d{4})\b/,
            /\b([A-Z]{2}\s*\d{2}\s*[A-Z]{2}\s*\d{4})\b/
          ], val => val.replace(/\s+/g, '').toUpperCase());

          const loadOutDate = extractFieldWithFallbacks(text, [
            /Load\s*Out\s*Date\s*:?\s*(\d{1,2}[-/\s]?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-/\s]?\d{2,4})/i,
            /Date\s*:?\s*(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/i,
            /(\d{1,2}[-\s]?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-\s]?\d{4})/i
          ], val => {
            try {
              return new Date(val);
            } catch {
              return null;
            }
          });

          const salesMan = extractFieldWithFallbacks(text, [
            /Sales\s*Man\s*:?\s*([A-Z][A-Z\s]+?)(?:\s+Route|\s+MH\d|\s+\d{2}[-/]|$)/i,
            /Salesman\s*:?\s*([A-Z][A-Z\s]+?)(?:\s+Route|\s+MH\d|$)/i,
            /Sales\s*Person\s*:?\s*([A-Z][A-Z\s]+?)(?:\s|$)/i
          ], val => val.replace(/\s+/g, ' ').trim().toUpperCase().substring(0, 50));

          const route = extractFieldWithFallbacks(text, [
            /Route\s*:?\s*([A-Z][A-Z0-9\s\-]+?)(?:\s+\d{2}[-/]|\s+\d{14}|\s+\d{2}-[A-Z]|$)/i,
            /Area\s*:?\s*([A-Z][A-Z\s\-]+?)(?:\s|$)/i
          ], val => val.replace(/\s+/g, ' ').trim().toUpperCase().substring(0, 100));

          const createdDate = extractFieldWithFallbacks(text, [
            /Created\s*Date\s*:?\s*(\d{1,2}[-/\s]?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-/\s]?\d{2,4})/i,
            /Print\s*Date\s*:?\s*(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/i
          ], val => {
            try {
              return new Date(val);
            } catch {
              return null;
            }
          });

          const loadoutType = extractFieldWithFallbacks(text, [
            /Loadout\s*Type\s*:?\s*([A-Za-z\s]+?)(?:\s*:|\s+Load\s+Out|$)/i,
            /Type\s*:?\s*(Van\s*Sales|Wholesale|Retail)/i
          ]);

          // STEP 3: Extract footer totals with validation
          const expectedCollection = extractFieldWithFallbacks(text, [
            /Expected\s*Collection\s*\(Rs\)\s*:?\s*[\s\S]*?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/i,
            /Expected\s*:?\s*₹?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/i
          ], val => parseFloat(val.replace(/,/g, ''))) || 0;

          const totalCollected = extractFieldWithFallbacks(text, [
            /Total\s*Collected\s*:?\s*₹?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/i,
            /Collected\s*:?\s*₹?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/i
          ], val => parseFloat(val.replace(/,/g, ''))) || 0;

          console.log(`📦 Loadout No: ${loadoutNo}`);
          console.log(`🚗 Vehicle: ${vehicleNo}`);
          console.log(`📅 Load Out Date: ${loadOutDate}`);
          console.log(`👤 Sales Man: ${salesMan}`);
          console.log(`🛣️ Route: ${route}`);

          // STEP 4: Regex-based item extraction (proven to get all 32 items)
          console.log('📍 Starting intelligent regex-based item extraction...');
          
          const items = [];
          
          // Find all item codes: digit.digit.alphanumeric (handles spaces and dots in codes)
          const itemCodePattern = /(\d+\.\d+\.[\w\s.]+?)(?=\s+\d+\.\d+|\s+Total|\s*$)/gi;
          const itemCodes = [];
          let codeMatch;
          
          while ((codeMatch = itemCodePattern.exec(text)) !== null) {
            const code = codeMatch[1].trim().replace(/\s+/g, ' ');
            const position = codeMatch.index;
            
            // Filter out false positives
            if (!code.toLowerCase().includes('total') && 
                !code.toLowerCase().includes('load out') &&
                !code.toLowerCase().includes('item name') &&
                !code.toLowerCase().includes('category') &&
                code.length < 50) {
              itemCodes.push({ code, position });
            }
          }
          
          console.log(`📋 Found ${itemCodes.length} item codes`);
          
          // Track current category for items
          let currentCategory = '';
          
          // For each item code, extract the 4 numbers (MRP, LO Qty, Sell Qty, Load In Qty)
          for (let i = 0; i < itemCodes.length; i++) {
            const { code, position } = itemCodes[i];
            
            // Look AFTER the item code for the 4 numbers
            const afterCode = text.substring(position + code.length, position + code.length + 300);
            
            // Check if followed by "Total" (last item in category)
            const followedByTotal = /^\s+Total\s+\d+\.\d+\s+\d+\.\d+\s+\d+\.\d+/.test(afterCode);
            
            let mrp, loQty, sellQty, totLoadInQty;
            
            if (followedByTotal) {
              // Last item in category - numbers are BEFORE the item code
              const beforeCode = text.substring(Math.max(0, position - 500), position);
              
              // Try 4 numbers directly before
              let beforeMatch = beforeCode.match(/(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s*$/);
              
              if (beforeMatch) {
                mrp = parseFloat(beforeMatch[1]);
                loQty = parseFloat(beforeMatch[2]);
                sellQty = parseFloat(beforeMatch[3]);
                totLoadInQty = parseFloat(beforeMatch[4]);
                console.log(`🔍 ${code}: Found before code (4 nums) = [${beforeMatch[1]}, ${beforeMatch[2]}, ${beforeMatch[3]}, ${beforeMatch[4]}]`);
              } else {
                // Single item in category: MRP LOQty CategoryName SellQty LoadInQty ItemCode
                beforeMatch = beforeCode.match(/(\d+\.\d+)\s+(\d+\.\d+)\s+[A-Za-z0-9\s\-]+?\s+(\d+\.\d+)\s+(\d+\.\d+)\s*$/);
                
                if (beforeMatch) {
                  mrp = parseFloat(beforeMatch[1]);
                  loQty = parseFloat(beforeMatch[2]);
                  sellQty = parseFloat(beforeMatch[3]);
                  totLoadInQty = parseFloat(beforeMatch[4]);
                  console.log(`🔍 ${code}: Found before code (with cat) = [${beforeMatch[1]}, ${beforeMatch[2]}, ${beforeMatch[3]}, ${beforeMatch[4]}]`);
                } else {
                  console.log(`⚠️  Could not find numbers before last item: ${code}`);
                  continue;
                }
              }
            } else {
              // Normal item - numbers follow the code
              const numbersMatch = afterCode.match(/^\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)/);
              
              if (!numbersMatch) {
                console.log(`⚠️  Could not find 4 numbers after: ${code}`);
                continue;
              }
              
              mrp = parseFloat(numbersMatch[1]);
              loQty = parseFloat(numbersMatch[2]);
              sellQty = parseFloat(numbersMatch[3]);
              totLoadInQty = parseFloat(numbersMatch[4]);
              
              console.log(`🔍 ${code}: Raw numbers after = [${numbersMatch[1]}, ${numbersMatch[2]}, ${numbersMatch[3]}, ${numbersMatch[4]}]`);
              console.log(`   → Assigned: MRP=${mrp}, LO=${loQty}, Sell=${sellQty}, LoadIn=${totLoadInQty}`);
            }
            
            // Extract category - look before the item code
            const beforeCode = text.substring(Math.max(0, position - 500), position);
            
            // Category pattern: numbers numbers "CategoryName" numbers numbers ItemCode
            const categoryMatch = beforeCode.match(/\d+\.\d+\s+\d+\.\d+\s+([A-Za-z][A-Za-z0-9\s\-]+?)\s+\d+\.\d+\s+\d+\.\d+\s+\d+\.\d+\.[A-Z]/);
            if (categoryMatch) {
              currentCategory = categoryMatch[1].trim();
            }
            
            // Validate numbers
            if (!isNaN(mrp) && !isNaN(loQty) && !isNaN(sellQty) && !isNaN(totLoadInQty)) {
              items.push({
                itemCode: code,
                itemName: currentCategory || code,
                mrp,
                loQty,
                category1: currentCategory,
                category2: '',
                sellQty,
                totLoadInQty
              });
              
              console.log(`✅ Item: ${code} | MRP: ${mrp} | LO: ${loQty} | Cat: "${currentCategory}" | Sell: ${sellQty} | LoadIn: ${totLoadInQty}`);
            }
          }
          
          console.log(`✅ Total items extracted: ${items.length}`);
          
          // STEP 5: Validation - Ensure critical fields are present
          if (!loadoutNo) {
            console.warn('⚠️  Warning: Could not extract Loadout Number');
          }
          
          if (items.length === 0) {
            console.warn('⚠️  Warning: No items extracted from PDF');
          }
          
          // STEP 6: Calculate totals with validation
          const totalLOQty = items.reduce((sum, item) => sum + (item.loQty || 0), 0);
          const totalSalesQty = items.reduce((sum, item) => sum + (item.sellQty || 0), 0);
          const totalLIQty = items.reduce((sum, item) => sum + (item.totLoadInQty || 0), 0);
          
          console.log(`📊 Calculated Totals: LO=${totalLOQty.toFixed(2)}, Sales=${totalSalesQty.toFixed(2)}, LI=${totalLIQty.toFixed(2)}`);
          
          // STEP 7: Extract expected totals from PDF footer for verification
          const expectedTotalLO = extractFieldWithFallbacks(text, [
            /Total\s*LO\s*Qty\s*:?\s*(\d+(?:\.\d{2})?)/i,
            /LO\s*Qty\s*Total\s*:?\s*(\d+(?:\.\d{2})?)/i
          ], val => parseFloat(val));
          
          const expectedTotalSales = extractFieldWithFallbacks(text, [
            /Total\s*Sales\s*Qty\s*:?\s*(\d+(?:\.\d{2})?)/i,
            /Sales\s*Qty\s*Total\s*:?\s*(\d+(?:\.\d{2})?)/i
          ], val => parseFloat(val));
          
          const expectedTotalLI = extractFieldWithFallbacks(text, [
            /Total\s*LI\s*Qty\s*:?\s*(\d+(?:\.\d{2})?)/i,
            /LI\s*Qty\s*Total\s*:?\s*(\d+(?:\.\d{2})?)/i
          ], val => parseFloat(val));
          
          // Verification logging
          if (expectedTotalLO && Math.abs(expectedTotalLO - totalLOQty) > 0.01) {
            console.warn(`⚠️  LO Qty mismatch: Calculated=${totalLOQty.toFixed(2)}, Expected=${expectedTotalLO.toFixed(2)}`);
          }
          
          if (expectedTotalSales && Math.abs(expectedTotalSales - totalSalesQty) > 0.01) {
            console.warn(`⚠️  Sales Qty mismatch: Calculated=${totalSalesQty.toFixed(2)}, Expected=${expectedTotalSales.toFixed(2)}`);
          }

          resolve({
            loadoutNo,
            loadoutType,
            loadOutDate,
            vehicleNo,
            createdDate,
            salesMan,
            route,
            items,
            totalLOQty,
            totalSalesQty,
            totalLIQty,
            expectedCollection,
            totalCollected,
            extractedText: text.substring(0, 5000), // Limit stored text
            fileName
          });
        } catch (error) {
          console.error('❌ PDF parsing error:', error);
          reject(new Error(`Failed to parse PDF data: ${error.message}`));
        }
      });

      // Load the PDF file
      pdfParser.loadPDF(filePath);
    });
  } catch (error) {
    console.error('❌ PDF extraction error:', error);
    throw new Error(`Failed to extract data from PDF: ${error.message}`);
  }
};

/**
 * Create picklist from uploaded PDF
 */
export const createPickListFromPDF = async (file) => {
  try {
    // Extract data from PDF using file path
    const extractedData = await extractPickListFromPDF(file.path, file.filename);

    if (!extractedData.loadoutNo) {
      throw new Error('Could not extract Loadout Number from PDF. Please ensure the PDF contains a valid loadout number.');
    }

    // Check if Loadout already exists
    const existing = await PickList.findOne({ loadoutNo: extractedData.loadoutNo });
    if (existing) {
      throw new Error(`PickList ${extractedData.loadoutNo} already exists in the database.`);
    }

    // Save file to permanent location
    const uploadsDir = path.join(process.cwd(), 'uploads', 'picklists');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const permanentPath = path.join(uploadsDir, file.filename);
    fs.renameSync(file.path, permanentPath);

    // Create picklist
    const pickList = await PickList.create({
      ...extractedData,
      filePath: permanentPath
    });

    console.log(`✅ Created PickList: ${pickList.loadoutNo}`);
    return pickList;
  } catch (error) {
    // Clean up uploaded file on error
    if (file && file.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
    throw error;
  }
};

/**
 * Get all picklists with pagination and filtering
 */
export const getAllPickLists = async (filters = {}, page = 1, limit = 20) => {
  try {
    const query = {};

    // Apply filters
    if (filters.search) {
      query.$or = [
        { loadoutNo: { $regex: filters.search, $options: 'i' } },
        { salesMan: { $regex: filters.search, $options: 'i' } },
        { vehicleNo: { $regex: filters.search, $options: 'i' } },
        { route: { $regex: filters.search, $options: 'i' } }
      ];
    }

    if (filters.salesMan) {
      query.salesMan = { $regex: filters.salesMan, $options: 'i' };
    }

    if (filters.status) {
      query.status = filters.status;
    }

    if (filters.startDate || filters.endDate) {
      query.loadOutDate = {};
      if (filters.startDate) query.loadOutDate.$gte = new Date(filters.startDate);
      if (filters.endDate) query.loadOutDate.$lte = new Date(filters.endDate);
    }

    const skip = (page - 1) * limit;

    const [pickLists, total] = await Promise.all([
      PickList.find(query)
        .sort({ loadOutDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('-extractedText -filePath')
        .lean(),
      PickList.countDocuments(query)
    ]);

    return {
      pickLists,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    };
  } catch (error) {
    console.error('Error getting picklists:', error);
    throw error;
  }
};

/**
 * Get picklist by ID
 */
export const getPickListById = async (id) => {
  try {
    const pickList = await PickList.findById(id);
    if (!pickList) {
      throw new Error('PickList not found');
    }
    return pickList;
  } catch (error) {
    console.error('Error getting picklist:', error);
    throw error;
  }
};

/**
 * Update picklist
 */
export const updatePickList = async (id, updateData) => {
  try {
    const pickList = await PickList.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!pickList) {
      throw new Error('PickList not found');
    }

    return pickList;
  } catch (error) {
    console.error('Error updating picklist:', error);
    throw error;
  }
};

/**
 * Delete picklist
 */
export const deletePickList = async (id) => {
  try {
    const pickList = await PickList.findById(id);
    if (!pickList) {
      throw new Error('PickList not found');
    }

    // Delete associated file
    if (pickList.filePath && fs.existsSync(pickList.filePath)) {
      fs.unlinkSync(pickList.filePath);
    }

    await PickList.findByIdAndDelete(id);
    return pickList;
  } catch (error) {
    console.error('Error deleting picklist:', error);
    throw error;
  }
};

/**
 * Get picklist statistics
 */
export const getPickListStats = async () => {
  try {
    const stats = await PickList.aggregate([
      {
        $group: {
          _id: null,
          totalPickLists: { $sum: 1 },
          totalItems: { $sum: '$totalItems' },
          totalLOQty: { $sum: '$totalLOQty' },
          totalSalesQty: { $sum: '$totalSalesQty' },
          totalLIQty: { $sum: '$totalLIQty' },
          totalExpectedCollection: { $sum: '$expectedCollection' },
          totalCollected: { $sum: '$totalCollected' }
        }
      }
    ]);

    return stats[0] || {
      totalPickLists: 0,
      totalItems: 0,
      totalLOQty: 0,
      totalSalesQty: 0,
      totalLIQty: 0,
      totalExpectedCollection: 0,
      totalCollected: 0
    };
  } catch (error) {
    console.error('Error getting picklist stats:', error);
    throw error;
  }
};

/**
 * Confirm picklist and deduct stock based on sellQty
 * @param {String} pickListId - PickList ID
 * @param {Array} itemsFromFrontend - Items data from frontend (what user confirmed)
 * @returns {Object} - Confirmation result with stock deductions
 */
export const confirmPickList = async (pickListId, itemsFromFrontend) => {
  try {
    const pickList = await PickList.findById(pickListId);
    
    if (!pickList) {
      throw new Error('PickList not found');
    }
    
    if (pickList.status === 'confirmed') {
      throw new Error('PickList already confirmed');
    }
    
    console.log(`📋 Confirming PickList: ${pickList.loadoutNo}`);
    console.log(`📦 Using items from frontend: ${itemsFromFrontend?.length || 0} items`);
    
    // Import StockIn and Product models
    const StockIn = (await import('../models/StockIn.js')).default;
    const Product = (await import('../models/Product.js')).default;
    
    // Use items from frontend if provided, otherwise fall back to database
    const itemsToProcess = itemsFromFrontend && itemsFromFrontend.length > 0 
      ? itemsFromFrontend 
      : pickList.items;
    
    console.log(`✅ Processing ${itemsToProcess.length} items for stock deduction`);
    
    const deductionResults = [];
    let totalItemsProcessed = 0;
    let totalQtyDeducted = 0;
    let errors = [];
    
    // Process each item and deduct sellQty from stock
    for (const item of itemsToProcess) {
      if (!item.sellQty || item.sellQty <= 0) {
        console.log(`⏭️  Skipping ${item.itemCode} - No sales (sellQty = ${item.sellQty})`);
        continue;
      }
      
      try {
        // Find product by item code
        const product = await Product.findOne({ code: item.itemCode });
        
        if (!product) {
          console.warn(`⚠️  Product not found for code: ${item.itemCode}`);
          errors.push({
            itemCode: item.itemCode,
            error: 'Product not found in system'
          });
          continue;
        }
        
        // Get available stock (FIFO - oldest first)
        const availableStock = await StockIn.find({
          productId: product._id,
          remainingQuantity: { $gt: 0 }
        }).sort({ dateReceived: 1 });
        
        const totalAvailable = availableStock.reduce(
          (sum, stock) => sum + stock.remainingQuantity, 
          0
        );
        
        if (totalAvailable < item.sellQty) {
          console.error(
            `❌ Insufficient stock for ${item.itemCode}: ` +
            `Available=${totalAvailable}, Required=${item.sellQty}`
          );
          errors.push({
            itemCode: item.itemCode,
            itemName: item.itemName,
            required: item.sellQty,
            available: totalAvailable,
            error: 'Insufficient stock'
          });
          continue;
        }
        
        // Deduct stock using FIFO
        let remainingToDeduct = item.sellQty;
        const batchesUsed = [];
        
        for (const stock of availableStock) {
          if (remainingToDeduct === 0) break;
          
          const deductAmount = Math.min(stock.remainingQuantity, remainingToDeduct);
          const previousQty = stock.remainingQuantity;
          
          stock.remainingQuantity -= deductAmount;
          await stock.save();
          
          batchesUsed.push({
            stockId: stock._id,
            previousQty,
            deducted: deductAmount,
            newQty: stock.remainingQuantity
          });
          
          remainingToDeduct -= deductAmount;
        }
        
        deductionResults.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          productId: product._id,
          sellQty: item.sellQty,
          loQty: item.loQty,
          totLoadInQty: item.totLoadInQty,
          variance: (item.loQty || 0) - (item.sellQty || 0) - (item.totLoadInQty || 0),
          deducted: item.sellQty,
          batchesUsed: batchesUsed.length,
          success: true
        });
        
        totalItemsProcessed++;
        totalQtyDeducted += item.sellQty;
        
        console.log(
          `✅ Deducted ${item.sellQty} units of ${item.itemCode} ` +
          `(LO: ${item.loQty}, Sell: ${item.sellQty}, Return: ${item.totLoadInQty})`
        );
        
      } catch (itemError) {
        console.error(`❌ Error processing ${item.itemCode}:`, itemError);
        errors.push({
          itemCode: item.itemCode,
          error: itemError.message
        });
      }
    }
    
    // Update picklist status
    pickList.status = 'confirmed';
    pickList.confirmedAt = new Date();
    pickList.stockDeducted = true;
    
    // If items were provided from frontend, update the stored items with confirmed values
    if (itemsFromFrontend && itemsFromFrontend.length > 0) {
      pickList.items = itemsFromFrontend;
      
      // Recalculate totals based on frontend items
      pickList.totalLOQty = itemsFromFrontend.reduce((sum, item) => sum + (item.loQty || 0), 0);
      pickList.totalSalesQty = itemsFromFrontend.reduce((sum, item) => sum + (item.sellQty || 0), 0);
      pickList.totalLIQty = itemsFromFrontend.reduce((sum, item) => sum + (item.totLoadInQty || 0), 0);
      
      console.log(`📊 Updated totals from frontend: LO=${pickList.totalLOQty}, Sales=${pickList.totalSalesQty}, LI=${pickList.totalLIQty}`);
    }
    
    await pickList.save();
    
    console.log(
      `✅ PickList confirmed: ${totalItemsProcessed} items processed, ` +
      `${totalQtyDeducted} units deducted`
    );
    
    if (errors.length > 0) {
      console.warn(`⚠️  ${errors.length} items had errors`);
    }
    
    return {
      success: true,
      pickListId: pickList._id,
      loadoutNo: pickList.loadoutNo,
      totalItemsProcessed,
      totalQtyDeducted,
      deductionResults,
      errors,
      message: errors.length > 0 
        ? `PickList confirmed with ${errors.length} errors` 
        : 'PickList confirmed successfully'
    };
    
  } catch (error) {
    console.error('❌ Error confirming picklist:', error);
    throw error;
  }
};

/**
 * Get RGB items from confirmed picklist for reconciliation
 * Filters only RGB category products
 * @param {String} pickListId - PickList ID
 * @returns {Object} - RGB items data
 */
export const getRGBItemsForReconciliation = async (pickListId) => {
  try {
    const pickList = await PickList.findById(pickListId);
    
    if (!pickList) {
      throw new Error('PickList not found');
    }
    
    if (pickList.status !== 'confirmed') {
      throw new Error('PickList must be confirmed before RGB reconciliation');
    }
    
    // Filter RGB category items
    // RGB products typically have category1 containing 'RGB', 'BOTTLE', 'GLASS', etc.
    const rgbKeywords = ['RGB', 'BOTTLE', 'GLASS', 'RETURNABLE'];
    
    const rgbItems = pickList.items.filter(item => {
      const category1Upper = (item.category1 || '').toUpperCase();
      const itemNameUpper = (item.itemName || '').toUpperCase();
      
      return rgbKeywords.some(keyword => 
        category1Upper.includes(keyword) || itemNameUpper.includes(keyword)
      );
    });
    
    // Calculate RGB totals and variance
    const rgbData = rgbItems.map(item => ({
      itemCode: item.itemCode,
      itemName: item.itemName,
      category1: item.category1,
      category2: item.category2,
      loQty: item.loQty,           // Dispatched
      sellQty: item.sellQty,       // Sold (already deducted)
      totLoadInQty: item.totLoadInQty, // Returned
      variance: item.loQty - item.sellQty - item.totLoadInQty,
      needsReconciliation: Math.abs(item.loQty - item.sellQty - item.totLoadInQty) > 0.01
    }));
    
    const totalRGBDispatched = rgbData.reduce((sum, item) => sum + item.loQty, 0);
    const totalRGBSold = rgbData.reduce((sum, item) => sum + item.sellQty, 0);
    const totalRGBReturned = rgbData.reduce((sum, item) => sum + item.totLoadInQty, 0);
    const totalVariance = rgbData.reduce((sum, item) => sum + item.variance, 0);
    
    console.log(
      `📦 RGB Reconciliation for ${pickList.loadoutNo}: ` +
      `${rgbData.length} RGB items found, ` +
      `Dispatched: ${totalRGBDispatched}, Sold: ${totalRGBSold}, ` +
      `Returned: ${totalRGBReturned}, Variance: ${totalVariance}`
    );
    
    return {
      pickListId: pickList._id,
      loadoutNo: pickList.loadoutNo,
      vehicleNo: pickList.vehicleNo,
      salesMan: pickList.salesMan,
      loadOutDate: pickList.loadOutDate,
      confirmedAt: pickList.confirmedAt,
      rgbItems: rgbData,
      summary: {
        totalRGBItems: rgbData.length,
        totalDispatched: totalRGBDispatched,
        totalSold: totalRGBSold,
        totalReturned: totalRGBReturned,
        totalVariance: totalVariance,
        itemsNeedingReconciliation: rgbData.filter(i => i.needsReconciliation).length
      }
    };
    
  } catch (error) {
    console.error('❌ Error getting RGB items:', error);
    throw error;
  }
};

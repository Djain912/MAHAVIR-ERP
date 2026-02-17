/**
 * Migration Script: Update ALL products with complete details from product spreadsheet
 * Updates: HSN Code, GST Rate, Purchase Rate, MRP, Pack Size, Brand, Type, ML, etc.
 * 
 * Matches products by 'code' field (Codes To Fetch column)
 * Falls back to brandFullName match if code not found
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Product from './src/models/Product.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mahavir-erp';

// ───── Complete product data from spreadsheet ─────
// Each entry has ALL columns from the spreadsheet
const productData = [
  // ═══ 1. Coca Cola ═══
  { no: 1, srNo: 1, brandName: 'Coca Cola', subSrNo: 1, code: 'KOC200/KOC200P', brandFullName: '200ML RGB Coca Cola RS.10 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Coca Cola', mrp: 'RS.10', packSize: 'Pack of 24', purchaseRate: 150, hsnCode: '22021010', gstRate: 40 },
  { no: 2, srNo: 1, brandName: 'Coca Cola', subSrNo: 2, code: 'KOC300/KOCS00P', brandFullName: '300ML RGB Coca Cola RS.25 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Coca Cola', mrp: 'RS.25', packSize: 'Pack of 24', purchaseRate: 380, hsnCode: '22021010', gstRate: 40 },
  { no: 3, srNo: 1, brandName: 'Coca Cola', subSrNo: 3, code: 'KOCC300', brandFullName: '300ML Can Coca Cola RS.35 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Coca Cola', mrp: 'RS.40', packSize: 'Pack of 24', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 4, srNo: 1, brandName: 'Coca Cola', subSrNo: 4, code: 'KOC400', brandFullName: '400ML PET Coca Cola RS.20 (Pack of 24)', ml: '400ML', type: 'PET', brand: 'Coca Cola', mrp: 'RS.20', packSize: 'Pack of 24', purchaseRate: 300, hsnCode: '22021010', gstRate: 40 },
  { no: 5, srNo: 1, brandName: 'Coca Cola', subSrNo: 5, code: 'KOP7740', brandFullName: '750ML PET Coca Cola RS.35 (Pack of 24)', ml: '750ML', type: 'PET', brand: 'Coca Cola', mrp: 'RS.35', packSize: 'Pack of 24', purchaseRate: 530, hsnCode: '22021010', gstRate: 40 },
  { no: 6, srNo: 1, brandName: 'Coca Cola', subSrNo: 6, code: 'KO100015', brandFullName: '1L PET Coca Cola RS.50 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Coca Cola', mrp: 'RS.50', packSize: 'Pack of 15', purchaseRate: 500, hsnCode: '22021010', gstRate: 40 },
  { no: 7, srNo: 1, brandName: 'Coca Cola', subSrNo: 7, code: 'KOQ2.25', brandFullName: '2.25L PET Coca Cola RS.100 (Pack of 9)', ml: '2.25L', type: 'PET', brand: 'Coca Cola', mrp: 'RS.100', packSize: 'Pack of 9', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 8, srNo: 1, brandName: 'Coca Cola', subSrNo: 8, code: 'KOZ2500KZ', brandFullName: '250ML PET Coke Zero RS.20 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Coke Zero', mrp: 'RS.20', packSize: 'Pack of 28', purchaseRate: 340, hsnCode: '22021010', gstRate: 40 },
  { no: 9, srNo: 1, brandName: 'Coca Cola', subSrNo: 9, code: 'KOA400', brandFullName: '400ML PET Coke Zero RS.20 (Pack of 24)', ml: '400ML', type: 'PET', brand: 'Coke Zero', mrp: 'RS.20', packSize: 'Pack of 24', purchaseRate: 300, hsnCode: '22021010', gstRate: 40 },
  { no: 10, srNo: 1, brandName: 'Coca Cola', subSrNo: 10, code: 'COKEZERO', brandFullName: '300ML Can Coke Zero RS.40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Coke Zero', mrp: 'RS.40', packSize: 'Pack of 24', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 11, srNo: 1, brandName: 'Coca Cola', subSrNo: 11, code: 'DKO600', brandFullName: '300ML Can Coke Diet RS.40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Coke Diet', mrp: 'RS.40', packSize: 'Pack of 24', purchaseRate: 670, hsnCode: '22021010', gstRate: 40 },

  // ═══ 2. Thumps Up ═══
  { no: 12, srNo: 2, brandName: 'Thumps Up', subSrNo: 1, code: 'TUP200/TUP200P', brandFullName: '200ML RGB Thumps Up RS.10 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Thumps Up', mrp: 'RS.10', packSize: 'Pack of 24', purchaseRate: 150, hsnCode: '22021010', gstRate: 40 },
  { no: 13, srNo: 2, brandName: 'Thumps Up', subSrNo: 2, code: 'TUP200/TUP200P', brandFullName: '300ML RGB Thumps Up RS.25 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Thumps Up', mrp: 'RS.25', packSize: 'Pack of 24', purchaseRate: 380, hsnCode: '22021010', gstRate: 40 },
  { no: 14, srNo: 2, brandName: 'Thumps Up', subSrNo: 3, code: 'TUP300', brandFullName: '300ML Can Thumps Up RS.40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Thumps Up', mrp: 'RS.40', packSize: 'Pack of 24', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 15, srNo: 2, brandName: 'Thumps Up', subSrNo: 4, code: 'TUZ0028', brandFullName: '250ML PET Thumps Up RS.20 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Thumps Up', mrp: 'RS.20', packSize: 'Pack of 28', purchaseRate: 340, hsnCode: '22021010', gstRate: 40 },
  { no: 16, srNo: 2, brandName: 'Thumps Up', subSrNo: 5, code: 'TUP740', brandFullName: '740ML PET Thumps Up RS.35 (Pack of 24)', ml: '740ML', type: 'PET', brand: 'Thumps Up', mrp: 'RS.35', packSize: 'Pack of 24', purchaseRate: 530, hsnCode: '22021010', gstRate: 40 },
  { no: 17, srNo: 2, brandName: 'Thumps Up', subSrNo: 6, code: 'TU100015', brandFullName: '1L PET Thumps Up RS.50 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Thumps Up', mrp: 'RS.50', packSize: 'Pack of 15', purchaseRate: 500, hsnCode: '22021010', gstRate: 40 },
  { no: 18, srNo: 2, brandName: 'Thumps Up', subSrNo: 7, code: 'TUL25', brandFullName: '2.25L PET Thumps Up RS.100 (Pack of 9)', ml: '2.25L', type: 'PET', brand: 'Thumps Up', mrp: 'RS.100', packSize: 'Pack of 9', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 19, srNo: 2, brandName: 'Thumps Up', subSrNo: 8, code: 'TUPX250', brandFullName: '250ML PET Thumps Up XFORCE RS.10 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Thumps Up XFORCE', mrp: 'RS.10', packSize: 'Pack of 28', purchaseRate: 200, hsnCode: '22021010', gstRate: 40 },
  { no: 20, srNo: 2, brandName: 'Thumps Up', subSrNo: 9, code: 'TASPP400', brandFullName: '400ML PET Thumps Up XFORCE RS.10 (Pack of 28)', ml: '400ML', type: 'PET', brand: 'Thumps Up XFORCF', mrp: 'RS.10', packSize: 'Pack of 28', purchaseRate: 200, hsnCode: '22021010', gstRate: 40 },
  { no: 21, srNo: 2, brandName: 'Thumps Up', subSrNo: 10, code: 'CTUZ50028', brandFullName: '250ML PET Thumps Up Charged Energy Drink RS.15 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Thumps Up Charged Energy Drink', mrp: 'RS.15', packSize: 'Pack of 28', purchaseRate: 280, hsnCode: '22021010', gstRate: 40 },

  // ═══ 3. Sprite ═══
  { no: 22, srNo: 3, brandName: 'Sprite', subSrNo: 1, code: 'SPR200/SPR200P', brandFullName: '200ML RGB Sprite RS.10 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Sprite', mrp: 'RS.10', packSize: 'Pack of 24', purchaseRate: 150, hsnCode: '22021010', gstRate: 40 },
  { no: 23, srNo: 3, brandName: 'Sprite', subSrNo: 2, code: 'SPR300/SPR300P', brandFullName: '300ML RGB Sprite RS.25 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Sprite', mrp: 'RS.25', packSize: 'Pack of 24', purchaseRate: 380, hsnCode: '22021010', gstRate: 40 },
  { no: 24, srNo: 3, brandName: 'Sprite', subSrNo: 3, code: 'SPRC300', brandFullName: '300ML Can Sprite RS.35 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Sprite', mrp: 'RS.35', packSize: 'Pack of 24', purchaseRate: 540, hsnCode: '22021010', gstRate: 40 },
  { no: 25, srNo: 3, brandName: 'Sprite', subSrNo: 4, code: 'SP25028', brandFullName: '250ML PET Sprite RS.20 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Sprite', mrp: 'RS.20', packSize: 'Pack of 28', purchaseRate: 435, hsnCode: '22021010', gstRate: 40 },
  { no: 26, srNo: 3, brandName: 'Sprite', subSrNo: 5, code: 'SPR750', brandFullName: '750ML PET Sprite RS.35 (Pack of 24)', ml: '750ML', type: 'PET', brand: 'Sprite', mrp: 'RS.35', packSize: 'Pack of 24', purchaseRate: 530, hsnCode: '22021010', gstRate: 40 },
  { no: 27, srNo: 3, brandName: 'Sprite', subSrNo: 6, code: 'SP100015', brandFullName: '1L PET Sprite RS.50 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Sprite', mrp: 'RS.50', packSize: 'Pack of 15', purchaseRate: 500, hsnCode: '22021010', gstRate: 40 },
  { no: 28, srNo: 3, brandName: 'Sprite', subSrNo: 7, code: 'SP2.25', brandFullName: '2.25L PET Sprite RS.100 (Pack of 9)', ml: '2.25L', type: 'PET', brand: 'Sprite', mrp: 'RS.100', packSize: 'Pack of 9', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 29, srNo: 3, brandName: 'Sprite', subSrNo: 8, code: 'SPZ7200', brandFullName: '250ML PET Sprite Zero RS.20 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Sprite Zero', mrp: 'RS.20', packSize: 'Pack of 28', purchaseRate: 340, hsnCode: '22021010', gstRate: 40 },
  { no: 30, srNo: 3, brandName: 'Sprite', subSrNo: 9, code: 'SPZ400', brandFullName: '400ML PET Sprite Zero RS.20 (Pack of 24)', ml: '400ML', type: 'PET', brand: 'Sprite Zero', mrp: 'RS.20', packSize: 'Pack of 24', purchaseRate: 300, hsnCode: '22021010', gstRate: 40 },

  // ═══ 4. Fanta ═══
  { no: 31, srNo: 4, brandName: 'Fanta', subSrNo: 1, code: 'FNO200/FNO200P', brandFullName: '200ML RGB Fanta RS.10 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Fanta', mrp: 'RS.10', packSize: 'Pack of 24', purchaseRate: 150, hsnCode: '22021010', gstRate: 40 },
  { no: 32, srNo: 4, brandName: 'Fanta', subSrNo: 2, code: 'FNO300/FNO300P', brandFullName: '300ML RGB Fanta RS.25 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Fanta', mrp: 'RS.25', packSize: 'Pack of 24', purchaseRate: 380, hsnCode: '22021010', gstRate: 40 },
  { no: 33, srNo: 4, brandName: 'Fanta', subSrNo: 3, code: 'NOC300', brandFullName: '300ML Can Fanta RS.40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Fanta', mrp: 'RS.40', packSize: 'Pack of 24', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 34, srNo: 4, brandName: 'Fanta', subSrNo: 4, code: 'FC25028', brandFullName: '250ML PET Fanta RS.20 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Fanta', mrp: 'RS.20', packSize: 'Pack of 28', purchaseRate: 340, hsnCode: '22021010', gstRate: 40 },
  { no: 35, srNo: 4, brandName: 'Fanta', subSrNo: 5, code: 'FNO740', brandFullName: '750ML PET Fanta RS.35 (Pack of 24)', ml: '750ML', type: 'PET', brand: 'Fanta', mrp: 'RS.35', packSize: 'Pack of 24', purchaseRate: 530, hsnCode: '22021010', gstRate: 40 },
  { no: 36, srNo: 4, brandName: 'Fanta', subSrNo: 6, code: 'FC100015', brandFullName: '1L PET Fanta RS.50 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Fanta', mrp: 'RS.50', packSize: 'Pack of 15', purchaseRate: 500, hsnCode: '22021010', gstRate: 40 },
  { no: 37, srNo: 4, brandName: 'Fanta', subSrNo: 7, code: 'FCQ2.25', brandFullName: '2.25L PET Fanta RS.100 (Pack of 9)', ml: '2.25L', type: 'PET', brand: 'Fanta', mrp: 'RS.100', packSize: 'Pack of 9', purchaseRate: 790, hsnCode: '22021010', gstRate: 40 },

  // ═══ 5. Limca ═══
  { no: 38, srNo: 5, brandName: 'Limca', subSrNo: 1, code: 'LIM200/LIM200P', brandFullName: '200ML RGB Limca RS.10 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Limca', mrp: 'RS.10', packSize: 'Pack of 24', purchaseRate: 150, hsnCode: '22021010', gstRate: 40 },
  { no: 39, srNo: 5, brandName: 'Limca', subSrNo: 2, code: 'LIM300/LIM300P', brandFullName: '200ML RGB Limca RS.25 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Limca', mrp: 'RS.25', packSize: 'Pack of 24', purchaseRate: 380, hsnCode: '22021010', gstRate: 40 },
  { no: 40, srNo: 5, brandName: 'Limca', subSrNo: 3, code: 'LIMC300', brandFullName: '300ML Can Limca RS.40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Limca', mrp: 'RS.40', packSize: 'Pack of 24', purchaseRate: 670, hsnCode: '22021010', gstRate: 40 },
  { no: 41, srNo: 5, brandName: 'Limca', subSrNo: 4, code: 'LIM25028', brandFullName: '250ML PET Limca RS.20 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Limca', mrp: 'RS.20', packSize: 'Pack of 28', purchaseRate: 340, hsnCode: '22021010', gstRate: 40 },
  { no: 42, srNo: 5, brandName: 'Limca', subSrNo: 5, code: 'LIM740', brandFullName: '740ML PET Limca RS.35 (Pack of 24)', ml: '740ML', type: 'PET', brand: 'Limca', mrp: 'RS.35', packSize: 'Pack of 24', purchaseRate: 530, hsnCode: '22021010', gstRate: 40 },
  { no: 43, srNo: 5, brandName: 'Limca', subSrNo: 6, code: 'LIM100015', brandFullName: '1L PET Limca RS.50 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Limca', mrp: 'RS.50', packSize: 'Pack of 15', purchaseRate: 500, hsnCode: '22021010', gstRate: 40 },
  { no: 44, srNo: 5, brandName: 'Limca', subSrNo: 7, code: 'LIM2.25', brandFullName: '2.25L PET Limca RS.100 (Pack of 9)', ml: '2.25L', type: 'PET', brand: 'Limca', mrp: 'RS.100', packSize: 'Pack of 9', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },

  // ═══ 6. Maaza ═══
  { no: 45, srNo: 6, brandName: 'Maaza', subSrNo: 1, code: 'MZRT125', brandFullName: '135ML Tetra Tetra Maaza Mango RS.9 (Pack of 40)', ml: '135ML', type: 'Tetra', brand: 'Tetra Maaza Mango', mrp: 'RS.9', packSize: 'Pack of 40', purchaseRate: 252, hsnCode: '20029929', gstRate: 5 },
  { no: 46, srNo: 6, brandName: 'Maaza', subSrNo: 2, code: 'MZM6S0P', brandFullName: '250ML PET Maaza Mango RS.18 (Pack of 30)', ml: '250ML', type: 'PET', brand: 'Maaza Mango', mrp: 'RS.18', packSize: 'Pack of 30', purchaseRate: 370, hsnCode: '20029929', gstRate: 5 },
  { no: 47, srNo: 6, brandName: 'Maaza', subSrNo: 3, code: 'MZM600', brandFullName: '600ML PET Maaza Mango RS.30 (Pack of 24)', ml: '600ML', type: 'PET', brand: 'Maaza Mango', mrp: 'RS.30', packSize: 'Pack of 24', purchaseRate: 480, hsnCode: '20029929', gstRate: 5 },
  { no: 48, srNo: 6, brandName: 'Maaza', subSrNo: 4, code: 'MZM650', brandFullName: '750ML PET Maaza Mango RS.40 (Pack of 24)', ml: '750ML', type: 'PET', brand: 'Maaza Mango', mrp: 'RS.40', packSize: 'Pack of 24', purchaseRate: 640, hsnCode: '20029929', gstRate: 5 },
  { no: 49, srNo: 6, brandName: 'Maaza', subSrNo: 5, code: 'MZML2', brandFullName: '1.2L PET Maaza Mango RS.70 (Pack of 12)', ml: '1.2L', type: 'PET', brand: 'Maaza Mango', mrp: 'RS.70', packSize: 'Pack of 12', purchaseRate: 575, hsnCode: '20029929', gstRate: 5 },

  // ═══ 7. Minute Maid ═══
  { no: 50, srNo: 7, brandName: 'Minute Maid', subSrNo: 1, code: 'MMNM135', brandFullName: '135ML Tetra Tetra Nimbu Masala RS.9 (Pack of 40)', ml: '135ML', type: 'Tetra', brand: 'Tetra Mixed Frutte', mrp: 'RS.9', packSize: 'Pack of 40', purchaseRate: 252, hsnCode: '20029929', gstRate: 5 },
  { no: 51, srNo: 7, brandName: 'Minute Maid', subSrNo: 2, code: 'MMNY135', brandFullName: '135ML Tetra Tetra Mixed Frutte RS.9 (Pack of 40)', ml: '135ML', type: 'Tetra', brand: 'Tetra Mixed Frutte', mrp: 'RS.9', packSize: 'Pack of 40', purchaseRate: 252, hsnCode: '20029929', gstRate: 5 },
  { no: 52, srNo: 7, brandName: 'Minute Maid', subSrNo: 3, code: 'MZRT150', brandFullName: '150ML Tetra Tetra Mango RS.10 (Pack of 40)', ml: '150ML', type: 'Tetra', brand: 'Maaza Mango', mrp: 'RS.10', packSize: 'Pack of 40', purchaseRate: 280, hsnCode: '20029929', gstRate: 5 },
  { no: 53, srNo: 7, brandName: 'Minute Maid', subSrNo: 4, code: 'MM200_3', brandFullName: '1L PET Minute Maid Pulpy Orange RS.24 (Pack of 30)', ml: '1L', type: 'PET', brand: 'Minute Maid Pulpy Orange', mrp: 'RS.24', packSize: 'Pack of 30', purchaseRate: 490, hsnCode: '20029929', gstRate: 5 },
  { no: 54, srNo: 7, brandName: 'Minute Maid', subSrNo: 5, code: 'MMNM250', brandFullName: '250ML PET Minute Maid Nimbu RS.24 (Pack of 30)', ml: '250ML', type: 'PET', brand: 'Minute Maid Nimbu', mrp: 'RS.24', packSize: 'Pack of 30', purchaseRate: 570, hsnCode: '22021010', gstRate: 5 },

  // ═══ 8. Kinley ═══
  { no: 55, srNo: 8, brandName: 'Kinley', subSrNo: 1, code: 'KNS300', brandFullName: '300ML RGB Kinley Soda RS.9 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Kinley Soda', mrp: 'RS.11', packSize: 'Pack of 24', purchaseRate: 118, hsnCode: '22021010', gstRate: 40 },
  { no: 56, srNo: 8, brandName: 'Kinley', subSrNo: 2, code: 'KNS300_ASSP', brandFullName: '300ML RGB Kinley Soda RS.11 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Kinley Soda', mrp: 'RS.11', packSize: 'Pack of 24', purchaseRate: 135, hsnCode: '22021010', gstRate: 40 },
  { no: 57, srNo: 8, brandName: 'Kinley', subSrNo: 3, code: 'KNS750', brandFullName: '750ML PET Kinley Soda RS.18 (Pack of 24)', ml: '750ML', type: 'PET', brand: 'Kinley Soda', mrp: 'RS.18', packSize: 'Pack of 24', purchaseRate: 270, hsnCode: '22021010', gstRate: 40 },
  { no: 58, srNo: 8, brandName: 'Kinley', subSrNo: 4, code: 'KNW13NF', brandFullName: '1L PET Kinley Water RS.18 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Kinley Water', mrp: 'RS.18', packSize: 'Pack of 15', purchaseRate: 120, hsnCode: '22021010', gstRate: 40 },
  { no: 59, srNo: 8, brandName: 'Kinley', subSrNo: 5, code: 'KNW500NF', brandFullName: '500ML PET Kinley Water RS.9 (Pack of 24)', ml: '500ML', type: 'PET', brand: 'Kinley Water', mrp: 'RS.9', packSize: 'Pack of 24', purchaseRate: 100, hsnCode: '22021010', gstRate: 40 },
  { no: 60, srNo: 8, brandName: 'Kinley', subSrNo: 6, code: 'KNW15', brandFullName: '1L PET Kinley Plus Water RS.30 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Kinley Plus Water', mrp: 'RS.30', packSize: 'Pack of 15', purchaseRate: 280, hsnCode: '22021010', gstRate: 40 },

  // ═══ 9. Smart Water ═══
  { no: 61, srNo: 9, brandName: 'Smart Water', subSrNo: 1, code: 'CSW750_12NF', brandFullName: '500ML PET Smart Water RS.50 (Pack of 24)', ml: '500ML', type: 'PET', brand: 'Smart Water', mrp: 'RS.50', packSize: 'Pack of 24', purchaseRate: 780, hsnCode: '22021010', gstRate: 40 },

  // ═══ 10. Predator ═══
  { no: 62, srNo: 10, brandName: 'Predator', subSrNo: 1, code: 'PRL200', brandFullName: '300ML Can Predator Energy Drink RS.50 (Pack of 30)', ml: '300ML', type: 'Can', brand: 'Predator Energy Drink', mrp: 'RS.50', packSize: 'Pack of 30', purchaseRate: 1000, hsnCode: '22021010', gstRate: 40 },
  { no: 63, srNo: 10, brandName: 'Predator', subSrNo: 2, code: 'PEP250', brandFullName: '250ML Can Predator Energy Drink RS.30 (Pack of 30)', ml: '250ML', type: 'Can', brand: 'Predator Energy Drink', mrp: 'RS.30', packSize: 'Pack of 30', purchaseRate: 595, hsnCode: '22021010', gstRate: 40 },

  // ═══ 11. Rimjhim ═══
  { no: 64, srNo: 11, brandName: 'Rimjhim', subSrNo: 1, code: 'PEPC200', brandFullName: '200ML PET Rimjhim Jeera RS.10 (Pack of 28)', ml: '200ML', type: 'PET', brand: 'Rimjhim', mrp: 'RS.10', packSize: 'Pack of 28', purchaseRate: 170, hsnCode: '22021010', gstRate: 40 },

  // ═══ 12. Schweppes ═══
  { no: 65, srNo: 12, brandName: 'Schweppes', subSrNo: 1, code: 'SIW300', brandFullName: '300ML Can Schweppes Tonic Water RS.60 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Schweppes Tonic Water', mrp: 'RS.60', packSize: 'Pack of 24', purchaseRate: 990, hsnCode: '22021010', gstRate: 40 },
  { no: 66, srNo: 12, brandName: 'Schweppes', subSrNo: 2, code: 'SGAC300', brandFullName: '300ML Can Schweppes Ginger Ale RS.60 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Schweppes Ginger Ale', mrp: 'RS.60', packSize: 'Pack of 24', purchaseRate: 990, hsnCode: '22021010', gstRate: 40 },
  { no: 67, srNo: 12, brandName: 'Schweppes', subSrNo: 3, code: 'SSWSC300', brandFullName: '300ML Can Schweppes Soda Water RS.35 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Schweppes Soda Water', mrp: 'RS.55', packSize: 'Pack of 24', purchaseRate: 880, hsnCode: '22021010', gstRate: 40 },

  // ═══ 13. Monster ═══
  { no: 68, srNo: 13, brandName: 'Monster', subSrNo: 1, code: 'MONS50', brandFullName: '300ML Can Monster Energy Drink RS.125 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Monster Energy Drink', mrp: 'RS.125', packSize: 'Pack of 24', purchaseRate: 1900, hsnCode: '22021010', gstRate: 40 },

  // ═══ 14. Others ═══
  { no: 69, srNo: 14, brandName: 'Others', subSrNo: 1, code: 'SHEET', brandFullName: 'SHEET', ml: 'NA', type: 'NA', brand: '', mrp: '', packSize: '', purchaseRate: 0, hsnCode: '', gstRate: 0 },
  { no: 70, srNo: 14, brandName: 'Others', subSrNo: 2, code: 'PAILLOT', brandFullName: 'PAILLOT', ml: 'NA', type: 'NA', brand: '', mrp: '', packSize: '', purchaseRate: 0, hsnCode: '', gstRate: 0 },
];


async function updateProducts() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // First, get all existing products from DB
    const existingProducts = await Product.find({}).lean();
    console.log(`📦 Found ${existingProducts.length} products in database\n`);

    let updated = 0;
    let notFound = 0;
    let created = 0;
    const notFoundList = [];

    for (const item of productData) {
      // Try to find product by code (primary match)
      // Some codes have "/" separators — try exact match and also each part
      const codeParts = item.code.split('/');
      
      let product = null;
      
      // Strategy 1: Match by any code part
      for (const codePart of codeParts) {
        product = existingProducts.find(p => {
          if (!p.code) return false;
          const dbCodes = p.code.split('/');
          return dbCodes.some(dc => dc.trim().toUpperCase() === codePart.trim().toUpperCase());
        });
        if (product) break;
      }

      // Strategy 2: Match by brandFullName (exact or similar)
      if (!product) {
        product = existingProducts.find(p => 
          p.brandFullName && p.brandFullName.trim().toUpperCase() === item.brandFullName.trim().toUpperCase()
        );
      }

      // Strategy 3: Partial brandFullName match
      if (!product) {
        product = existingProducts.find(p =>
          p.brandFullName && item.brandFullName &&
          p.brandFullName.trim().toUpperCase().includes(item.brandFullName.trim().toUpperCase().substring(0, 30))
        );
      }

      if (product) {
        // UPDATE the product with all fields from spreadsheet
        const updateFields = {
          srNo: item.srNo,
          brandName: item.brandName,
          subSrNo: item.subSrNo,
          code: item.code,
          brandFullName: item.brandFullName,
          ml: item.ml,
          type: item.type,
          brand: item.brand,
          mrp: item.mrp,
          packSize: item.packSize,
          purchaseRate: item.purchaseRate,
          hsnCode: item.hsnCode,
          gstRate: item.gstRate,
        };

        await Product.findByIdAndUpdate(product._id, { $set: updateFields });
        updated++;
        console.log(`  ✅ [${updated}] Updated: ${item.code} — ${item.brandFullName}`);
        console.log(`     HSN: ${item.hsnCode} | GST: ${item.gstRate}% | PurchaseRate: ₹${item.purchaseRate} | MRP: ${item.mrp} | Pack: ${item.packSize}`);
      } else {
        notFound++;
        notFoundList.push(item);
        console.log(`  ⚠️  NOT FOUND in DB: ${item.code} — ${item.brandFullName}`);
      }
    }

    // Ask: Should we create the not-found products?
    if (notFoundList.length > 0) {
      console.log(`\n\n📌 Creating ${notFoundList.length} products NOT found in DB...\n`);
      for (const item of notFoundList) {
        try {
          const newProduct = new Product({
            name: item.brandFullName,
            size: item.ml,
            pricePerUnit: parseInt(String(item.mrp).replace(/[^0-9]/g, '')) || 0,
            headBrand: item.brandName,
            serialNumber: item.no,
            srNo: item.srNo,
            brandName: item.brandName,
            subSrNo: item.subSrNo,
            code: item.code,
            brandFullName: item.brandFullName,
            ml: item.ml,
            type: item.type,
            brand: item.brand,
            mrp: item.mrp,
            packSize: item.packSize,
            purchaseRate: item.purchaseRate,
            gstRate: item.gstRate,
            hsnCode: item.hsnCode,
            quantity: 0,
            active: true,
          });
          await newProduct.save();
          created++;
          console.log(`  🆕 Created: ${item.code} — ${item.brandFullName}`);
        } catch (err) {
          // Might be duplicate brandFullName
          if (err.code === 11000) {
            console.log(`  ⏩ Skipped (duplicate): ${item.code} — ${item.brandFullName}`);
          } else {
            console.error(`  ❌ Error creating ${item.code}: ${err.message}`);
          }
        }
      }
    }

    // ───── Final summary ─────
    console.log('\n\n═══════════════════════════════════════');
    console.log('📊 MIGRATION SUMMARY');
    console.log('═══════════════════════════════════════');
    console.log(`  Total products in spreadsheet: ${productData.length}`);
    console.log(`  ✅ Updated:   ${updated}`);
    console.log(`  🆕 Created:   ${created}`);
    console.log(`  ⚠️  Not found: ${notFound - created}`);
    console.log('═══════════════════════════════════════');

    // Verify by showing a sample
    console.log('\n📋 Verification — Sample products with HSN codes:');
    const verifyProducts = await Product.find({ hsnCode: { $exists: true, $ne: '' } })
      .select('code brandFullName hsnCode gstRate purchaseRate mrp packSize')
      .sort({ code: 1 })
      .limit(10)
      .lean();
    
    verifyProducts.forEach(p => {
      console.log(`  ${p.code || 'N/A'} | ${p.brandFullName} | HSN: ${p.hsnCode} | GST: ${p.gstRate}% | ₹${p.purchaseRate} | MRP: ${p.mrp} | ${p.packSize}`);
    });

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
  }
}

updateProducts();

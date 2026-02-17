import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

// Product Schema
const productSchema = new mongoose.Schema({
  name: String,
  size: String,
  pricePerUnit: Number,
  headBrand: String,
  serialNumber: Number,
  srNo: Number,
  brandName: String,
  subSrNo: Number,
  code: { type: String, uppercase: true, trim: true },
  brandFullName: String,
  ml: String,
  type: String,
  brand: String,
  mrp: String,
  packSize: String,
  purchaseRate: Number,
  hsnCode: String,
  gstRate: Number,
  quantity: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const Product = mongoose.model('Product', productSchema);

// New products data extracted from your spreadsheet
const newProductsData = [
  { no: 1, srNo: 1, brandName: 'Coca Cola', subSrNo: 1, code: 'KOC200/KOC200P', brandFullName: '200ML RGB Coca Cola RS. 10 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Coca Cola', mrp: 'RS. 10', packSize: '(Pack of 24)', purchaseRate: 150, hsnCode: '22021010', gstRate: 40 },
  { no: 2, srNo: 1, brandName: 'Coca Cola', subSrNo: 2, code: 'KOC300/KOC300P', brandFullName: '300ML RGB Coca Cola RS. 25 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Coca Cola', mrp: 'RS. 25', packSize: '(Pack of 24)', purchaseRate: 380, hsnCode: '22021010', gstRate: 40 },
  { no: 3, srNo: 1, brandName: 'Coca Cola', subSrNo: 3, code: 'KOCC300', brandFullName: '300ML Can Coca Cola RS. 40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Coca Cola', mrp: 'RS. 40', packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40 },
  { no: 4, srNo: 1, brandName: 'Coca Cola', subSrNo: 4, code: 'KOC400', brandFullName: '400ML PET Coca Cola RS. 20 (Pack of 24)', ml: '400ML', type: 'PET', brand: 'Coca Cola', mrp: 'RS. 20', packSize: '(Pack of 24)', purchaseRate: 400, hsnCode: '22021010', gstRate: 40 },
  { no: 5, srNo: 1, brandName: 'Coca Cola', subSrNo: 5, code: 'KOPT740', brandFullName: '740ML PET Coca Cola RS. 35 (Pack of 24)', ml: '740ML', type: 'PET', brand: 'Coca Cola', mrp: 'RS. 35', packSize: '(Pack of 24)', purchaseRate: 700, hsnCode: '22021010', gstRate: 40 },
  { no: 6, srNo: 1, brandName: 'Coca Cola', subSrNo: 6, code: 'KO100015', brandFullName: '1L PET Coca Cola RS. 50 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Coca Cola', mrp: 'RS. 50', packSize: '(Pack of 15)', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 7, srNo: 1, brandName: 'Coca Cola', subSrNo: 7, code: 'KO2.25', brandFullName: '2.25L PET Coca Cola RS. 100 (Pack of 9)', ml: '2.25L', type: 'PET', brand: 'Coca Cola', mrp: 'RS. 100', packSize: '(Pack of 9)', purchaseRate: 730, hsnCode: '22021010', gstRate: 40 },
  { no: 8, srNo: 1, brandName: 'Coca Cola', subSrNo: 8, code: 'KOZ250KZ', brandFullName: '250ML PET Coke Zero RS. 10 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Coke Zero', mrp: 'RS. 10', packSize: '(Pack of 28)', purchaseRate: 198, hsnCode: '22021010', gstRate: 40 },
  { no: 9, srNo: 1, brandName: 'Coca Cola', subSrNo: 9, code: 'KOZ400', brandFullName: '400ML PET Coke Zero RS. 20 (Pack of 24)', ml: '400ML', type: 'PET', brand: 'Coke Zero', mrp: 'RS. 20', packSize: '(Pack of 24)', purchaseRate: 480, hsnCode: '22021010', gstRate: 40 },
  { no: 10, srNo: 1, brandName: 'Coca Cola', subSrNo: 10, code: 'COKEZERO', brandFullName: '300ML Can Coke Zero RS. 40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Coke Zero', mrp: 'RS. 40', packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40 },
  { no: 11, srNo: 1, brandName: 'Coca Cola', subSrNo: 11, code: 'DKO300', brandFullName: '300ML Can Coke Dite RS. 40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Coke Dite', mrp: 'RS. 40', packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40 },
  
  { no: 12, srNo: 2, brandName: 'Thumps Up', subSrNo: 1, code: 'TUP200/TUP200P', brandFullName: '200ML RGB Thumps Up RS. 10 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Thumps Up', mrp: 'RS. 10', packSize: '(Pack of 24)', purchaseRate: 150, hsnCode: '22021010', gstRate: 40 },
  { no: 13, srNo: 2, brandName: 'Thumps Up', subSrNo: 2, code: 'TUP300/TUP300P', brandFullName: '300ML RGB Thumps Up RS. 25 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Thumps Up', mrp: 'RS. 25', packSize: '(Pack of 24)', purchaseRate: 380, hsnCode: '22021010', gstRate: 40 },
  { no: 14, srNo: 2, brandName: 'Thumps Up', subSrNo: 3, code: 'TUPC300', brandFullName: '300ML Can Thumps Up RS. 40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Thumps Up', mrp: 'RS. 40', packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40 },
  { no: 15, srNo: 2, brandName: 'Thumps Up', subSrNo: 4, code: 'TU25028', brandFullName: '250ML PET Thumps Up RS. 20 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Thumps Up', mrp: 'RS. 20', packSize: '(Pack of 28)', purchaseRate: 435, hsnCode: '22021010', gstRate: 40 },
  { no: 16, srNo: 2, brandName: 'Thumps Up', subSrNo: 5, code: 'TUP740', brandFullName: '740ML PET Thumps Up RS. 35 (Pack of 24)', ml: '740ML', type: 'PET', brand: 'Thumps Up', mrp: 'RS. 35', packSize: '(Pack of 24)', purchaseRate: 700, hsnCode: '22021010', gstRate: 40 },
  { no: 17, srNo: 2, brandName: 'Thumps Up', subSrNo: 6, code: 'TU100015', brandFullName: '1L PET Thumps Up RS. 50 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Thumps Up', mrp: 'RS. 50', packSize: '(Pack of 15)', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 18, srNo: 2, brandName: 'Thumps Up', subSrNo: 7, code: 'TU2.25', brandFullName: '2.25L PET Thumps Up RS. 100 (Pack of 9)', ml: '2.25L', type: 'PET', brand: 'Thumps Up', mrp: 'RS. 100', packSize: '(Pack of 9)', purchaseRate: 730, hsnCode: '22021010', gstRate: 40 },
  { no: 19, srNo: 2, brandName: 'Thumps Up', subSrNo: 8, code: 'TUPX250', brandFullName: '250ML PET Thumps Up XFORCE RS. 10 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Thumps Up XFORCE', mrp: 'RS. 10', packSize: '(Pack of 28)', purchaseRate: 198, hsnCode: '22021010', gstRate: 40 },
  { no: 20, srNo: 2, brandName: 'Thumps Up', subSrNo: 9, code: 'TASPP400', brandFullName: '400ML PET Thumps Up XFORCE RS. 20 (Pack of 24)', ml: '400ML', type: 'PET', brand: 'Thumps Up XFORCE', mrp: 'RS. 20', packSize: '(Pack of 24)', purchaseRate: 480, hsnCode: '22021010', gstRate: 40 },
  { no: 21, srNo: 2, brandName: 'Thumps Up', subSrNo: 10, code: 'CTU25028', brandFullName: '250ML PET Thmps Up Charged Energy Drink RS. 15 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Thmps Up Charged Energy Drink', mrp: 'RS. 15', packSize: '(Pack of 28)', purchaseRate: 280, hsnCode: '22021010', gstRate: 40 },
  
  { no: 22, srNo: 3, brandName: 'Sprite', subSrNo: 1, code: 'SPR200/SPR200P', brandFullName: '200ML RGB Sprite RS. 10 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Sprite', mrp: 'RS. 10', packSize: '(Pack of 24)', purchaseRate: 150, hsnCode: '22021010', gstRate: 40 },
  { no: 23, srNo: 3, brandName: 'Sprite', subSrNo: 2, code: 'SPR300/SPR300P', brandFullName: '300ML RGB Sprite RS. 25 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Sprite', mrp: 'RS. 25', packSize: '(Pack of 24)', purchaseRate: 380, hsnCode: '22021010', gstRate: 40 },
  { no: 24, srNo: 3, brandName: 'Sprite', subSrNo: 3, code: 'SPRC300', brandFullName: '300ML Can Sprite RS. 40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Sprite', mrp: 'RS. 40', packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40 },
  { no: 25, srNo: 3, brandName: 'Sprite', subSrNo: 4, code: 'SP25028', brandFullName: '250ML PET Sprite RS. 20 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Sprite', mrp: 'RS. 20', packSize: '(Pack of 28)', purchaseRate: 435, hsnCode: '22021010', gstRate: 40 },
  { no: 26, srNo: 3, brandName: 'Sprite', subSrNo: 5, code: 'SPR740', brandFullName: '740ML PET Sprite RS. 35 (Pack of 24)', ml: '740ML', type: 'PET', brand: 'Sprite', mrp: 'RS. 35', packSize: '(Pack of 24)', purchaseRate: 700, hsnCode: '22021010', gstRate: 40 },
  { no: 27, srNo: 3, brandName: 'Sprite', subSrNo: 6, code: 'SP100015', brandFullName: '1L PET Sprite RS. 50 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Sprite', mrp: 'RS. 50', packSize: '(Pack of 15)', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 28, srNo: 3, brandName: 'Sprite', subSrNo: 7, code: 'SP2.25', brandFullName: '2.25L PET Sprite RS. 100 (Pack of 9)', ml: '2.25L', type: 'PET', brand: 'Sprite', mrp: 'RS. 100', packSize: '(Pack of 9)', purchaseRate: 730, hsnCode: '22021010', gstRate: 40 },
  { no: 29, srNo: 3, brandName: 'Sprite', subSrNo: 8, code: 'SPZ250', brandFullName: '250ML PET Sprite Zero RS. 10 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Sprite Zero', mrp: 'RS. 10', packSize: '(Pack of 28)', purchaseRate: 198, hsnCode: '22021010', gstRate: 40 },
  { no: 30, srNo: 3, brandName: 'Sprite', subSrNo: 9, code: 'SPZ400', brandFullName: '400ML PET Sprite Zero RS. 20 (Pack of 24)', ml: '400ML', type: 'PET', brand: 'Sprite Zero', mrp: 'RS. 20', packSize: '(Pack of 24)', purchaseRate: 480, hsnCode: '22021010', gstRate: 40 },
  
  { no: 31, srNo: 4, brandName: 'Fanta', subSrNo: 1, code: 'FNO200/FNO200P', brandFullName: '200ML RGB Fanta RS. 10 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Fanta', mrp: 'RS. 10', packSize: '(Pack of 24)', purchaseRate: 150, hsnCode: '22021010', gstRate: 40 },
  { no: 32, srNo: 4, brandName: 'Fanta', subSrNo: 2, code: 'FNO300/FNO300P', brandFullName: '300ML RGB Fanta RS. 25 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Fanta', mrp: 'RS. 25', packSize: '(Pack of 24)', purchaseRate: 380, hsnCode: '22021010', gstRate: 40 },
  { no: 33, srNo: 4, brandName: 'Fanta', subSrNo: 3, code: 'FNOC300', brandFullName: '300ML Can Fanta RS. 40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Fanta', mrp: 'RS. 40', packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40 },
  { no: 34, srNo: 4, brandName: 'Fanta', subSrNo: 4, code: 'FO25028', brandFullName: '250ML PET Fanta RS. 20 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Fanta', mrp: 'RS. 20', packSize: '(Pack of 28)', purchaseRate: 435, hsnCode: '22021010', gstRate: 40 },
  { no: 35, srNo: 4, brandName: 'Fanta', subSrNo: 5, code: 'FNO740', brandFullName: '740ML PET Fanta RS. 35 (Pack of 24)', ml: '740ML', type: 'PET', brand: 'Fanta', mrp: 'RS. 35', packSize: '(Pack of 24)', purchaseRate: 700, hsnCode: '22021010', gstRate: 40 },
  { no: 36, srNo: 4, brandName: 'Fanta', subSrNo: 6, code: 'FO100015', brandFullName: '1L PET Fanta RS. 50 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Fanta', mrp: 'RS. 50', packSize: '(Pack of 15)', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 37, srNo: 4, brandName: 'Fanta', subSrNo: 7, code: 'FO2.25', brandFullName: '2.25L PET Fanta RS. 100 (Pack of 9)', ml: '2.25L', type: 'PET', brand: 'Fanta', mrp: 'RS. 100', packSize: '(Pack of 9)', purchaseRate: 730, hsnCode: '22021010', gstRate: 40 },
  
  { no: 38, srNo: 5, brandName: 'Limca', subSrNo: 1, code: 'LIM200/LIM200P', brandFullName: '200ML RGB Limca RS. 10 (Pack of 24)', ml: '200ML', type: 'RGB', brand: 'Limca', mrp: 'RS. 10', packSize: '(Pack of 24)', purchaseRate: 150, hsnCode: '22021010', gstRate: 40 },
  { no: 39, srNo: 5, brandName: 'Limca', subSrNo: 2, code: 'LIM300/LIM300P', brandFullName: '300ML RGB Limca RS. 25 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Limca', mrp: 'RS. 25', packSize: '(Pack of 24)', purchaseRate: 380, hsnCode: '22021010', gstRate: 40 },
  { no: 40, srNo: 5, brandName: 'Limca', subSrNo: 3, code: 'LIMC300', brandFullName: '300ML Can Limca RS. 40 (Pack of 24)', ml: '300ML', type: 'Can', brand: 'Limca', mrp: 'RS. 40', packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40 },
  { no: 41, srNo: 5, brandName: 'Limca', subSrNo: 4, code: 'LIM25028', brandFullName: '250ML PET Limca RS. 20 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Limca', mrp: 'RS. 20', packSize: '(Pack of 28)', purchaseRate: 435, hsnCode: '22021010', gstRate: 40 },
  { no: 42, srNo: 5, brandName: 'Limca', subSrNo: 5, code: 'LIM740', brandFullName: '740ML PET Limca RS. 35 (Pack of 24)', ml: '740ML', type: 'PET', brand: 'Limca', mrp: 'RS. 35', packSize: '(Pack of 24)', purchaseRate: 700, hsnCode: '22021010', gstRate: 40 },
  { no: 43, srNo: 5, brandName: 'Limca', subSrNo: 6, code: 'LIM100015', brandFullName: '1L PET Limca RS. 50 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Limca', mrp: 'RS. 50', packSize: '(Pack of 15)', purchaseRate: 600, hsnCode: '22021010', gstRate: 40 },
  { no: 44, srNo: 5, brandName: 'Limca', subSrNo: 7, code: 'LIM2.25', brandFullName: '2.25L PET Limca RS. 100 (Pack of 9)', ml: '2.25L', type: 'PET', brand: 'Limca', mrp: 'RS. 100', packSize: '(Pack of 9)', purchaseRate: 730, hsnCode: '22021010', gstRate: 40 },
  
  { no: 45, srNo: 6, brandName: 'Maaza', subSrNo: 1, code: 'MZRT135', brandFullName: '135ML Tetra Tetra Maaza Mango RS. 9 (Pack of 40)', ml: '135ML', type: 'Tetra', brand: 'Tetra Maaza Mango', mrp: 'RS. 9', packSize: '(Pack of 40)', purchaseRate: 260, hsnCode: '22029920', gstRate: 5 },
  { no: 46, srNo: 6, brandName: 'Maaza', subSrNo: 2, code: 'MZM250P', brandFullName: '250ML PET Maaza Mango RS. 18 (Pack of 30)', ml: '250ML', type: 'PET', brand: 'Maaza Mango', mrp: 'RS. 18', packSize: '(Pack of 30)', purchaseRate: 450, hsnCode: '22029920', gstRate: 5 },
  { no: 47, srNo: 6, brandName: 'Maaza', subSrNo: 3, code: 'MZM600', brandFullName: '600ML PET Maaza Mango RS. 35 (Pack of 24)', ml: '600ML', type: 'PET', brand: 'Maaza Mango', mrp: 'RS. 35', packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22029920', gstRate: 5 },
  { no: 48, srNo: 6, brandName: 'Maaza', subSrNo: 4, code: 'MZM850', brandFullName: '850ML PET Maaza Mango RS. 50 (Pack of 24)', ml: '850ML', type: 'PET', brand: 'Maaza Mango', mrp: 'RS. 50', packSize: '(Pack of 24)', purchaseRate: 650, hsnCode: '22029920', gstRate: 5 },
  { no: 49, srNo: 6, brandName: 'Maaza', subSrNo: 5, code: 'MZM1.2', brandFullName: '1.2L PET Maaza Mango RS. 70 (Pack of 12)', ml: '1.2L', type: 'PET', brand: 'Maaza Mango', mrp: 'RS. 70', packSize: '(Pack of 12)', purchaseRate: 700, hsnCode: '22029920', gstRate: 5 },
  
  { no: 50, srNo: 7, brandName: 'Minute Maid', subSrNo: 1, code: 'MMNM135', brandFullName: '135ML Tetra Tetra Nimbu Masala RS. 9 (Pack of 40)', ml: '135ML', type: 'Tetra', brand: 'Tetra Nimbu Masala', mrp: 'RS. 9', packSize: '(Pack of 40)', purchaseRate: 260, hsnCode: '22029920', gstRate: 5 },
  { no: 51, srNo: 7, brandName: 'Minute Maid', subSrNo: 2, code: 'MMMF135', brandFullName: '135ML Tetra Tetra Mixed Fruite RS. 9 (Pack of 40)', ml: '135ML', type: 'Tetra', brand: 'Tetra Mixed Fruite', mrp: 'RS. 9', packSize: '(Pack of 40)', purchaseRate: 260, hsnCode: '22029920', gstRate: 5 },
  { no: 52, srNo: 7, brandName: 'Minute Maid', subSrNo: 3, code: 'MZRT150', brandFullName: '150ML Tetra Maaza Mango RS. 10 (Pack of 40)', ml: '150ML', type: 'Tetra', brand: 'Maaza Mango', mrp: 'RS. 10', packSize: '(Pack of 40)', purchaseRate: 300, hsnCode: '22029920', gstRate: 5 },
  { no: 53, srNo: 7, brandName: 'Minute Maid', subSrNo: 4, code: 'MM250_3', brandFullName: '250ML PET Minute Maid Pulpy Orange RS. 24 (Pack of 30)', ml: '250ML', type: 'PET', brand: 'Minute Maid Pulpy Orange', mrp: 'RS. 24', packSize: '(Pack of 30)', purchaseRate: 570, hsnCode: '22029920', gstRate: 5 },
  { no: 54, srNo: 7, brandName: 'Minute Maid', subSrNo: 5, code: 'MMNM250', brandFullName: '250ML PET Minute Maid Nimbu RS. 24 (Pack of 30)', ml: '250ML', type: 'PET', brand: 'Minute Maid Nimbu', mrp: 'RS. 24', packSize: '(Pack of 30)', purchaseRate: 570, hsnCode: '22029920', gstRate: 5 },
  
  { no: 55, srNo: 8, brandName: 'Kinley', subSrNo: 1, code: 'KNS300', brandFullName: '300ML RGB Kinley Soda RS. 9 (Pack of 24)', ml: '300ML', type: 'RGB', brand: 'Kinley Soda', mrp: 'RS. 9', packSize: '(Pack of 24)', purchaseRate: 110, hsnCode: '22011020', gstRate: 5 },
  { no: 56, srNo: 8, brandName: 'Kinley', subSrNo: 2, code: 'KNS250_ASSP', brandFullName: '250ML PET Kinley Soda RS. 11 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Kinley Soda', mrp: 'RS. 11', packSize: '(Pack of 28)', purchaseRate: 238, hsnCode: '22011020', gstRate: 5 },
  { no: 57, srNo: 8, brandName: 'Kinley', subSrNo: 3, code: 'KNS750', brandFullName: '750ML PET Kinley Soda RS. 18 (Pack of 24)', ml: '750ML', type: 'PET', brand: 'Kinley Soda', mrp: 'RS. 18', packSize: '(Pack of 24)', purchaseRate: 280, hsnCode: '22011020', gstRate: 5 },
  { no: 58, srNo: 8, brandName: 'Kinley', subSrNo: 4, code: 'KNW115NF', brandFullName: '1L PET Kinley Water RS. 18 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Kinley Water', mrp: 'RS. 18', packSize: '(Pack of 15)', purchaseRate: 130, hsnCode: '22011010', gstRate: 5 },
  { no: 59, srNo: 8, brandName: 'Kinley', subSrNo: 5, code: 'KNW500NF', brandFullName: '500ML PET Kinley Water RS. 9 (Pack of 24)', ml: '500ML', type: 'PET', brand: 'Kinley Water', mrp: 'RS. 9', packSize: '(Pack of 24)', purchaseRate: 130, hsnCode: '22011010', gstRate: 5 },
  { no: 60, srNo: 8, brandName: 'Kinley', subSrNo: 6, code: 'KNW115', brandFullName: '1L PET Kinley Plus Water RS. 30 (Pack of 15)', ml: '1L', type: 'PET', brand: 'Kinley Plus Water', mrp: 'RS. 30', packSize: '(Pack of 15)', purchaseRate: 190, hsnCode: '22011010', gstRate: 5 },
  
  { no: 61, srNo: 9, brandName: 'Smart Water', subSrNo: 1, code: 'GSW750_12NF', brandFullName: '750Ml PET Smart Water RS. 50 (Pack of 15)', ml: '750Ml', type: 'PET', brand: 'Smart Water', mrp: 'RS. 50', packSize: '(Pack of 15)', purchaseRate: 400, hsnCode: '22011010', gstRate: 5 },
  
  { no: 62, srNo: 10, brandName: 'Predator', subSrNo: 1, code: 'PRE300', brandFullName: '300Ml Can Predator Energy Drink RS. 60 (Pack of 24)', ml: '300Ml', type: 'Can', brand: 'Predator Energy Drink', mrp: 'RS. 60', packSize: '(Pack of 24)', purchaseRate: 1000, hsnCode: '22021010', gstRate: 40 },
  { no: 63, srNo: 10, brandName: 'Predator', subSrNo: 2, code: 'PEP250', brandFullName: '250ML PET Predator Energy Drink RS. 30 (Pack of 30)', ml: '250ML', type: 'PET', brand: 'Predator Energy Drink', mrp: 'RS. 30', packSize: '(Pack of 30)', purchaseRate: 775, hsnCode: '22021010', gstRate: 40 },
  
  { no: 64, srNo: 11, brandName: 'Rimzim', subSrNo: 1, code: 'RZFIZ250', brandFullName: '250ML PET Rimzim Jeera RS. 10 (Pack of 28)', ml: '250ML', type: 'PET', brand: 'Rimzim Jeera', mrp: 'RS. 10', packSize: '(Pack of 28)', purchaseRate: 200, hsnCode: '22021010', gstRate: 40 },
  
  { no: 65, srNo: 12, brandName: 'Schweppes', subSrNo: 1, code: 'STW300', brandFullName: '300Ml Can Schweppes Tonic Water RS. 60 (Pack of 24)', ml: '300Ml', type: 'Can', brand: 'Schweppes Tonic Water', mrp: 'RS. 60', packSize: '(Pack of 24)', purchaseRate: 930, hsnCode: '22021010', gstRate: 40 },
  { no: 66, srNo: 12, brandName: 'Schweppes', subSrNo: 2, code: 'SGAC300', brandFullName: '300Ml Can Schweppes Ginger Ale RS. 60 (Pack of 24)', ml: '300Ml', type: 'Can', brand: 'Schweppes Ginger Ale', mrp: 'RS. 60', packSize: '(Pack of 24)', purchaseRate: 930, hsnCode: '22021010', gstRate: 40 },
  { no: 67, srNo: 12, brandName: 'Schweppes', subSrNo: 3, code: 'SSWSC300', brandFullName: '300Ml Can Schweppes Soda Water RS. 55 (Pack of 24)', ml: '300Ml', type: 'Can', brand: 'Schweppes Soda Water', mrp: 'RS. 55', packSize: '(Pack of 24)', purchaseRate: 900, hsnCode: '22011020', gstRate: 5 },
  
  { no: 68, srNo: 13, brandName: 'Monster', subSrNo: 1, code: 'MON350', brandFullName: '350ML Can Monster Energy Drink RS. 125 (Pack of 24)', ml: '350ML', type: 'Can', brand: 'Monster Energy Drink', mrp: 'RS. 125', packSize: '(Pack of 24)', purchaseRate: 1800, hsnCode: '22021010', gstRate: 40 },
  
  { no: 69, srNo: 14, brandName: 'Others', subSrNo: 1, code: 'SHEET', brandFullName: 'SHEET', ml: 'NA', type: 'NA', brand: 'SHEET', mrp: 'NA', packSize: 'NA', purchaseRate: 0, hsnCode: '', gstRate: 0 },
  { no: 70, srNo: 14, brandName: 'Others', subSrNo: 2, code: 'PAILLOT', brandFullName: 'PAILLOT', ml: 'NA', type: 'NA', brand: 'PAILLOT', mrp: 'NA', packSize: 'NA', purchaseRate: 0, hsnCode: '', gstRate: 0 },
];

async function addNewProducts() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    console.log('📊 Checking existing products...');
    const existingProductCount = await Product.countDocuments();
    console.log(`   Current products in DB: ${existingProductCount}\n`);

    let addedCount = 0;
    let skippedCount = 0;
    let updatedCount = 0;
    
    console.log('🔍 Processing products...\n');

    for (const productData of newProductsData) {
      // Check if product with this code OR brandFullName already exists
      const existingProduct = await Product.findOne({
        $or: [
          { code: productData.code },
          { brandFullName: productData.brandFullName }
        ]
      });
      
      if (existingProduct) {
        console.log(`⏭️  SKIPPED: ${productData.brandFullName} (Code: ${productData.code} already exists)`);
        skippedCount++;
        continue;
      }

      // Create new product
      const newProduct = {
        name: productData.brand,
        size: productData.ml,
        pricePerUnit: productData.purchaseRate,
        headBrand: productData.brandName,
        serialNumber: productData.no,
        srNo: productData.srNo,
        brandName: productData.brandName,
        subSrNo: productData.subSrNo,
        code: productData.code,
        brandFullName: productData.brandFullName,
        ml: productData.ml,
        type: productData.type,
        brand: productData.brand,
        mrp: productData.mrp,
        packSize: productData.packSize,
        purchaseRate: productData.purchaseRate,
        hsnCode: productData.hsnCode,
        gstRate: productData.gstRate,
        quantity: 0,
        active: true
      };

      await Product.create(newProduct);
      console.log(`✅ ADDED: ${productData.brandFullName} (Code: ${productData.code})`);
      addedCount++;
    }

    console.log('\n' + '='.repeat(70));
    console.log('📈 SUMMARY:');
    console.log('='.repeat(70));
    console.log(`✅ Added: ${addedCount} new products`);
    console.log(`⏭️  Skipped: ${skippedCount} existing products`);
    console.log(`📦 Total products now: ${existingProductCount + addedCount}`);
    console.log('='.repeat(70));

    console.log('\n✅ Product addition completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error adding products:', error);
    process.exit(1);
  }
}

// Run the script
addNewProducts();

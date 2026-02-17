/**
 * RESET PRODUCTS - Delete all existing products and insert 70 fresh products
 * Run: cd backend && node reset-products.js
 */

import mongoose from 'mongoose';

const MONGO_URI = 'mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp?retryWrites=true&w=majority';

const products = [
  // ===================== 1. COCA COLA (Sr No. 1) =====================
  {
    serialNumber: 1, srNo: 1, brandName: 'Coca Cola', subSrNo: 1,
    code: 'KOC200/KOC200P',
    brandFullName: '200ML RGB Coca Cola RS. 10 (Pack of 24)',
    name: '200ML RGB Coca Cola RS. 10 (Pack of 24)',
    ml: '200ML', type: 'RGB', brand: 'Coca Cola', mrp: 'RS. 10',
    packSize: '(Pack of 24)', purchaseRate: 150, hsnCode: '22021010', gstRate: 40,
    size: '200ML', pricePerUnit: 10, headBrand: 'Coca Cola'
  },
  {
    serialNumber: 2, srNo: 1, brandName: 'Coca Cola', subSrNo: 2,
    code: 'KOC300/KOC300P',
    brandFullName: '300ML RGB Coca Cola RS. 25 (Pack of 24)',
    name: '300ML RGB Coca Cola RS. 25 (Pack of 24)',
    ml: '300ML', type: 'RGB', brand: 'Coca Cola', mrp: 'RS. 25',
    packSize: '(Pack of 24)', purchaseRate: 380, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 25, headBrand: 'Coca Cola'
  },
  {
    serialNumber: 3, srNo: 1, brandName: 'Coca Cola', subSrNo: 3,
    code: 'KOCC300',
    brandFullName: '300ML Can Coca Cola RS. 40 (Pack of 24)',
    name: '300ML Can Coca Cola RS. 40 (Pack of 24)',
    ml: '300ML', type: 'Can', brand: 'Coca Cola', mrp: 'RS. 40',
    packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 40, headBrand: 'Coca Cola'
  },
  {
    serialNumber: 4, srNo: 1, brandName: 'Coca Cola', subSrNo: 4,
    code: 'KOC400',
    brandFullName: '400ML PET Coca Cola RS. 20 (Pack of 24)',
    name: '400ML PET Coca Cola RS. 20 (Pack of 24)',
    ml: '400ML', type: 'PET', brand: 'Coca Cola', mrp: 'RS. 20',
    packSize: '(Pack of 24)', purchaseRate: 400, hsnCode: '22021010', gstRate: 40,
    size: '400ML', pricePerUnit: 20, headBrand: 'Coca Cola'
  },
  {
    serialNumber: 5, srNo: 1, brandName: 'Coca Cola', subSrNo: 5,
    code: 'KOPT740',
    brandFullName: '740ML PET Coca Cola RS. 35 (Pack of 24)',
    name: '740ML PET Coca Cola RS. 35 (Pack of 24)',
    ml: '740ML', type: 'PET', brand: 'Coca Cola', mrp: 'RS. 35',
    packSize: '(Pack of 24)', purchaseRate: 700, hsnCode: '22021010', gstRate: 40,
    size: '740ML', pricePerUnit: 35, headBrand: 'Coca Cola'
  },
  {
    serialNumber: 6, srNo: 1, brandName: 'Coca Cola', subSrNo: 6,
    code: 'KO100015',
    brandFullName: '1L PET Coca Cola RS. 50 (Pack of 15)',
    name: '1L PET Coca Cola RS. 50 (Pack of 15)',
    ml: '1L', type: 'PET', brand: 'Coca Cola', mrp: 'RS. 50',
    packSize: '(Pack of 15)', purchaseRate: 600, hsnCode: '22021010', gstRate: 40,
    size: '1L', pricePerUnit: 50, headBrand: 'Coca Cola'
  },
  {
    serialNumber: 7, srNo: 1, brandName: 'Coca Cola', subSrNo: 7,
    code: 'KO2.25',
    brandFullName: '2.25L PET Coca Cola RS. 100 (Pack of 9)',
    name: '2.25L PET Coca Cola RS. 100 (Pack of 9)',
    ml: '2.25L', type: 'PET', brand: 'Coca Cola', mrp: 'RS. 100',
    packSize: '(Pack of 9)', purchaseRate: 730, hsnCode: '22021010', gstRate: 40,
    size: '2.25L', pricePerUnit: 100, headBrand: 'Coca Cola'
  },
  {
    serialNumber: 8, srNo: 1, brandName: 'Coca Cola', subSrNo: 8,
    code: 'KOZ250KZ',
    brandFullName: '250ML PET Coke Zero RS. 10 (Pack of 28)',
    name: '250ML PET Coke Zero RS. 10 (Pack of 28)',
    ml: '250ML', type: 'PET', brand: 'Coke Zero', mrp: 'RS. 10',
    packSize: '(Pack of 28)', purchaseRate: 198, hsnCode: '22021010', gstRate: 40,
    size: '250ML', pricePerUnit: 10, headBrand: 'Coca Cola'
  },
  {
    serialNumber: 9, srNo: 1, brandName: 'Coca Cola', subSrNo: 9,
    code: 'KOZ400',
    brandFullName: '400ML PET Coke Zero RS. 20 (Pack of 24)',
    name: '400ML PET Coke Zero RS. 20 (Pack of 24)',
    ml: '400ML', type: 'PET', brand: 'Coke Zero', mrp: 'RS. 20',
    packSize: '(Pack of 24)', purchaseRate: 480, hsnCode: '22021010', gstRate: 40,
    size: '400ML', pricePerUnit: 20, headBrand: 'Coca Cola'
  },
  {
    serialNumber: 10, srNo: 1, brandName: 'Coca Cola', subSrNo: 10,
    code: 'COKEZERO',
    brandFullName: '300ML Can Coke Zero RS. 40 (Pack of 24)',
    name: '300ML Can Coke Zero RS. 40 (Pack of 24)',
    ml: '300ML', type: 'Can', brand: 'Coke Zero', mrp: 'RS. 40',
    packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 40, headBrand: 'Coca Cola'
  },
  {
    serialNumber: 11, srNo: 1, brandName: 'Coca Cola', subSrNo: 11,
    code: 'DKO300',
    brandFullName: '300ML Can Coke Dite RS. 40 (Pack of 24)',
    name: '300ML Can Coke Dite RS. 40 (Pack of 24)',
    ml: '300ML', type: 'Can', brand: 'Coke Dite', mrp: 'RS. 40',
    packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 40, headBrand: 'Coca Cola'
  },

  // ===================== 2. THUMPS UP (Sr No. 2) =====================
  {
    serialNumber: 12, srNo: 2, brandName: 'Thumps Up', subSrNo: 1,
    code: 'TUP200/TUP200P',
    brandFullName: '200ML RGB Thumps Up RS. 10 (Pack of 24)',
    name: '200ML RGB Thumps Up RS. 10 (Pack of 24)',
    ml: '200ML', type: 'RGB', brand: 'Thumps Up', mrp: 'RS. 10',
    packSize: '(Pack of 24)', purchaseRate: 150, hsnCode: '22021010', gstRate: 40,
    size: '200ML', pricePerUnit: 10, headBrand: 'Thumps Up'
  },
  {
    serialNumber: 13, srNo: 2, brandName: 'Thumps Up', subSrNo: 2,
    code: 'TUP300/TUP300P',
    brandFullName: '300ML RGB Thumps Up RS. 25 (Pack of 24)',
    name: '300ML RGB Thumps Up RS. 25 (Pack of 24)',
    ml: '300ML', type: 'RGB', brand: 'Thumps Up', mrp: 'RS. 25',
    packSize: '(Pack of 24)', purchaseRate: 380, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 25, headBrand: 'Thumps Up'
  },
  {
    serialNumber: 14, srNo: 2, brandName: 'Thumps Up', subSrNo: 3,
    code: 'TUPC300',
    brandFullName: '300ML Can Thumps Up RS. 40 (Pack of 24)',
    name: '300ML Can Thumps Up RS. 40 (Pack of 24)',
    ml: '300ML', type: 'Can', brand: 'Thumps Up', mrp: 'RS. 40',
    packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 40, headBrand: 'Thumps Up'
  },
  {
    serialNumber: 15, srNo: 2, brandName: 'Thumps Up', subSrNo: 4,
    code: 'TU25028',
    brandFullName: '250ML PET Thumps Up RS. 20 (Pack of 28)',
    name: '250ML PET Thumps Up RS. 20 (Pack of 28)',
    ml: '250ML', type: 'PET', brand: 'Thumps Up', mrp: 'RS. 20',
    packSize: '(Pack of 28)', purchaseRate: 435, hsnCode: '22021010', gstRate: 40,
    size: '250ML', pricePerUnit: 20, headBrand: 'Thumps Up'
  },
  {
    serialNumber: 16, srNo: 2, brandName: 'Thumps Up', subSrNo: 5,
    code: 'TUP740',
    brandFullName: '740ML PET Thumps Up RS. 35 (Pack of 24)',
    name: '740ML PET Thumps Up RS. 35 (Pack of 24)',
    ml: '740ML', type: 'PET', brand: 'Thumps Up', mrp: 'RS. 35',
    packSize: '(Pack of 24)', purchaseRate: 700, hsnCode: '22021010', gstRate: 40,
    size: '740ML', pricePerUnit: 35, headBrand: 'Thumps Up'
  },
  {
    serialNumber: 17, srNo: 2, brandName: 'Thumps Up', subSrNo: 6,
    code: 'TU100015',
    brandFullName: '1L PET Thumps Up RS. 50 (Pack of 15)',
    name: '1L PET Thumps Up RS. 50 (Pack of 15)',
    ml: '1L', type: 'PET', brand: 'Thumps Up', mrp: 'RS. 50',
    packSize: '(Pack of 15)', purchaseRate: 600, hsnCode: '22021010', gstRate: 40,
    size: '1L', pricePerUnit: 50, headBrand: 'Thumps Up'
  },
  {
    serialNumber: 18, srNo: 2, brandName: 'Thumps Up', subSrNo: 7,
    code: 'TU2.25',
    brandFullName: '2.25L PET Thumps Up RS. 100 (Pack of 9)',
    name: '2.25L PET Thumps Up RS. 100 (Pack of 9)',
    ml: '2.25L', type: 'PET', brand: 'Thumps Up', mrp: 'RS. 100',
    packSize: '(Pack of 9)', purchaseRate: 730, hsnCode: '22021010', gstRate: 40,
    size: '2.25L', pricePerUnit: 100, headBrand: 'Thumps Up'
  },
  {
    serialNumber: 19, srNo: 2, brandName: 'Thumps Up', subSrNo: 8,
    code: 'TUPX250',
    brandFullName: '250ML PET Thumps Up XFORCE RS. 10 (Pack of 28)',
    name: '250ML PET Thumps Up XFORCE RS. 10 (Pack of 28)',
    ml: '250ML', type: 'PET', brand: 'Thumps Up XFORCE', mrp: 'RS. 10',
    packSize: '(Pack of 28)', purchaseRate: 198, hsnCode: '22021010', gstRate: 40,
    size: '250ML', pricePerUnit: 10, headBrand: 'Thumps Up'
  },
  {
    serialNumber: 20, srNo: 2, brandName: 'Thumps Up', subSrNo: 9,
    code: 'TASPP400',
    brandFullName: '400ML PET Thumps Up XFORCE RS. 20 (Pack of 24)',
    name: '400ML PET Thumps Up XFORCE RS. 20 (Pack of 24)',
    ml: '400ML', type: 'PET', brand: 'Thumps Up XFORCE', mrp: 'RS. 20',
    packSize: '(Pack of 24)', purchaseRate: 480, hsnCode: '22021010', gstRate: 40,
    size: '400ML', pricePerUnit: 20, headBrand: 'Thumps Up'
  },
  {
    serialNumber: 21, srNo: 2, brandName: 'Thumps Up', subSrNo: 10,
    code: 'CTU25028',
    brandFullName: '250ML PET Thmps Up Charged Energy Drink RS. 15 (Pack of 28)',
    name: '250ML PET Thmps Up Charged Energy Drink RS. 15 (Pack of 28)',
    ml: '250ML', type: 'PET', brand: 'Thmps Up Charged Energy Drink', mrp: 'RS. 15',
    packSize: '(Pack of 28)', purchaseRate: 280, hsnCode: '22021010', gstRate: 40,
    size: '250ML', pricePerUnit: 15, headBrand: 'Thumps Up'
  },

  // ===================== 3. SPRITE (Sr No. 3) =====================
  {
    serialNumber: 22, srNo: 3, brandName: 'Sprite', subSrNo: 1,
    code: 'SPR200/SPR200P',
    brandFullName: '200ML RGB Sprite RS. 10 (Pack of 24)',
    name: '200ML RGB Sprite RS. 10 (Pack of 24)',
    ml: '200ML', type: 'RGB', brand: 'Sprite', mrp: 'RS. 10',
    packSize: '(Pack of 24)', purchaseRate: 150, hsnCode: '22021010', gstRate: 40,
    size: '200ML', pricePerUnit: 10, headBrand: 'Sprite'
  },
  {
    serialNumber: 23, srNo: 3, brandName: 'Sprite', subSrNo: 2,
    code: 'SPR300/SPR300P',
    brandFullName: '300ML RGB Sprite RS. 25 (Pack of 24)',
    name: '300ML RGB Sprite RS. 25 (Pack of 24)',
    ml: '300ML', type: 'RGB', brand: 'Sprite', mrp: 'RS. 25',
    packSize: '(Pack of 24)', purchaseRate: 380, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 25, headBrand: 'Sprite'
  },
  {
    serialNumber: 24, srNo: 3, brandName: 'Sprite', subSrNo: 3,
    code: 'SPRC300',
    brandFullName: '300ML Can Sprite RS. 40 (Pack of 24)',
    name: '300ML Can Sprite RS. 40 (Pack of 24)',
    ml: '300ML', type: 'Can', brand: 'Sprite', mrp: 'RS. 40',
    packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 40, headBrand: 'Sprite'
  },
  {
    serialNumber: 25, srNo: 3, brandName: 'Sprite', subSrNo: 4,
    code: 'SP25028',
    brandFullName: '250ML PET Sprite RS. 20 (Pack of 28)',
    name: '250ML PET Sprite RS. 20 (Pack of 28)',
    ml: '250ML', type: 'PET', brand: 'Sprite', mrp: 'RS. 20',
    packSize: '(Pack of 28)', purchaseRate: 435, hsnCode: '22021010', gstRate: 40,
    size: '250ML', pricePerUnit: 20, headBrand: 'Sprite'
  },
  {
    serialNumber: 26, srNo: 3, brandName: 'Sprite', subSrNo: 5,
    code: 'SPR740',
    brandFullName: '740ML PET Sprite RS. 35 (Pack of 24)',
    name: '740ML PET Sprite RS. 35 (Pack of 24)',
    ml: '740ML', type: 'PET', brand: 'Sprite', mrp: 'RS. 35',
    packSize: '(Pack of 24)', purchaseRate: 700, hsnCode: '22021010', gstRate: 40,
    size: '740ML', pricePerUnit: 35, headBrand: 'Sprite'
  },
  {
    serialNumber: 27, srNo: 3, brandName: 'Sprite', subSrNo: 6,
    code: 'SP100015',
    brandFullName: '1L PET Sprite RS. 50 (Pack of 15)',
    name: '1L PET Sprite RS. 50 (Pack of 15)',
    ml: '1L', type: 'PET', brand: 'Sprite', mrp: 'RS. 50',
    packSize: '(Pack of 15)', purchaseRate: 600, hsnCode: '22021010', gstRate: 40,
    size: '1L', pricePerUnit: 50, headBrand: 'Sprite'
  },
  {
    serialNumber: 28, srNo: 3, brandName: 'Sprite', subSrNo: 7,
    code: 'SP2.25',
    brandFullName: '2.25L PET Sprite RS. 100 (Pack of 9)',
    name: '2.25L PET Sprite RS. 100 (Pack of 9)',
    ml: '2.25L', type: 'PET', brand: 'Sprite', mrp: 'RS. 100',
    packSize: '(Pack of 9)', purchaseRate: 730, hsnCode: '22021010', gstRate: 40,
    size: '2.25L', pricePerUnit: 100, headBrand: 'Sprite'
  },
  {
    serialNumber: 29, srNo: 3, brandName: 'Sprite', subSrNo: 8,
    code: 'SPZ250',
    brandFullName: '250ML PET Sprite Zero RS. 10 (Pack of 28)',
    name: '250ML PET Sprite Zero RS. 10 (Pack of 28)',
    ml: '250ML', type: 'PET', brand: 'Sprite Zero', mrp: 'RS. 10',
    packSize: '(Pack of 28)', purchaseRate: 198, hsnCode: '22021010', gstRate: 40,
    size: '250ML', pricePerUnit: 10, headBrand: 'Sprite'
  },
  {
    serialNumber: 30, srNo: 3, brandName: 'Sprite', subSrNo: 9,
    code: 'SPZ400',
    brandFullName: '400ML PET Sprite Zero RS. 20 (Pack of 24)',
    name: '400ML PET Sprite Zero RS. 20 (Pack of 24)',
    ml: '400ML', type: 'PET', brand: 'Sprite Zero', mrp: 'RS. 20',
    packSize: '(Pack of 24)', purchaseRate: 480, hsnCode: '22021010', gstRate: 40,
    size: '400ML', pricePerUnit: 20, headBrand: 'Sprite'
  },

  // ===================== 4. FANTA (Sr No. 4) =====================
  {
    serialNumber: 31, srNo: 4, brandName: 'Fanta', subSrNo: 1,
    code: 'FNO200/FNO200P',
    brandFullName: '200ML RGB Fanta RS. 10 (Pack of 24)',
    name: '200ML RGB Fanta RS. 10 (Pack of 24)',
    ml: '200ML', type: 'RGB', brand: 'Fanta', mrp: 'RS. 10',
    packSize: '(Pack of 24)', purchaseRate: 150, hsnCode: '22021010', gstRate: 40,
    size: '200ML', pricePerUnit: 10, headBrand: 'Fanta'
  },
  {
    serialNumber: 32, srNo: 4, brandName: 'Fanta', subSrNo: 2,
    code: 'FNO300/FNO300P',
    brandFullName: '300ML RGB Fanta RS. 25 (Pack of 24)',
    name: '300ML RGB Fanta RS. 25 (Pack of 24)',
    ml: '300ML', type: 'RGB', brand: 'Fanta', mrp: 'RS. 25',
    packSize: '(Pack of 24)', purchaseRate: 380, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 25, headBrand: 'Fanta'
  },
  {
    serialNumber: 33, srNo: 4, brandName: 'Fanta', subSrNo: 3,
    code: 'FNOC300',
    brandFullName: '300ML Can Fanta RS. 40 (Pack of 24)',
    name: '300ML Can Fanta RS. 40 (Pack of 24)',
    ml: '300ML', type: 'Can', brand: 'Fanta', mrp: 'RS. 40',
    packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 40, headBrand: 'Fanta'
  },
  {
    serialNumber: 34, srNo: 4, brandName: 'Fanta', subSrNo: 4,
    code: 'FO25028',
    brandFullName: '250ML PET Fanta RS. 20 (Pack of 28)',
    name: '250ML PET Fanta RS. 20 (Pack of 28)',
    ml: '250ML', type: 'PET', brand: 'Fanta', mrp: 'RS. 20',
    packSize: '(Pack of 28)', purchaseRate: 435, hsnCode: '22021010', gstRate: 40,
    size: '250ML', pricePerUnit: 20, headBrand: 'Fanta'
  },
  {
    serialNumber: 35, srNo: 4, brandName: 'Fanta', subSrNo: 5,
    code: 'FNO740',
    brandFullName: '740ML PET Fanta RS. 35 (Pack of 24)',
    name: '740ML PET Fanta RS. 35 (Pack of 24)',
    ml: '740ML', type: 'PET', brand: 'Fanta', mrp: 'RS. 35',
    packSize: '(Pack of 24)', purchaseRate: 700, hsnCode: '22021010', gstRate: 40,
    size: '740ML', pricePerUnit: 35, headBrand: 'Fanta'
  },
  {
    serialNumber: 36, srNo: 4, brandName: 'Fanta', subSrNo: 6,
    code: 'FO100015',
    brandFullName: '1L PET Fanta RS. 50 (Pack of 15)',
    name: '1L PET Fanta RS. 50 (Pack of 15)',
    ml: '1L', type: 'PET', brand: 'Fanta', mrp: 'RS. 50',
    packSize: '(Pack of 15)', purchaseRate: 600, hsnCode: '22021010', gstRate: 40,
    size: '1L', pricePerUnit: 50, headBrand: 'Fanta'
  },
  {
    serialNumber: 37, srNo: 4, brandName: 'Fanta', subSrNo: 7,
    code: 'FO2.25',
    brandFullName: '2.25L PET Fanta RS. 100 (Pack of 9)',
    name: '2.25L PET Fanta RS. 100 (Pack of 9)',
    ml: '2.25L', type: 'PET', brand: 'Fanta', mrp: 'RS. 100',
    packSize: '(Pack of 9)', purchaseRate: 730, hsnCode: '22021010', gstRate: 40,
    size: '2.25L', pricePerUnit: 100, headBrand: 'Fanta'
  },

  // ===================== 5. LIMCA (Sr No. 5) =====================
  {
    serialNumber: 38, srNo: 5, brandName: 'Limca', subSrNo: 1,
    code: 'LIM200/LIM200P',
    brandFullName: '200ML RGB Limca RS. 10 (Pack of 24)',
    name: '200ML RGB Limca RS. 10 (Pack of 24)',
    ml: '200ML', type: 'RGB', brand: 'Limca', mrp: 'RS. 10',
    packSize: '(Pack of 24)', purchaseRate: 150, hsnCode: '22021010', gstRate: 40,
    size: '200ML', pricePerUnit: 10, headBrand: 'Limca'
  },
  {
    serialNumber: 39, srNo: 5, brandName: 'Limca', subSrNo: 2,
    code: 'LIM300/LIM300P',
    brandFullName: '300ML RGB Limca RS. 25 (Pack of 24)',
    name: '300ML RGB Limca RS. 25 (Pack of 24)',
    ml: '300ML', type: 'RGB', brand: 'Limca', mrp: 'RS. 25',
    packSize: '(Pack of 24)', purchaseRate: 380, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 25, headBrand: 'Limca'
  },
  {
    serialNumber: 40, srNo: 5, brandName: 'Limca', subSrNo: 3,
    code: 'LIMC300',
    brandFullName: '300ML Can Limca RS. 40 (Pack of 24)',
    name: '300ML Can Limca RS. 40 (Pack of 24)',
    ml: '300ML', type: 'Can', brand: 'Limca', mrp: 'RS. 40',
    packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22021010', gstRate: 40,
    size: '300ML', pricePerUnit: 40, headBrand: 'Limca'
  },
  {
    serialNumber: 41, srNo: 5, brandName: 'Limca', subSrNo: 4,
    code: 'LIM25028',
    brandFullName: '250ML PET Limca RS. 20 (Pack of 28)',
    name: '250ML PET Limca RS. 20 (Pack of 28)',
    ml: '250ML', type: 'PET', brand: 'Limca', mrp: 'RS. 20',
    packSize: '(Pack of 28)', purchaseRate: 435, hsnCode: '22021010', gstRate: 40,
    size: '250ML', pricePerUnit: 20, headBrand: 'Limca'
  },
  {
    serialNumber: 42, srNo: 5, brandName: 'Limca', subSrNo: 5,
    code: 'LIM740',
    brandFullName: '740ML PET Limca RS. 35 (Pack of 24)',
    name: '740ML PET Limca RS. 35 (Pack of 24)',
    ml: '740ML', type: 'PET', brand: 'Limca', mrp: 'RS. 35',
    packSize: '(Pack of 24)', purchaseRate: 700, hsnCode: '22021010', gstRate: 40,
    size: '740ML', pricePerUnit: 35, headBrand: 'Limca'
  },
  {
    serialNumber: 43, srNo: 5, brandName: 'Limca', subSrNo: 6,
    code: 'LIM100015',
    brandFullName: '1L PET Limca RS. 50 (Pack of 15)',
    name: '1L PET Limca RS. 50 (Pack of 15)',
    ml: '1L', type: 'PET', brand: 'Limca', mrp: 'RS. 50',
    packSize: '(Pack of 15)', purchaseRate: 600, hsnCode: '22021010', gstRate: 40,
    size: '1L', pricePerUnit: 50, headBrand: 'Limca'
  },
  {
    serialNumber: 44, srNo: 5, brandName: 'Limca', subSrNo: 7,
    code: 'LIM2.25',
    brandFullName: '2.25L PET Limca RS. 100 (Pack of 9)',
    name: '2.25L PET Limca RS. 100 (Pack of 9)',
    ml: '2.25L', type: 'PET', brand: 'Limca', mrp: 'RS. 100',
    packSize: '(Pack of 9)', purchaseRate: 730, hsnCode: '22021010', gstRate: 40,
    size: '2.25L', pricePerUnit: 100, headBrand: 'Limca'
  },

  // ===================== 6. MAAZA (Sr No. 6) =====================
  {
    serialNumber: 45, srNo: 6, brandName: 'Maaza', subSrNo: 1,
    code: 'MZRT135',
    brandFullName: '135ML Tetra Tetra Maaza Mango RS. 9 (Pack of 40)',
    name: '135ML Tetra Tetra Maaza Mango RS. 9 (Pack of 40)',
    ml: '135ML', type: 'Tetra', brand: 'Tetra Maaza Mango', mrp: 'RS. 9',
    packSize: '(Pack of 40)', purchaseRate: 260, hsnCode: '22029920', gstRate: 5,
    size: '135ML', pricePerUnit: 9, headBrand: 'Maaza'
  },
  {
    serialNumber: 46, srNo: 6, brandName: 'Maaza', subSrNo: 2,
    code: 'MZM250P',
    brandFullName: '250ML PET Maaza Mango RS. 18 (Pack of 30)',
    name: '250ML PET Maaza Mango RS. 18 (Pack of 30)',
    ml: '250ML', type: 'PET', brand: 'Maaza Mango', mrp: 'RS. 18',
    packSize: '(Pack of 30)', purchaseRate: 450, hsnCode: '22029920', gstRate: 5,
    size: '250ML', pricePerUnit: 18, headBrand: 'Maaza'
  },
  {
    serialNumber: 47, srNo: 6, brandName: 'Maaza', subSrNo: 3,
    code: 'MZM600',
    brandFullName: '600ML PET Maaza Mango RS. 35 (Pack of 24)',
    name: '600ML PET Maaza Mango RS. 35 (Pack of 24)',
    ml: '600ML', type: 'PET', brand: 'Maaza Mango', mrp: 'RS. 35',
    packSize: '(Pack of 24)', purchaseRate: 670, hsnCode: '22029920', gstRate: 5,
    size: '600ML', pricePerUnit: 35, headBrand: 'Maaza'
  },
  {
    serialNumber: 48, srNo: 6, brandName: 'Maaza', subSrNo: 4,
    code: 'MZM850',
    brandFullName: '850ML PET Maaza Mango RS. 50 (Pack of 24)',
    name: '850ML PET Maaza Mango RS. 50 (Pack of 24)',
    ml: '850ML', type: 'PET', brand: 'Maaza Mango', mrp: 'RS. 50',
    packSize: '(Pack of 24)', purchaseRate: 650, hsnCode: '22029920', gstRate: 5,
    size: '850ML', pricePerUnit: 50, headBrand: 'Maaza'
  },
  {
    serialNumber: 49, srNo: 6, brandName: 'Maaza', subSrNo: 5,
    code: 'MZM1.2',
    brandFullName: '1.2L PET Maaza Mango RS. 70 (Pack of 12)',
    name: '1.2L PET Maaza Mango RS. 70 (Pack of 12)',
    ml: '1.2L', type: 'PET', brand: 'Maaza Mango', mrp: 'RS. 70',
    packSize: '(Pack of 12)', purchaseRate: 700, hsnCode: '22029920', gstRate: 5,
    size: '1.2L', pricePerUnit: 70, headBrand: 'Maaza'
  },

  // ===================== 7. MINUTE MAID (Sr No. 7) =====================
  {
    serialNumber: 50, srNo: 7, brandName: 'Minute Maid', subSrNo: 1,
    code: 'MMNM135',
    brandFullName: '135ML Tetra Tetra Nimbu Masala RS. 9 (Pack of 40)',
    name: '135ML Tetra Tetra Nimbu Masala RS. 9 (Pack of 40)',
    ml: '135ML', type: 'Tetra', brand: 'Tetra Nimbu Masala', mrp: 'RS. 9',
    packSize: '(Pack of 40)', purchaseRate: 260, hsnCode: '22029920', gstRate: 5,
    size: '135ML', pricePerUnit: 9, headBrand: 'Minute Maid'
  },
  {
    serialNumber: 51, srNo: 7, brandName: 'Minute Maid', subSrNo: 2,
    code: 'MMMF135',
    brandFullName: '135ML Tetra Tetra Mixed Fruite RS. 9 (Pack of 40)',
    name: '135ML Tetra Tetra Mixed Fruite RS. 9 (Pack of 40)',
    ml: '135ML', type: 'Tetra', brand: 'Tetra Mixed Fruite', mrp: 'RS. 9',
    packSize: '(Pack of 40)', purchaseRate: 260, hsnCode: '22029920', gstRate: 5,
    size: '135ML', pricePerUnit: 9, headBrand: 'Minute Maid'
  },
  {
    serialNumber: 52, srNo: 7, brandName: 'Minute Maid', subSrNo: 3,
    code: 'MZRT150',
    brandFullName: '150ML Tetra Maaza Mango RS. 10 (Pack of 40)',
    name: '150ML Tetra Maaza Mango RS. 10 (Pack of 40)',
    ml: '150ML', type: 'Tetra', brand: 'Maaza Mango', mrp: 'RS. 10',
    packSize: '(Pack of 40)', purchaseRate: 300, hsnCode: '22029920', gstRate: 5,
    size: '150ML', pricePerUnit: 10, headBrand: 'Minute Maid'
  },
  {
    serialNumber: 53, srNo: 7, brandName: 'Minute Maid', subSrNo: 4,
    code: 'MM250_3',
    brandFullName: '250ML PET Minute Maid Pulpy Orange RS. 24 (Pack of 30)',
    name: '250ML PET Minute Maid Pulpy Orange RS. 24 (Pack of 30)',
    ml: '250ML', type: 'PET', brand: 'Minute Maid Pulpy Orange', mrp: 'RS. 24',
    packSize: '(Pack of 30)', purchaseRate: 570, hsnCode: '22029920', gstRate: 5,
    size: '250ML', pricePerUnit: 24, headBrand: 'Minute Maid'
  },
  {
    serialNumber: 54, srNo: 7, brandName: 'Minute Maid', subSrNo: 5,
    code: 'MMNM250',
    brandFullName: '250ML PET Minute Maid Nimbu RS. 24 (Pack of 30)',
    name: '250ML PET Minute Maid Nimbu RS. 24 (Pack of 30)',
    ml: '250ML', type: 'PET', brand: 'Minute Maid Nimbu', mrp: 'RS. 24',
    packSize: '(Pack of 30)', purchaseRate: 570, hsnCode: '22029920', gstRate: 5,
    size: '250ML', pricePerUnit: 24, headBrand: 'Minute Maid'
  },

  // ===================== 8. KINLEY (Sr No. 8) =====================
  {
    serialNumber: 55, srNo: 8, brandName: 'Kinley', subSrNo: 1,
    code: 'KNS300',
    brandFullName: '300ML RGB Kinley Soda RS. 9 (Pack of 24)',
    name: '300ML RGB Kinley Soda RS. 9 (Pack of 24)',
    ml: '300ML', type: 'RGB', brand: 'Kinley Soda', mrp: 'RS. 9',
    packSize: '(Pack of 24)', purchaseRate: 110, hsnCode: '22011020', gstRate: 5,
    size: '300ML', pricePerUnit: 9, headBrand: 'Kinley'
  },
  {
    serialNumber: 56, srNo: 8, brandName: 'Kinley', subSrNo: 2,
    code: 'KNS250_ASSP',
    brandFullName: '250ML PET Kinley Soda RS. 11 (Pack of 28)',
    name: '250ML PET Kinley Soda RS. 11 (Pack of 28)',
    ml: '250ML', type: 'PET', brand: 'Kinley Soda', mrp: 'RS. 11',
    packSize: '(Pack of 28)', purchaseRate: 238, hsnCode: '22011020', gstRate: 5,
    size: '250ML', pricePerUnit: 11, headBrand: 'Kinley'
  },
  {
    serialNumber: 57, srNo: 8, brandName: 'Kinley', subSrNo: 3,
    code: 'KNS750',
    brandFullName: '750ML PET Kinley Soda RS. 18 (Pack of 24)',
    name: '750ML PET Kinley Soda RS. 18 (Pack of 24)',
    ml: '750ML', type: 'PET', brand: 'Kinley Soda', mrp: 'RS. 18',
    packSize: '(Pack of 24)', purchaseRate: 280, hsnCode: '22011020', gstRate: 5,
    size: '750ML', pricePerUnit: 18, headBrand: 'Kinley'
  },
  {
    serialNumber: 58, srNo: 8, brandName: 'Kinley', subSrNo: 4,
    code: 'KNW115NF',
    brandFullName: '1L PET Kinley Water RS. 18 (Pack of 15)',
    name: '1L PET Kinley Water RS. 18 (Pack of 15)',
    ml: '1L', type: 'PET', brand: 'Kinley Water', mrp: 'RS. 18',
    packSize: '(Pack of 15)', purchaseRate: 130, hsnCode: '22011010', gstRate: 5,
    size: '1L', pricePerUnit: 18, headBrand: 'Kinley'
  },
  {
    serialNumber: 59, srNo: 8, brandName: 'Kinley', subSrNo: 5,
    code: 'KNW500NF',
    brandFullName: '500ML PET Kinley Water RS. 9 (Pack of 24)',
    name: '500ML PET Kinley Water RS. 9 (Pack of 24)',
    ml: '500ML', type: 'PET', brand: 'Kinley Water', mrp: 'RS. 9',
    packSize: '(Pack of 24)', purchaseRate: 130, hsnCode: '22011010', gstRate: 5,
    size: '500ML', pricePerUnit: 9, headBrand: 'Kinley'
  },
  {
    serialNumber: 60, srNo: 8, brandName: 'Kinley', subSrNo: 6,
    code: 'KNW115',
    brandFullName: '1L PET Kinley Plus Water RS. 30 (Pack of 15)',
    name: '1L PET Kinley Plus Water RS. 30 (Pack of 15)',
    ml: '1L', type: 'PET', brand: 'Kinley Plus Water', mrp: 'RS. 30',
    packSize: '(Pack of 15)', purchaseRate: 190, hsnCode: '22011010', gstRate: 5,
    size: '1L', pricePerUnit: 30, headBrand: 'Kinley'
  },

  // ===================== 9. SMART WATER (Sr No. 9) =====================
  {
    serialNumber: 61, srNo: 9, brandName: 'Smart Water', subSrNo: 1,
    code: 'GSW750_12NF',
    brandFullName: '750Ml PET Smart Water RS. 50 (Pack of 15)',
    name: '750Ml PET Smart Water RS. 50 (Pack of 15)',
    ml: '750Ml', type: 'PET', brand: 'Smart Water', mrp: 'RS. 50',
    packSize: '(Pack of 15)', purchaseRate: 400, hsnCode: '22011010', gstRate: 5,
    size: '750Ml', pricePerUnit: 50, headBrand: 'Smart Water'
  },

  // ===================== 10. PREDATOR (Sr No. 10) =====================
  {
    serialNumber: 62, srNo: 10, brandName: 'Predator', subSrNo: 1,
    code: 'PRE300',
    brandFullName: '300Ml Can Predator Energy Drink RS. 60 (Pack of 24)',
    name: '300Ml Can Predator Energy Drink RS. 60 (Pack of 24)',
    ml: '300Ml', type: 'Can', brand: 'Predator Energy Drink', mrp: 'RS. 60',
    packSize: '(Pack of 24)', purchaseRate: 1000, hsnCode: '22021010', gstRate: 40,
    size: '300Ml', pricePerUnit: 60, headBrand: 'Predator'
  },
  {
    serialNumber: 63, srNo: 10, brandName: 'Predator', subSrNo: 2,
    code: 'PEP250',
    brandFullName: '250ML PET Predator Energy Drink RS. 30 (Pack of 30)',
    name: '250ML PET Predator Energy Drink RS. 30 (Pack of 30)',
    ml: '250ML', type: 'PET', brand: 'Predator Energy Drink', mrp: 'RS. 30',
    packSize: '(Pack of 30)', purchaseRate: 775, hsnCode: '22021010', gstRate: 40,
    size: '250ML', pricePerUnit: 30, headBrand: 'Predator'
  },

  // ===================== 11. RIMZIM (Sr No. 11) =====================
  {
    serialNumber: 64, srNo: 11, brandName: 'Rimzim', subSrNo: 1,
    code: 'RZFIZ250',
    brandFullName: '250ML PET Rimzim Jeera RS. 10 (Pack of 28)',
    name: '250ML PET Rimzim Jeera RS. 10 (Pack of 28)',
    ml: '250ML', type: 'PET', brand: 'Rimzim Jeera', mrp: 'RS. 10',
    packSize: '(Pack of 28)', purchaseRate: 200, hsnCode: '22021010', gstRate: 40,
    size: '250ML', pricePerUnit: 10, headBrand: 'Rimzim'
  },

  // ===================== 12. SCHWEPPES (Sr No. 12) =====================
  {
    serialNumber: 65, srNo: 12, brandName: 'Schweppes', subSrNo: 1,
    code: 'STW300',
    brandFullName: '300Ml Can Schweppes Tonic Water RS. 60 (Pack of 24)',
    name: '300Ml Can Schweppes Tonic Water RS. 60 (Pack of 24)',
    ml: '300Ml', type: 'Can', brand: 'Schweppes Tonic Water', mrp: 'RS. 60',
    packSize: '(Pack of 24)', purchaseRate: 930, hsnCode: '22021010', gstRate: 40,
    size: '300Ml', pricePerUnit: 60, headBrand: 'Schweppes'
  },
  {
    serialNumber: 66, srNo: 12, brandName: 'Schweppes', subSrNo: 2,
    code: 'SGAC300',
    brandFullName: '300Ml Can Schweppes Ginger Ale RS. 60 (Pack of 24)',
    name: '300Ml Can Schweppes Ginger Ale RS. 60 (Pack of 24)',
    ml: '300Ml', type: 'Can', brand: 'Schweppes Ginger Ale', mrp: 'RS. 60',
    packSize: '(Pack of 24)', purchaseRate: 930, hsnCode: '22021010', gstRate: 40,
    size: '300Ml', pricePerUnit: 60, headBrand: 'Schweppes'
  },
  {
    serialNumber: 67, srNo: 12, brandName: 'Schweppes', subSrNo: 3,
    code: 'SSWSC300',
    brandFullName: '300Ml Can Schweppes Soda Water RS. 55 (Pack of 24)',
    name: '300Ml Can Schweppes Soda Water RS. 55 (Pack of 24)',
    ml: '300Ml', type: 'Can', brand: 'Schweppes Soda Water', mrp: 'RS. 55',
    packSize: '(Pack of 24)', purchaseRate: 900, hsnCode: '22011020', gstRate: 5,
    size: '300Ml', pricePerUnit: 55, headBrand: 'Schweppes'
  },

  // ===================== 13. MONSTER (Sr No. 13) =====================
  {
    serialNumber: 68, srNo: 13, brandName: 'Monster', subSrNo: 1,
    code: 'MON350',
    brandFullName: '350ML Can Monster Energy Drink RS. 125 (Pack of 24)',
    name: '350ML Can Monster Energy Drink RS. 125 (Pack of 24)',
    ml: '350ML', type: 'Can', brand: 'Monster Energy Drink', mrp: 'RS. 125',
    packSize: '(Pack of 24)', purchaseRate: 1800, hsnCode: '22021010', gstRate: 40,
    size: '350ML', pricePerUnit: 125, headBrand: 'Monster'
  },

  // ===================== 14. OTHERS (Sr No. 14) =====================
  {
    serialNumber: 69, srNo: 14, brandName: 'Others', subSrNo: 1,
    code: 'SHEET',
    brandFullName: 'SHEET',
    name: 'SHEET',
    ml: 'NA', type: 'NA', brand: 'SHEET', mrp: 'NA',
    packSize: 'NA', purchaseRate: 0, hsnCode: '', gstRate: 0,
    size: 'NA', pricePerUnit: 0, headBrand: 'Others'
  },
  {
    serialNumber: 70, srNo: 14, brandName: 'Others', subSrNo: 2,
    code: 'PAILLOT',
    brandFullName: 'PAILLOT',
    name: 'PAILLOT',
    ml: 'NA', type: 'NA', brand: 'PAILLOT', mrp: 'NA',
    packSize: 'NA', purchaseRate: 0, hsnCode: '', gstRate: 0,
    size: 'NA', pricePerUnit: 0, headBrand: 'Others'
  }
];

async function resetProducts() {
  try {
    console.log('🔌 Connecting to MongoDB Atlas...');
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB Atlas');

    const db = mongoose.connection.db;
    const collection = db.collection('products');

    // Step 1: Count existing products
    const existingCount = await collection.countDocuments();
    console.log(`\n📊 Existing products in database: ${existingCount}`);

    // Step 2: DELETE ALL existing products
    console.log('\n🗑️  DELETING ALL existing products...');
    const deleteResult = await collection.deleteMany({});
    console.log(`✅ Deleted ${deleteResult.deletedCount} products`);

    // Step 3: Drop all indexes (to avoid unique constraint issues), then recreate
    console.log('\n🔧 Dropping existing indexes...');
    try {
      await collection.dropIndexes();
      console.log('✅ Indexes dropped');
    } catch (err) {
      console.log('⚠️  Index drop warning (non-critical):', err.message);
    }

    // Step 4: Verify collection is empty
    const afterDeleteCount = await collection.countDocuments();
    console.log(`\n📊 Products after delete: ${afterDeleteCount}`);
    if (afterDeleteCount !== 0) {
      throw new Error('DELETE FAILED - Collection is not empty!');
    }

    // Step 5: Prepare products for insertion (add active, quantity, timestamps)
    const productsToInsert = products.map(p => ({
      ...p,
      active: true,
      quantity: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    }));

    // Step 6: Validate - check for duplicate brandFullNames
    const brandFullNames = productsToInsert.map(p => p.brandFullName);
    const duplicates = brandFullNames.filter((name, idx) => brandFullNames.indexOf(name) !== idx);
    if (duplicates.length > 0) {
      throw new Error(`DUPLICATE brandFullNames found: ${duplicates.join(', ')}`);
    }

    // Step 7: Validate - check for duplicate codes
    const codes = productsToInsert.map(p => p.code);
    const dupCodes = codes.filter((code, idx) => codes.indexOf(code) !== idx);
    if (dupCodes.length > 0) {
      throw new Error(`DUPLICATE codes found: ${dupCodes.join(', ')}`);
    }

    // Step 8: INSERT all 70 products
    console.log(`\n📥 Inserting ${productsToInsert.length} fresh products...`);
    const insertResult = await collection.insertMany(productsToInsert);
    console.log(`✅ Successfully inserted ${insertResult.insertedCount} products`);

    // Step 9: Recreate indexes
    console.log('\n🔧 Recreating indexes...');
    await collection.createIndex({ code: 1 });
    await collection.createIndex({ brandFullName: 1 }, { unique: true });
    await collection.createIndex({ active: 1 });
    await collection.createIndex({ name: 1 });
    await collection.createIndex({ active: 1, name: 1, size: 1 });
    await collection.createIndex({ name: 'text', brandFullName: 'text' });
    console.log('✅ All indexes recreated');

    // Step 10: Final verification
    const finalCount = await collection.countDocuments();
    console.log(`\n========================================`);
    console.log(`✅ FINAL PRODUCT COUNT: ${finalCount}`);
    console.log(`========================================`);

    if (finalCount !== 70) {
      console.log(`⚠️  WARNING: Expected 70 products, got ${finalCount}`);
    } else {
      console.log(`✅ PERFECT: Exactly 70 products in database`);
    }

    // Step 11: Print verification table
    console.log('\n📋 VERIFICATION - All 70 Products:');
    console.log('─'.repeat(120));
    console.log(`${'No'.padEnd(4)} ${'Code'.padEnd(16)} ${'Brand Full Name'.padEnd(55)} ${'Rate'.padEnd(6)} ${'HSN'.padEnd(10)} ${'GST'.padEnd(5)}`);
    console.log('─'.repeat(120));

    const allProducts = await collection.find({}).sort({ serialNumber: 1 }).toArray();
    for (const p of allProducts) {
      console.log(
        `${String(p.serialNumber).padEnd(4)} ${(p.code || '').padEnd(16)} ${(p.brandFullName || '').padEnd(55)} ${String(p.purchaseRate).padEnd(6)} ${(p.hsnCode || '').padEnd(10)} ${String(p.gstRate).padEnd(5)}`
      );
    }
    console.log('─'.repeat(120));

    // Verify brand group counts
    console.log('\n📊 Products per Brand Group:');
    const brandGroups = {};
    for (const p of allProducts) {
      const bg = p.brandName || 'Unknown';
      brandGroups[bg] = (brandGroups[bg] || 0) + 1;
    }
    for (const [brand, count] of Object.entries(brandGroups)) {
      console.log(`   ${brand}: ${count} products`);
    }

  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
    console.error(error.stack);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

resetProducts();

/**
 * Product Service
 * Business logic for product management
 */

import Product from '../models/Product.js';
import StockIn from '../models/StockIn.js';

/**
 * Create a new product
 */
export const createProduct = async (productData) => {
  const product = new Product(productData);
  await product.save();
  return product;
};

/**
 * Get all products
 */
export const getAllProducts = async (activeOnly = false, page = 1, limit = 100) => {
  const query = activeOnly ? { active: true } : {};
  const skip = (page - 1) * limit;
  
  const [products, total] = await Promise.all([
    Product.find(query)
      // Return all fields for product selection
      .sort({ brandFullName: 1, name: 1, size: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Product.countDocuments(query)
  ]);
  
  // Get stock quantities for all products
  const productIds = products.map(p => p._id);
  const stockAggregation = await StockIn.aggregate([
    {
      $match: {
        productId: { $in: productIds }
      }
    },
    {
      $group: {
        _id: '$productId',
        totalQuantity: { $sum: '$remainingQuantity' }
      }
    }
  ]);
  
  // Create a map of productId to quantity
  const stockMap = new Map();
  stockAggregation.forEach(item => {
    stockMap.set(item._id.toString(), item.totalQuantity);
  });
  
  // Add quantity to each product
  const productsWithStock = products.map(product => ({
    ...product,
    availableQuantity: stockMap.get(product._id.toString()) || 0
  }));
  
  return {
    products: productsWithStock,
    pagination: {
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalRecords: total,
      hasNext: page < Math.ceil(total / limit),
      hasPrev: page > 1
    }
  };
};

/**
 * Get product by ID
 */
export const getProductById = async (productId) => {
  const product = await Product.findById(productId)
    // Return all fields
    .lean();
  
  if (!product) {
    throw new Error('Product not found');
  }
  
  return product;
};

/**
 * Update product
 */
export const updateProduct = async (productId, updateData) => {
  const product = await Product.findByIdAndUpdate(
    productId,
    { ...updateData, updatedAt: Date.now() },
    { new: true, runValidators: true }
  );
  
  if (!product) {
    throw new Error('Product not found');
  }
  
  return product;
};

/**
 * Delete (deactivate) product
 */
export const deleteProduct = async (productId) => {
  const product = await Product.findByIdAndUpdate(
    productId,
    { active: false, updatedAt: Date.now() },
    { new: true }
  );
  
  if (!product) {
    throw new Error('Product not found');
  }
  
  return product;
};

/**
 * Search products by name or size
 */
export const searchProducts = async (searchTerm) => {
  const products = await Product.find({
    active: true,
    $or: [
      { name: { $regex: searchTerm, $options: 'i' } },
      { size: { $regex: searchTerm, $options: 'i' } }
    ]
  }).sort({ name: 1, size: 1 });
  
  return products;
};

/**
 * Get product statistics
 */
export const getProductStats = async () => {
  const totalProducts = await Product.countDocuments();
  const activeProducts = await Product.countDocuments({ active: true });
  
  return {
    totalProducts,
    activeProducts,
    inactiveProducts: totalProducts - activeProducts
  };
};

import CustomerPricing from '../models/CustomerPricing.js';
import Product from '../models/Product.js';
import Wholesaler from '../models/Wholesaler.js';

// ============================================================
// GET all wholesaler customers with pricing info
// GET /api/customer-pricing/customers
// ============================================================
export const getWholesaleCustomers = async (req, res) => {
  try {
    const { search } = req.query;
    const filter = { active: true };

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { businessName: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } }
      ];
    }

    const customers = await Wholesaler.find(filter)
      .select('name businessName phone city address')
      .sort({ name: 1 })
      .lean();

    // Get count of custom prices per customer
    const pricingCounts = await CustomerPricing.aggregate([
      { $match: { active: true } },
      { $group: { _id: '$customerId', count: { $sum: 1 } } }
    ]);

    const countMap = {};
    pricingCounts.forEach(p => { countMap[p._id.toString()] = p.count; });

    const result = customers.map(c => ({
      ...c,
      customPriceCount: countMap[c._id.toString()] || 0
    }));

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error fetching wholesale customers:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============================================================
// GET all products with customer-specific pricing for a customer
// GET /api/customer-pricing/customers/:customerId/products
// ============================================================
export const getCustomerProducts = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { search } = req.query;

    // Get all active products
    const productFilter = { active: true };
    if (search) {
      productFilter.$or = [
        { brandFullName: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
        { brandName: { $regex: search, $options: 'i' } }
      ];
    }

    const products = await Product.find(productFilter)
      .select('brandFullName name code brandName pricePerUnit packSize mrp size ml type')
      .sort({ brandFullName: 1 })
      .lean();

    // Get custom pricing for this customer
    const customPrices = await CustomerPricing.find({
      customerId,
      active: true
    }).lean();

    const priceMap = {};
    customPrices.forEach(cp => {
      priceMap[cp.productId.toString()] = {
        customRate: cp.customRate,
        pricingId: cp._id,
        notes: cp.notes,
        updatedAt: cp.updatedAt
      };
    });

    // Merge products with custom pricing
    const result = products.map(product => {
      const custom = priceMap[product._id.toString()];
      return {
        ...product,
        defaultRate: product.pricePerUnit || 0,
        customRate: custom ? custom.customRate : null,
        hasCustomPrice: !!custom,
        pricingId: custom ? custom.pricingId : null,
        pricingNotes: custom ? custom.notes : null,
        pricingUpdatedAt: custom ? custom.updatedAt : null
      };
    });

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error fetching customer products:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============================================================
// SET or UPDATE custom price for a customer-product pair
// POST /api/customer-pricing/set
// ============================================================
export const setCustomPrice = async (req, res) => {
  try {
    const { customerId, productId, customRate, notes } = req.body;

    if (!customerId || !productId || customRate === undefined || customRate === null) {
      return res.status(400).json({
        success: false,
        message: 'customerId, productId and customRate are required'
      });
    }

    if (customRate < 0) {
      return res.status(400).json({
        success: false,
        message: 'Custom rate cannot be negative'
      });
    }

    // Get customer and product info for denormalization
    const [customer, product] = await Promise.all([
      Wholesaler.findById(customerId).select('name phone').lean(),
      Product.findById(productId).select('brandFullName name code pricePerUnit').lean()
    ]);

    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Upsert: create or update
    const pricing = await CustomerPricing.findOneAndUpdate(
      { customerId, productId },
      {
        customerId,
        customerName: customer.name,
        customerPhone: customer.phone,
        productId,
        productCode: product.code,
        productName: product.brandFullName || product.name,
        customRate: Number(customRate),
        defaultRate: product.pricePerUnit || 0,
        setBy: req.user?._id,
        active: true,
        notes: notes || ''
      },
      { upsert: true, new: true, runValidators: true }
    );

    res.json({
      success: true,
      message: `Rate set to ₹${customRate} for ${customer.name} - ${product.brandFullName || product.name}`,
      data: pricing
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'Duplicate pricing entry' });
    }
    console.error('Error setting custom price:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============================================================
// BULK SET prices for a customer (multiple products at once)
// POST /api/customer-pricing/bulk-set
// ============================================================
export const bulkSetPrices = async (req, res) => {
  try {
    const { customerId, prices } = req.body;
    // prices = [{ productId, customRate, notes? }, ...]

    if (!customerId || !prices || !Array.isArray(prices) || prices.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'customerId and prices array are required'
      });
    }

    const customer = await Wholesaler.findById(customerId).select('name phone').lean();
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    // Get all products
    const productIds = prices.map(p => p.productId);
    const products = await Product.find({ _id: { $in: productIds } })
      .select('brandFullName name code pricePerUnit')
      .lean();

    const productMap = {};
    products.forEach(p => { productMap[p._id.toString()] = p; });

    // Build bulk operations
    const bulkOps = prices
      .filter(p => p.customRate !== undefined && p.customRate !== null && p.customRate >= 0)
      .map(p => {
        const product = productMap[p.productId];
        if (!product) return null;

        return {
          updateOne: {
            filter: { customerId, productId: p.productId },
            update: {
              $set: {
                customerId,
                customerName: customer.name,
                customerPhone: customer.phone,
                productId: p.productId,
                productCode: product.code,
                productName: product.brandFullName || product.name,
                customRate: Number(p.customRate),
                defaultRate: product.pricePerUnit || 0,
                setBy: req.user?._id,
                active: true,
                notes: p.notes || ''
              }
            },
            upsert: true
          }
        };
      })
      .filter(Boolean);

    if (bulkOps.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid prices to set' });
    }

    const result = await CustomerPricing.bulkWrite(bulkOps);

    res.json({
      success: true,
      message: `Updated ${result.modifiedCount + result.upsertedCount} prices for ${customer.name}`,
      data: {
        modified: result.modifiedCount,
        created: result.upsertedCount
      }
    });
  } catch (error) {
    console.error('Error bulk setting prices:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============================================================
// REMOVE custom price (revert to default)
// DELETE /api/customer-pricing/:pricingId
// ============================================================
export const removeCustomPrice = async (req, res) => {
  try {
    const { pricingId } = req.params;

    const pricing = await CustomerPricing.findByIdAndDelete(pricingId);
    if (!pricing) {
      return res.status(404).json({ success: false, message: 'Pricing not found' });
    }

    res.json({
      success: true,
      message: `Custom price removed for ${pricing.productName}. Will use default rate.`
    });
  } catch (error) {
    console.error('Error removing custom price:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============================================================
// GET rates for a customer (used by counter sale at bill time)
// GET /api/customer-pricing/rates/:customerId
// Returns a map of productId -> customRate
// ============================================================
export const getCustomerRates = async (req, res) => {
  try {
    const { customerId } = req.params;

    // First try to find via CounterSaleCustomer -> originalCustomerId
    // Or directly if customerId is a Wholesaler
    let wholesalerId = customerId;

    // Check if this is a CounterSaleCustomer and get the wholesaler reference
    const { default: CounterSaleCustomer } = await import('../models/CounterSaleCustomer.js');
    const counterCustomer = await CounterSaleCustomer.findById(customerId)
      .select('originalCustomerId originalCustomerType customerType')
      .lean();

    if (counterCustomer) {
      if (counterCustomer.originalCustomerId) {
        wholesalerId = counterCustomer.originalCustomerId;
      }
      // Only wholesalers have custom pricing
      if (counterCustomer.customerType !== 'Wholesaler' && counterCustomer.originalCustomerType !== 'Wholesaler') {
        return res.json({ success: true, data: {} });
      }
    }

    const pricing = await CustomerPricing.find({
      customerId: wholesalerId,
      active: true
    })
      .select('productId customRate')
      .lean();

    // Return as a map: { productId: customRate }
    const rateMap = {};
    pricing.forEach(p => {
      rateMap[p.productId.toString()] = p.customRate;
    });

    res.json({ success: true, data: rateMap });
  } catch (error) {
    console.error('Error fetching customer rates:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

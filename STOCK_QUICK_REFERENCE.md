# Quick Reference: Stock Management System

## ✅ SINGLE SOURCE OF TRUTH

```javascript
// THIS IS THE ONLY FIELD USED FOR STOCK
Product.quantity
```

## Stock Operations

### 1. Add Stock (Purchase/Stock In)
```javascript
// Update Product.quantity directly
product.quantity += purchaseQty;
await product.save();

// StockIn record is optional history
await StockIn.create({
  productId,
  quantity: purchaseQty,
  batchNo: null,  // Optional!
  // ... other tracking fields
});
```

### 2. Reduce Stock (Picklist/Counter Sale)
```javascript
// Check availability
if (product.quantity < requiredQty) {
  return { error: 'Insufficient stock' };
}

// Deduct from Product.quantity
product.quantity -= requiredQty;
await product.save();
```

### 3. Return Stock
```javascript
// Add back to Product.quantity
product.quantity += returnedQty;
await product.save();
```

## Key Points

### ✅ DO:
- Always use `Product.quantity` for stock checks
- Always update `Product.quantity` for stock changes
- Make `batchNo` optional or null
- Use StockIn for history/audit trail only

### ❌ DON'T:
- Don't use `StockIn.remainingQuantity` for stock calculations
- Don't require `batchNo` in purchases
- Don't lookup batches for FIFO
- Don't have multiple quantity sources

## Database Schema

```javascript
// Product Model (MAIN)
{
  code: String,
  name: String,
  quantity: Number,  // ⭐ SINGLE SOURCE OF TRUTH
  purchaseRate: Number,
  mrp: String,
  // ...
}

// StockIn Model (HISTORY ONLY)
{
  productId: ObjectId,
  quantity: Number,  // For history
  batchNo: String,  // OPTIONAL!
  remainingQuantity: Number,  // For tracking only
  dateReceived: Date,
  // ...
}
```

## Migration Status

✅ Unique constraint on batchNo removed  
✅ All stock operations updated to use Product.quantity  
✅ Database indexes updated  
✅ No data conflicts  

## Testing Commands

```bash
# Check product stock
GET /api/products/:id
# Response: { quantity: 1000 }

# Add stock
POST /api/stock/in
Body: { productId, quantity: 100 }

# Assign picklist (reduces stock)
POST /api/driver-load/finalize-build

# Check stock again
GET /api/products/:id
# Response: { quantity: 900 } (if 100 was sold)
```

---

**Remember**: Product.quantity is the ONLY field that matters for stock!

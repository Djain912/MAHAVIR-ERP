# 🛒 Counter Sale - Quick Reference

## 🚀 Quick Start

### Start Counter Sale App
```powershell
cd "C:\Users\djain\Desktop\MAHAVIR ERP\counter-sale-app"
npm install
npm run dev
```
**URL**: http://localhost:3001

---

## 📋 Customer Workflow

### 1. Login (Phone-First!)
```
Step 1: Enter phone number (10 digits)
        → Existing user? Login directly
        → New user? Go to Step 2

Step 2 (New Users Only):
Name: John Doe
Type: ☑️ Wholesaler / ☐ Retailer
```

### 2. Create Order
- 🔍 Search products
- ➕ Add to cart
- 📝 Submit order
- Status: **Pending Approval**

### 3. Track Orders
- View all orders in "My Orders"
- ✏️ Edit pending orders
- ❌ Cancel pending orders
- 💰 See prices after admin approval

---

## 👨‍💼 Admin Workflow

### Step 1: View Orders
Admin Dashboard → Counter Sale Orders

### Step 2: Approve Order
1. Click **"Approve"** on pending order
2. Set price per unit for each item
3. System calculates total
4. Click **"Approve Order"**
5. ✅ Status: Pending → **Approved**
6. 💳 Payment: **Credited (Unpaid)**

### Step 3: Record Payment
1. Click **"Record Payment"**
2. Select method:
   - 💵 **Cash**: Direct entry
   - 📝 **Cheque**: Enter cheque number, date, bank
   - 💻 **Online**: Enter transaction ID
3. Click **"Mark as Paid"**
4. ✅ Payment: Credited → **Paid**
5. 🔗 Auto-records in respective module

---

## 🔄 Order Status Flow

```
📝 Pending → 👍 Approved → 💰 Paid
   (Editable)  (Locked)     (Complete)
```

---

## 💰 Payment Integration

| Method | Records In | Additional Info |
|--------|-----------|----------------|
| Cash | Cash Management | Direct payment |
| Cheque | Cheque Management | Cheque #, Date, Bank |
| Online | Cash Management | Transaction ID |

---

## 📊 Key Features

✅ Simple login (Name + Phone only)  
✅ Real-time product search  
✅ Stock availability check  
✅ Edit orders until approved  
✅ Admin sets pricing  
✅ Auto-marked as Credited (unpaid)  
✅ Multiple payment methods  
✅ Payment syncs with existing modules  

---

## 🎯 Customer Actions

| Action | Status Required | Notes |
|--------|----------------|-------|
| Create Order | - | Always allowed |
| Edit Order | **Pending** | Can't edit after approval |
| Cancel Order | **Pending** | Can't cancel after approval |
| View Orders | - | See all orders anytime |

---

## 👨‍💼 Admin Actions

| Action | Status Required | Result |
|--------|----------------|--------|
| Approve Order | **Pending** | Sets prices, locks order |
| Record Payment | **Approved** | Marks as paid |
| View Statistics | - | Dashboard overview |

---

## 🔗 API Quick Reference

### Customer Endpoints (No Auth)
```http
POST   /api/counter-sale/login
GET    /api/counter-sale/products
POST   /api/counter-sale/orders
GET    /api/counter-sale/orders/customer/:id
PUT    /api/counter-sale/orders/:id
DELETE /api/counter-sale/orders/:id
```

### Admin Endpoints (Auth Required)
```http
GET    /api/counter-sale/admin/orders
POST   /api/counter-sale/admin/orders/:id/approve
POST   /api/counter-sale/admin/orders/:id/payment
GET    /api/counter-sale/admin/stats
```

---

## 🚦 Testing Steps

### Customer Test
1. Open http://localhost:3001
2. Login with name + phone
3. Search and add products
4. Submit order
5. Check "My Orders"

### Admin Test
1. Open http://localhost:3000
2. Go to Counter Sale Orders
3. Approve pending order (set prices)
4. Record payment (Cash/Cheque/Online)
5. Verify in respective module

---

## 📞 Common Issues

### "Cannot connect to server"
- ✅ Check backend is running: `cd backend; npm run dev`

### "Product not showing"
- ✅ Ensure product has `remainingQuantity > 0`

### "Cannot edit order"
- ✅ Orders can only be edited if status is **Pending**

### "Payment not recorded"
- ✅ Order must be **Approved** before recording payment
- ✅ Check admin has proper role permissions

---

## 📁 Order Number Format
```
CS-000001
CS-000002
CS-000003
...
```
Auto-increments for each order

---

## 🎨 Status Colors

| Status | Color | Icon |
|--------|-------|------|
| Pending | 🟡 Yellow | ⏳ |
| Approved | 🟢 Green | ✅ |
| Cancelled | 🔴 Red | ❌ |
| Credited | 🟠 Orange | 💳 |
| Paid | 🟢 Green | ✅ |

---

**Ready to Use!** 🎉

All features implemented and integrated with existing system.

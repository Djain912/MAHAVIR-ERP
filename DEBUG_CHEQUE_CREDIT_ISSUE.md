de# 🧪 DEBUGGING GUIDE - Cheque Credit Ledger Integration

## ✅ Debug Logging Added

I've added comprehensive debug logging to trace the issue. The backend server has been restarted and is now ready with debug logs.

## 🔍 What to Do Now

### Step 1: Test Clearing a Cheque
1. **Go to Cheque Management page** in admin dashboard
2. **Find any cheque** (doesn't matter which source for now)
3. **Mark it as "Cleared"**
4. **Check the backend terminal** (PowerShell node terminal)

### Step 2: Look for Debug Logs
You should see logs like this:
```
🔍 [CHEQUE STATUS UPDATE] Cheque Details:
  - Cheque Number: CHQ123
  - Current Status: Pending
  - New Status: Cleared
  - Source: Credit Recovery  <-- KEY: What source does it have?
  - CreatedFrom: Cash Collection Auto-Sync
  - CreditUpdated: false
  - ShopType: Retailer
  - RetailerId: 6903752181ae10c90416cdaa
  - WholesalerId: undefined

🔍 [CREDIT RECOVERY CHECK] Checking conditions:
  - status === Cleared: true
  - !creditUpdated: true
  - source === Credit Recovery: true  <-- KEY: Does this show true?
  - All conditions met: true

✅ [CREDIT RECOVERY] Conditions matched! Processing credit update...
✅ Credit Recovery Cheque CHQ123 cleared - Outstanding credit reduced for Retailer
```

### Step 3: Identify the Issue
The debug logs will show us:
1. **What source value the cheque actually has** (might be undefined, null, or different spelling)
2. **Whether the condition checks pass**
3. **Whether the credit update code runs**

## 🔧 Possible Issues

### Issue 1: Cheque has no source field
- Log will show: `Source: undefined` or `Source: null`
- **Solution**: Cheques created before source field was added need migration

### Issue 2: Source has different value
- Log might show: `Source: Manual Entry` or `Source: Direct Collection`
- **Solution**: You're testing wrong cheque type (need Credit/Bounce Recovery cheque)

### Issue 3: Source has extra spaces or different case
- Log might show: `Source: credit recovery` (lowercase) or `Source: Credit Recovery ` (extra space)
- **Solution**: Fix string comparison or database values

### Issue 4: Condition check fails
- Log shows conditions but `All conditions met: false`
- **Solution**: One of the conditions is failing (creditUpdated might be true already)

## 📋 How to Find Credit Recovery / Bounce Recovery Cheques

### Option A: Check Database Directly
Run this in MongoDB:
```javascript
db.chequemanagements.find({ source: "Credit Recovery" }).limit(5)
db.chequemanagements.find({ source: "Bounce Recovery" }).limit(5)
```

### Option B: Create Test Cheque
1. Go to Collection Details (Bifurcation page)
2. Create a collection with `creditReceivedAllocations` containing a cheque
3. This will create a cheque with `source: 'Credit Recovery'`
4. Then try clearing it

### Option C: Create Bounce Recovery Cheque
1. Go to Cheque Management
2. Find a bounced cheque
3. Click "Record Recovery" → Enter new cheque details
4. This creates cheque with `source: 'Bounce Recovery'`
5. Then try clearing it

## 📊 Next Steps After Testing

Once you try clearing a cheque:
1. **Copy the debug logs from backend terminal**
2. **Share them with me**
3. I'll identify the exact issue from the logs
4. We'll fix it immediately

---

**Current Status**: 🟡 Debug logging active, waiting for test
**Backend Server**: ✅ Running on port 5000
**Debug Logs**: ✅ Enabled and ready

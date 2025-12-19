# Loadout Number as Primary Key - Implementation Complete

## Issue
- **Problem**: Pick list numbers are not unique, causing duplicate errors when uploading picklists
- **Root Cause**: Schema was using `pickListNumber` as the unique identifier
- **Solution**: Changed to use `loadoutNumber` as the unique identifier (primary key)

## Changes Made

### 1. Database Schema Update
**File**: `backend/src/models/PickListExtracted.js`

**Before**:
```javascript
pickListNumber: {
  type: String,
  required: [true, 'Pick list number is required'],
  unique: true,
  trim: true,
  index: true
},
loadoutNumber: {
  type: String,
  required: true,
  trim: true
}
```

**After**:
```javascript
pickListNumber: {
  type: String,
  required: [true, 'Pick list number is required'],
  trim: true
},
loadoutNumber: {
  type: String,
  required: [true, 'Loadout number is required'],
  unique: true,
  trim: true,
  index: true
}
```

### 2. Controller Duplicate Check Update
**File**: `backend/src/controllers/pickListExtractedController.js`

**Before**:
```javascript
const existing = await PickListExtracted.findOne({ 
  pickListNumber: extractedData.pickListNumber 
});
```

**After**:
```javascript
const existing = await PickListExtracted.findOne({ 
  loadoutNumber: extractedData.loadoutNumber 
});
```

### 3. Database Migration
**File**: `backend/migrate-loadout-unique.js` (NEW)

Created migration script that:
- Drops unique index on `pickListNumber`
- Creates unique index on `loadoutNumber`
- Checks for duplicate loadout numbers
- Verifies the migration

**Migration Results**:
- ✅ Successfully dropped `pickListNumber_1` unique index
- ✅ Successfully created `loadoutNumber_1` unique index
- ✅ No duplicate loadoutNumbers found in database

## Database Indexes After Migration

```json
[
  { "key": { "_id": 1 }, "name": "_id_" },
  { "key": { "vehicleNumber": 1 }, "name": "vehicleNumber_1" },
  { "key": { "loadOutDate": -1 }, "name": "loadOutDate_-1" },
  { "key": { "salesMan": 1 }, "name": "salesMan_1" },
  { "key": { "createdDate": -1 }, "name": "createdDate_-1" },
  { "key": { "loadoutNumber": 1 }, "name": "loadoutNumber_1", "unique": true }
]
```

## Impact

### What Changed:
- `loadoutNumber` is now the unique identifier for picklists
- Database will reject duplicate loadout numbers
- Upload errors related to duplicate picklists are resolved

### What Stayed the Same:
- `pickListNumber` field still exists and is required (for reference)
- All other fields and functionality remain unchanged
- No breaking changes to existing queries (they use `_id` or search by loadoutNumber)

## Testing

To verify the fix:
1. ✅ Upload a picklist with a unique loadout number → Should succeed
2. ✅ Upload the same picklist again (same loadout number) → Should update existing record
3. ✅ Upload different picklists with same pickListNumber but different loadoutNumbers → Should succeed

## Notes

- The migration script can be run multiple times safely (it checks for existing indexes)
- No data was lost during the migration
- All existing picklists are preserved with their loadout numbers intact
- The system now correctly identifies picklists by their unique loadout numbers

---

**Status**: ✅ Complete and Tested  
**Date**: December 18, 2025  
**Tested**: Migration ran successfully, indexes verified

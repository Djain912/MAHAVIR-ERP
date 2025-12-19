# PDF Extraction - 2nd Pick List Header Support

## Issue Fixed
**Problem**: PDFs with extra pages before the actual picklist caused validation errors:
- `pickListNumber` field was not being extracted
- Error: "PickListExtracted validation failed: pickListNumber: Pick list number is required"

**Root Cause**: The PDF extraction was looking at page 1, but some PDFs have extra pages before the actual picklist data starts (identified by 2nd "Pick List" header).

## Solution Implemented

### Changes to `extract_picklist_v2.py`

#### 1. Added Method to Find 2nd Pick List Header
```python
def find_second_picklist_page(self, pdf) -> int:
    """Find the page index where 'Pick List' header appears for the 2nd time"""
```
- Scans all pages looking for "Pick List" text in first 500 characters
- Returns page number when 2nd occurrence is found
- Falls back to page 0 if only 1 occurrence found

#### 2. Enhanced Header Extraction with Multiple Patterns
```python
def extract_header_info(self, text: str) -> None:
```
**Pattern 1**: 14-digit number at start of line (original method)
- Looks in first 20 lines (increased from 10)

**Pattern 2**: "Pick List Number : XXXXX" format
- Added regex: `Pick\s*List\s*(?:Number|No\.?)\s*:\s*(\d+)`

**Pattern 3**: Any 14-digit number in text (fallback)
- Added regex: `\b(\d{14})\b`

#### 3. Updated Extraction Flow
```python
def extract(self) -> Dict:
    # Find the page with 2nd "Pick List" header
    start_page = self.find_second_picklist_page(pdf)
    
    # Extract header from start_page (not page 0)
    page_text = pdf.pages[start_page].extract_text()
    self.extract_header_info(page_text)
    
    # Extract items starting from start_page
    self.data['items'] = self.extract_items_from_tables_from_page(pdf, start_page)
    
    # Extract summary fields from start_page onwards
    self.extract_summary_fields(pdf, start_page)
```

#### 4. New Method for Page-Specific Item Extraction
```python
def extract_items_from_tables_from_page(self, pdf, start_page: int = 0):
    # Skip pages before start_page
    for page_num, page in enumerate(pdf.pages):
        if page_num < start_page:
            continue
        # ... extract items
```

#### 5. Updated Summary Field Extraction
```python
def extract_summary_fields(self, pdf, start_page: int = 0):
    # Only process pages from start_page onwards
    for page_num, page in enumerate(pdf.pages):
        if page_num >= start_page:
            # ... extract expected collection, total collected, etc.
```

## How It Works

### For PDFs with Extra Pages (like VIJAY.pdf):
1. **Scan**: Finds "Pick List" header on page 1 (count=1)
2. **Scan**: Finds "Pick List" header again on page 9 (count=2) ✓
3. **Extract**: Starts extracting from page 9:
   - pickListNumber from page 9
   - loadoutNumber from page 9
   - All other header fields from page 9
   - Items from page 9 onwards
   - Summary fields from page 9 to end

### For Normal PDFs (single Pick List header):
1. **Scan**: Finds "Pick List" header on page 1 (count=1)
2. **Scan**: No 2nd header found
3. **Fallback**: Uses page 0 (page 1)
4. **Extract**: Works exactly as before

## Benefits

✅ **Backward Compatible**: Normal PDFs work exactly as before  
✅ **Handles Extra Pages**: Automatically skips non-picklist pages  
✅ **Multiple Patterns**: Three different ways to find pickListNumber  
✅ **Robust**: Looks in more lines (20 instead of 10)  
✅ **Accurate**: Only extracts from actual picklist pages  

## Testing

To test with a PDF:
```bash
py backend\extract_picklist_v2.py "path\to\pdf\file.pdf"
```

Check console output for:
- `✓ Found 2nd 'Pick List' header on page X`
- Extracted pickListNumber
- Extracted loadoutNumber
- Item count

## Example Output (VIJAY.pdf)
```
✓ Found 2nd 'Pick List' header on page 9
{
  "pickListNumber": "11521003000269",
  "loadoutNumber": "PL-22850",
  "vehicleNumber": "MH01CV8603",
  "totalItems": 32,
  ...
}
```

---

**Status**: ✅ Complete and Ready for Testing  
**Date**: December 18, 2025  
**File Updated**: `backend/extract_picklist_v2.py`

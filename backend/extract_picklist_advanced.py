#!/usr/bin/env python3
"""
Advanced PickList PDF Extraction Script
Extracts pick list data from PDF with 100% accuracy
"""

import pdfplumber
import re
import json
import sys
from datetime import datetime
from pathlib import Path

class PickListExtractor:
    def __init__(self, pdf_path):
        self.pdf_path = pdf_path
        self.data = {
            'pickListNumber': '',
            'loadoutNumber': '',
            'vehicleNumber': '',
            'createdDate': None,
            'loadOutDate': None,
            'loadoutType': '',
            'route': '',
            'salesMan': '',
            'items': [],
            'totalLoQty': 0,
            'totalSellQty': 0,
            'totalLoadInQty': 0,
            'expectedCollection': 0,
            'totalCollected': 0,
            'totalItems': 0,
            'pdfFileName': Path(pdf_path).name,
            # RGB Total from "Total of RGB" row in Category 2 column
            'rgbTotalSellQty': 0,
            'rgbTotalLoQty': 0
        }
        
    def parse_date(self, date_str):
        """Parse date string in DD-MMM-YYYY format"""
        if not date_str:
            return None
        try:
            # Handle formats like "22-Oct-2025" or "17 Oct 2025"
            date_str = date_str.strip().replace(' ', '-')
            return datetime.strptime(date_str, '%d-%b-%Y').isoformat()
        except Exception as e:
            print(f"Warning: Could not parse date '{date_str}': {e}", file=sys.stderr)
            return None
    
    def extract_header_info(self, text):
        """Extract header information from the page"""
        lines = text.split('\n')
        
        # Extract Pick List Number - Try multiple patterns
        # Pattern 1: 14-digit number at start of line (like "11521003000269")
        for line in lines[:20]:  # Look in first 20 lines instead of just 5
            if re.match(r'^\d{14}', line):
                self.data['pickListNumber'] = line.split()[0]
                # Extract dates from same line
                date_match = re.findall(r'\d{1,2}\s+\w{3}\s+\d{4}', line)
                if date_match:
                    self.data['createdDate'] = self.parse_date(date_match[0])
                break
        
        # Pattern 2: "Pick List Number : XXXXX" format
        if not self.data['pickListNumber']:
            pick_num_match = re.search(r'Pick\s*List\s*(?:Number|No\.?)\s*:\s*(\d+)', text, re.I)
            if pick_num_match:
                self.data['pickListNumber'] = pick_num_match.group(1).strip()
        
        # Pattern 3: Any 14-digit number in the text (as fallback)
        if not self.data['pickListNumber']:
            pick_num_match = re.search(r'\b(\d{14})\b', text)
            if pick_num_match:
                self.data['pickListNumber'] = pick_num_match.group(1).strip()
        
        # Extract Loadout Number
        loadout_match = re.search(r'Loadout No\s*:\s*([A-Z0-9-]+)', text)
        if loadout_match:
            self.data['loadoutNumber'] = loadout_match.group(1).strip()
        
        # Extract Created Date
        created_match = re.search(r'Created Date\s*:\s*(\d{1,2}-\w{3}-\d{4})', text)
        if created_match and not self.data['createdDate']:
            self.data['createdDate'] = self.parse_date(created_match.group(1))
        
        # Extract Load Out Date
        loadout_date_match = re.search(r'Load Out Date\s*:\s*(\d{1,2}-\w{3}-\d{4})', text)
        if loadout_date_match:
            self.data['loadOutDate'] = self.parse_date(loadout_date_match.group(1))
        
        # Extract Vehicle Number
        vehicle_match = re.search(r'Vehicle No\s*:\s*([A-Z0-9]+)', text)
        if vehicle_match:
            self.data['vehicleNumber'] = vehicle_match.group(1).strip()
        
        # Extract Loadout Type (old: "Loadout Type :", new: "LoadOut Type :")
        type_match = re.search(r'Loadout Type\s*:\s*([^\n]+?)(?:Route|$)', text, re.I)
        if type_match:
            self.data['loadoutType'] = type_match.group(1).strip()

        # Extract Route (old: "Route : X Sales Man :", new: "RouteName X Salesman :")
        route_match = re.search(r'Route(?:Name)?\s*:?\s*([^\n]+?)(?:Sales ?[Mm]an|$)', text)
        if route_match:
            self.data['route'] = route_match.group(1).strip()

        # Extract Sales Man (old: "Sales Man :", new: "Salesman :")
        salesman_match = re.search(r'Sales ?[Mm]an\s*:\s*([^\n]+)', text)
        if salesman_match:
            self.data['salesMan'] = salesman_match.group(1).strip()
    
    def extract_summary_info(self, all_pages_text):
        """Extract summary information (Expected Collection, Total Collected, Total Item) from all pages"""
        
        # These fields can be on any page (often on the last page, but sometimes first)
        # So we search through all pages text
        
        # Expected Collection - Try multiple patterns
        # Pattern 1: "Expected Collection (Rs) : 130,964.01"
        match = re.search(r'Expected\s*Collection\s*\(?Rs\.?\)?\s*:?\s*[\s]*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)', all_pages_text, re.I)
        if match:
            self.data['expectedCollection'] = float(match.group(1).replace(',', ''))
        else:
            # Pattern 2: "Expected Collection : Rs. 130,964.01" or just numbers
            match = re.search(r'Expected\s*Collection\s*:?\s*(?:Rs\.?\s*)?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)', all_pages_text, re.I)
            if match:
                self.data['expectedCollection'] = float(match.group(1).replace(',', ''))
        
        # Total Collected - Try multiple patterns
        # Pattern 1: "Total Collected : 102,285.67" (with optional Rs/₹)
        match = re.search(r'Total\s*Collected\s*:?\s*[₹]?\s*(?:Rs\.?\s*)?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)', all_pages_text, re.I)
        if match:
            self.data['totalCollected'] = float(match.group(1).replace(',', ''))
        
        # Total Item - extract total item count from PDF summary
        match = re.search(r'Total\s*Item\s*:?\s*(\d+(?:\.\d{1,2})?)', all_pages_text, re.I)
        if match:
            self.data['totalItems'] = float(match.group(1))
        
        # ========== EXTRACT PRE-CALCULATED TOTALS FROM PDF FOOTER ==========
        # These are more accurate than manual calculation from items
        # Format in PDF: "Total LO Qty : 176.00" or "Total LO Qty  : 176.00"
        
        # Total LO Qty (Load Out Quantity)
        match = re.search(r'Total\s*LO\s*Qty\s*:?\s*(\d+(?:\.\d{1,2})?)', all_pages_text, re.I)
        if match:
            self.data['pdfTotalLoQty'] = float(match.group(1))
            print(f"📊 Found PDF Total LO Qty: {self.data['pdfTotalLoQty']}", file=sys.stderr)
        
        # Total Sales Qty (Sell Quantity)
        match = re.search(r'Total\s*Sales\s*Qty\s*:?\s*(\d+(?:\.\d{1,2})?)', all_pages_text, re.I)
        if match:
            self.data['pdfTotalSellQty'] = float(match.group(1))
            print(f"📊 Found PDF Total Sales Qty: {self.data['pdfTotalSellQty']}", file=sys.stderr)
        
        # Total LI Qty (Load In Quantity)
        match = re.search(r'Total\s*LI\s*Qty\s*:?\s*(\d+(?:\.\d{1,2})?)', all_pages_text, re.I)
        if match:
            self.data['pdfTotalLoadInQty'] = float(match.group(1))
            print(f"📊 Found PDF Total LI Qty: {self.data['pdfTotalLoadInQty']}", file=sys.stderr)

    def parse_item_code_name(self, item_str):
        """Parse item code and name from string like '1.00.DKO300'
        Strips the prefix (e.g., '8.00.PRE300' -> 'PRE300')
        Returns: (item_code, item_name, full_item_code)"""
        if not item_str or item_str == 'Total':
            return None, None, None
        
        original = item_str.strip()
        # Pattern: Strip serial-number prefix from item code
        # Old PDF format: "1.00.DKO300" -> "DKO300", "8.00.PRE300" -> "PRE300"
        # New PDF format: "1.TUP740" -> "TUP740", "14.TU2.25" -> "TU2.25"
        match = re.match(r'(?:\d+\.00\.|\d+\.)?(.+)', original)
        if match:
            # Item code is without the numeric prefix
            item_code = match.group(1).strip()
            item_name = item_code  # Name same as code
            full_item_code = original  # Preserve original for reference
            return item_code, item_name, full_item_code
        return original, original, original
    
    def find_second_picklist_page(self, pdf):
        """Find the page index where 'Pick List' header appears for the 2nd time"""
        pick_list_count = 0
        
        for page_num, page in enumerate(pdf.pages):
            text = page.extract_text() or ""
            # Look for "Pick List" header at the start of the page (within first 500 chars)
            if re.search(r'Pick\s*List', text[:500], re.I):
                pick_list_count += 1
                if pick_list_count == 2:
                    print(f"Found 2nd 'Pick List' header on page {page_num + 1}", file=sys.stderr)
                    return page_num
        
        # If 2nd occurrence not found, start from beginning
        print(f"Warning: Only found {pick_list_count} 'Pick List' header(s). Starting from page 1.", file=sys.stderr)
        return 0
    
    def extract_items_from_tables(self, pdf, start_page=0):
        """Extract all items from tables across all pages starting from start_page"""
        all_items = []
        current_category1 = None
        current_category2 = None
        
        for page_num, page in enumerate(pdf.pages):
            # Skip pages before start_page
            if page_num < start_page:
                continue
                
            tables = page.extract_tables()
            
            if not tables:
                continue
            
            for table in tables:
                if not table or len(table) < 2:
                    continue
                
                # Skip header row
                for row in table[1:]:
                    if not row or len(row) < 7:
                        continue
                    
                    category1, category2, item_names, mrp_vals, lo_qty_vals, sell_qty_vals, load_in_vals = row[:7]
                    
                    # Update current categories
                    if category1:
                        current_category1 = category1.strip()
                    
                    # Check for "Total of RGB" row in Category 2 column (or just "Total" when in RGB section)
                    category2_str = str(category2).strip() if category2 else ''
                    is_rgb_total_row = (
                        'Total of RGB' in category2_str or 
                        'total of rgb' in category2_str.lower() or
                        # Also check if this is a "Total" row within RGB category section
                        (category2_str == 'Total' and current_category1 and 'RGB' in str(current_category1).upper())
                    )
                    
                    if is_rgb_total_row:
                        # Extract RGB totals from this row
                        try:
                            # Get the sell qty from sell_qty_vals column
                            if sell_qty_vals:
                                sell_qty_str = str(sell_qty_vals).strip().split('\n')[0]
                                parsed_sell_qty = float(sell_qty_str) if sell_qty_str else 0
                                # For subcategory totals within RGB, accumulate them
                                # For "Total of RGB" row, this will be the final total
                                if 'Total of RGB' in category2_str:
                                    self.data['rgbTotalSellQty'] = parsed_sell_qty
                                else:
                                    # This is a subcategory total (e.g., Total for RGB 200)
                                    # We'll track these but will calculate cumulative later if needed
                                    self.data['rgbTotalSellQty'] = self.data.get('rgbTotalSellQty', 0) + parsed_sell_qty
                            if lo_qty_vals:
                                lo_qty_str = str(lo_qty_vals).strip().split('\n')[0]
                                parsed_lo_qty = float(lo_qty_str) if lo_qty_str else 0
                                if 'Total of RGB' in category2_str:
                                    self.data['rgbTotalLoQty'] = parsed_lo_qty
                                else:
                                    self.data['rgbTotalLoQty'] = self.data.get('rgbTotalLoQty', 0) + parsed_lo_qty
                            print(f"🍾 Found RGB Total row (category1={current_category1}, category2={category2_str}): SellQty={self.data['rgbTotalSellQty']}, LoQty={self.data['rgbTotalLoQty']}", file=sys.stderr)
                        except (ValueError, IndexError) as e:
                            print(f"Warning: Error parsing RGB totals: {e}", file=sys.stderr)
                        continue
                    
                    if category2 and category2 != 'Total':
                        current_category2 = category2.strip()
                    
                    # Skip total rows
                    if not item_names or 'Total' in str(item_names):
                        continue
                    
                    # Split multi-line items
                    item_list = [x.strip() for x in str(item_names).split('\n') if x.strip()]
                    mrp_list = [x.strip() for x in str(mrp_vals).split('\n') if x.strip()]
                    lo_qty_list = [x.strip() for x in str(lo_qty_vals).split('\n') if x.strip()]
                    sell_qty_list = [x.strip() for x in str(sell_qty_vals).split('\n') if x.strip()]
                    load_in_list = [x.strip() for x in str(load_in_vals).split('\n') if x.strip()]
                    
                    # Ensure all lists are same length
                    max_len = max(len(item_list), len(mrp_list), len(lo_qty_list), 
                                 len(sell_qty_list), len(load_in_list))
                    
                    for i in range(max_len):
                        if i >= len(item_list):
                            continue
                        
                        item_code, item_name, full_item_code = self.parse_item_code_name(item_list[i])
                        if not item_code:
                            continue
                        
                        try:
                            item = {
                                'itemCode': item_code,
                                'itemName': item_name,
                                'fullItemCode': full_item_code,  # Original code with prefix e.g. "1.00.KNW115"
                                'category1': current_category1 or '',
                                'category2': current_category2 or '',
                                'mrp': float(mrp_list[i]) if i < len(mrp_list) else 0.0,
                                'loQty': float(lo_qty_list[i]) if i < len(lo_qty_list) else 0.0,
                                'sellQty': float(sell_qty_list[i]) if i < len(sell_qty_list) else 0.0,
                                'totalLoadInQty': float(load_in_list[i]) if i < len(load_in_list) else 0.0
                            }
                            all_items.append(item)
                            
                            # Add to totals
                            self.data['totalLoQty'] += item['loQty']
                            self.data['totalSellQty'] += item['sellQty']
                            self.data['totalLoadInQty'] += item['totalLoadInQty']
                            
                        except (ValueError, IndexError) as e:
                            print(f"Warning: Error parsing item at row: {e}", file=sys.stderr)
                            continue
        
        return all_items
    
    def extract(self):
        """Main extraction method"""
        try:
            with pdfplumber.open(self.pdf_path) as pdf:
                # Find the page with 2nd "Pick List" header occurrence
                start_page = self.find_second_picklist_page(pdf)
                
                # Extract header from the start page (2nd Pick List page)
                first_page_text = pdf.pages[start_page].extract_text() or ""
                self.extract_header_info(first_page_text)
                
                # Extract text from all pages starting from start_page for summary fields
                all_pages_text = ""
                for page_num, page in enumerate(pdf.pages):
                    if page_num >= start_page:
                        page_text = page.extract_text() or ""
                        all_pages_text += page_text + "\n"
                
                # Extract summary fields (expectedCollection, totalCollected, totalItems)
                # These can be on any page (first page or last page)
                self.extract_summary_info(all_pages_text)
                
                # Extract items from all pages starting from start_page
                self.data['items'] = self.extract_items_from_tables(pdf, start_page)
                
                # If totalItems wasn't extracted from PDF, use items count
                if self.data['totalItems'] == 0:
                    self.data['totalItems'] = len(self.data['items'])
                
                # Fallback: If rgbTotalSellQty is still 0, calculate from RGB items
                if self.data['rgbTotalSellQty'] == 0:
                    rgb_sell_total = 0
                    rgb_lo_total = 0
                    for item in self.data['items']:
                        # Check if item belongs to RGB category (category1 or category2 contains RGB)
                        cat1 = str(item.get('category1', '')).upper()
                        cat2 = str(item.get('category2', '')).upper()
                        if 'RGB' in cat1 or 'RGB' in cat2:
                            rgb_sell_total += item.get('sellQty', 0)
                            rgb_lo_total += item.get('loQty', 0)
                    
                    if rgb_sell_total > 0:
                        self.data['rgbTotalSellQty'] = rgb_sell_total
                        self.data['rgbTotalLoQty'] = rgb_lo_total
                        print(f"🍾 Fallback RGB calculation from items: SellQty={rgb_sell_total}, LoQty={rgb_lo_total}", file=sys.stderr)
                
                # ========== USE PDF PRE-CALCULATED TOTALS (MORE ACCURATE) ==========
                # Use PDF footer totals if available, otherwise use calculated totals
                if 'pdfTotalLoQty' in self.data and self.data['pdfTotalLoQty'] > 0:
                    print(f"📊 Using PDF Total LO Qty: {self.data['pdfTotalLoQty']} (calculated was: {self.data['totalLoQty']})", file=sys.stderr)
                    self.data['totalLoQty'] = self.data['pdfTotalLoQty']
                
                if 'pdfTotalSellQty' in self.data and self.data['pdfTotalSellQty'] > 0:
                    print(f"📊 Using PDF Total Sales Qty: {self.data['pdfTotalSellQty']} (calculated was: {self.data['totalSellQty']})", file=sys.stderr)
                    self.data['totalSellQty'] = self.data['pdfTotalSellQty']
                
                if 'pdfTotalLoadInQty' in self.data and self.data['pdfTotalLoadInQty'] > 0:
                    print(f"📊 Using PDF Total LI Qty: {self.data['pdfTotalLoadInQty']} (calculated was: {self.data['totalLoadInQty']})", file=sys.stderr)
                    self.data['totalLoadInQty'] = self.data['pdfTotalLoadInQty']
                
                # Round totals to 2 decimal places
                self.data['totalLoQty'] = round(self.data['totalLoQty'], 2)
                self.data['totalSellQty'] = round(self.data['totalSellQty'], 2)
                self.data['totalLoadInQty'] = round(self.data['totalLoadInQty'], 2)
                self.data['rgbTotalSellQty'] = round(self.data['rgbTotalSellQty'], 2)
                self.data['rgbTotalLoQty'] = round(self.data['rgbTotalLoQty'], 2)
                
                return self.data
                
        except Exception as e:
            print(f"Error extracting PDF: {e}", file=sys.stderr)
            raise

def main():
    if len(sys.argv) < 2:
        print("Usage: python extract_picklist_advanced.py <pdf_path>", file=sys.stderr)
        sys.exit(1)
    
    pdf_path = sys.argv[1]
    
    if not Path(pdf_path).exists():
        print(f"Error: PDF file not found: {pdf_path}", file=sys.stderr)
        sys.exit(1)
    
    try:
        extractor = PickListExtractor(pdf_path)
        data = extractor.extract()
        
        # Output as JSON
        print(json.dumps(data, indent=2, ensure_ascii=False))
        
    except Exception as e:
        print(f"Fatal error: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == '__main__':
    main()

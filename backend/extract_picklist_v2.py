#!/usr/bin/env python3
"""
PickList PDF Extraction v2.0
Enhanced extraction with better accuracy and comprehensive data extraction
Extracts all data in tabular format matching PDF layout
"""

import pdfplumber
import re
import json
import sys
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple

class PickListExtractorV2:
    """
    Advanced PDF extractor for Coca-Cola PickList documents
    Supports multi-page documents with accurate table parsing
    """
    
    def __init__(self, pdf_path: str):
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
            'expectedCollection': 0.0,
            'totalCollected': 0.0,
            'items': [],
            'totalItems': 0,
            'totalLoQty': 0.0,
            'totalSellQty': 0.0,
            'totalLoadInQty': 0.0,
            'totalMRP': 0.0,
            'pdfFileName': Path(pdf_path).name,
            'extractionMethod': 'table',
            'pageCount': 0,
            # RGB specific fields
            'rgbItems': [],
            'nonRgbItems': [],
            'totalRgbItems': 0,
            'totalNonRgbItems': 0
        }
        
        # RGB category identifiers (glass bottle products)
        self.rgb_categories = ['RGB', 'GLASS', 'RETURNABLE', 'GB', 'RB']
        self.rgb_keywords = ['RGB', 'GLASS', '200ML', '300ML', 'FANTA', 'SPRITE', 'COCA-COLA', 'THUMS UP', 'LIMCA', 'MAAZA']
    
    def parse_date(self, date_str: str) -> Optional[str]:
        """Parse date string in various formats"""
        if not date_str:
            return None
        
        formats = [
            '%d-%b-%Y',    # 22-Oct-2025
            '%d %b %Y',    # 22 Oct 2025
            '%d/%m/%Y',    # 22/10/2025
            '%Y-%m-%d',    # 2025-10-22
        ]
        
        date_str = date_str.strip().replace('  ', ' ')
        
        for fmt in formats:
            try:
                return datetime.strptime(date_str, fmt).isoformat()
            except ValueError:
                continue
        
        # Try regex extraction
        match = re.search(r'(\d{1,2})[-/\s](\w{3})[-/\s](\d{4})', date_str)
        if match:
            try:
                return datetime.strptime(f"{match.group(1)}-{match.group(2)}-{match.group(3)}", '%d-%b-%Y').isoformat()
            except ValueError:
                pass
        
        print(f"Warning: Could not parse date '{date_str}'", file=sys.stderr)
        return None
    
    def find_second_picklist_page(self, pdf) -> int:
        """Find the page index where 'Pick List' header appears for the 2nd time"""
        pick_list_count = 0
        
        for page_num, page in enumerate(pdf.pages):
            text = page.extract_text() or ""
            # Look for "Pick List" header at the start of the page (within first 500 chars)
            if re.search(r'Pick\s*List', text[:500], re.I):
                pick_list_count += 1
                if pick_list_count == 2:
                    print(f"✓ Found 2nd 'Pick List' header on page {page_num + 1}", file=sys.stderr)
                    return page_num
        
        # If 2nd occurrence not found, start from beginning
        print(f"Warning: Only found {pick_list_count} 'Pick List' header(s). Starting from page 1.", file=sys.stderr)
        return 0
    
    def extract_header_info(self, text: str) -> None:
        """Extract all header information from the page"""
        lines = text.split('\n')
        
        # Extract Pick List Number - Try multiple patterns
        # Pattern 1: 14-digit number at start of line
        for line in lines[:20]:  # Look in first 20 lines instead of 10
            match = re.match(r'^(\d{14})', line.strip())
            if match:
                self.data['pickListNumber'] = match.group(1)
                # Also check for dates in same line
                date_matches = re.findall(r'(\d{1,2}\s+\w{3}\s+\d{4})', line)
                if len(date_matches) >= 1:
                    self.data['createdDate'] = self.parse_date(date_matches[0])
                if len(date_matches) >= 2:
                    self.data['loadOutDate'] = self.parse_date(date_matches[1])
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
        
        # Loadout Number patterns
        patterns = {
            'loadoutNumber': [
                r'Loadout\s*No\s*:\s*([A-Z0-9-]+)',
                r'LoadOut\s*No\s*:\s*([A-Z0-9-]+)',
                r'Loadout\s*Number\s*:\s*([A-Z0-9-]+)'
            ],
            'createdDate': [
                r'Created\s*Date\s*:\s*(\d{1,2}-\w{3}-\d{4})',
                r'Created\s*:\s*(\d{1,2}-\w{3}-\d{4})'
            ],
            'loadOutDate': [
                r'Load\s*Out\s*Date\s*:\s*(\d{1,2}-\w{3}-\d{4})',
                r'LoadOut\s*Date\s*:\s*(\d{1,2}-\w{3}-\d{4})'
            ],
            'vehicleNumber': [
                r'Vehicle\s*No\s*:\s*([A-Z0-9]+)',
                r'Vehicle\s*:\s*([A-Z0-9]+)'
            ],
            'loadoutType': [
                r'Loadout\s*Type\s*:\s*([^\n]+?)(?:Route|$)',
                r'Type\s*:\s*([^\n]+?)(?:Route|$)'
            ],
            'route': [
                r'Route\s*:\s*([^\n]+?)(?:Sales\s*Man|$)',
                r'Route\s*Name\s*:\s*([^\n]+)'
            ],
            'salesMan': [
                r'Sales\s*Man\s*:\s*([^\n]+)',
                r'Salesman\s*:\s*([^\n]+)'
            ],
            'expectedCollection': [
                r'Expected\s*Collection\s*\(Rs\)\s*:?\s*[\s\S]*?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)',
                r'Expected\s*:\s*Rs?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)'
            ],
            'totalCollected': [
                r'Total\s*Collected\s*:?\s*₹?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)',
                r'Collected\s*:\s*₹?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)'
            ]
        }
        
        for field, field_patterns in patterns.items():
            for pattern in field_patterns:
                match = re.search(pattern, text, re.I)
                if match:
                    value = match.group(1).strip()
                    if field in ['expectedCollection', 'totalCollected']:
                        self.data[field] = float(value.replace(',', ''))
                    elif field in ['createdDate', 'loadOutDate']:
                        if not self.data.get(field):
                            self.data[field] = self.parse_date(value)
                    else:
                        self.data[field] = value
                    break
    
    def parse_item_code(self, item_str: str) -> Tuple[str, str]:
        """
        Parse item code from strings like '1.00.DKO300'
        Returns (clean_code, full_string)
        """
        if not item_str or item_str.lower() == 'total':
            return None, None
        
        item_str = str(item_str).strip()
        
        # Pattern: numeric prefix like "1.00." or "8.00."
        match = re.match(r'^(\d+\.\d+\.)?(.+)$', item_str)
        if match:
            prefix = match.group(1) or ''
            code = match.group(2).strip()
            return code, item_str
        
        return item_str, item_str
    
    def is_rgb_product(self, item: Dict) -> bool:
        """
        Determine if product is RGB (Returnable Glass Bottle)
        Based on category or product name/code patterns
        """
        # Check category1 and category2
        cat1 = str(item.get('category1', '')).upper()
        cat2 = str(item.get('category2', '')).upper()
        
        for rgb_cat in self.rgb_categories:
            if rgb_cat in cat1 or rgb_cat in cat2:
                return True
        
        # Check item code and name for RGB keywords
        item_code = str(item.get('itemCode', '')).upper()
        item_name = str(item.get('itemName', '')).upper()
        
        # Glass bottle products typically have specific codes
        # RGB codes often contain: RGB, 200, 300 (ml sizes for glass)
        rgb_code_patterns = [
            r'RGB',
            r'.*200$',  # Codes ending in 200 (200ml glass)
            r'.*300$',  # Codes ending in 300 (300ml glass)
            r'.*GB.*',  # Glass Bottle marker
        ]
        
        for pattern in rgb_code_patterns:
            if re.match(pattern, item_code):
                return True
        
        # Check item name for glass bottle indicators
        for keyword in self.rgb_keywords:
            if keyword in item_name and ('200' in item_name or '300' in item_name or 'RGB' in item_name):
                return True
        
        return False
    
    def extract_items_from_tables_from_page(self, pdf, start_page: int = 0) -> List[Dict]:
        """Extract items from PDF tables starting from specified page"""
        all_items = []
        current_category1 = ''
        current_category2 = ''
        
        for page_num, page in enumerate(pdf.pages):
            # Skip pages before start_page
            if page_num < start_page:
                continue
            # Try table extraction first
            tables = page.extract_tables()
            
            if not tables:
                continue
            
            for table in tables:
                if not table or len(table) < 2:
                    continue
                
                # Process each row
                for row_idx, row in enumerate(table):
                    if not row or len(row) < 6:
                        continue
                    
                    # Skip header rows
                    if row_idx == 0:
                        header_text = ' '.join(str(cell or '') for cell in row).lower()
                        if 'category' in header_text or 'item' in header_text or 'mrp' in header_text:
                            continue
                    
                    # Extract cell values (handling different column layouts)
                    # Standard layout: Category1 | Category2 | Item Names | MRP | LO Qty | Sell Qty | Tot Load In Qty
                    try:
                        if len(row) >= 7:
                            cat1 = str(row[0] or '').strip()
                            cat2 = str(row[1] or '').strip()
                            item_names = str(row[2] or '').strip()
                            mrp_vals = str(row[3] or '').strip()
                            lo_qty_vals = str(row[4] or '').strip()
                            sell_qty_vals = str(row[5] or '').strip()
                            load_in_vals = str(row[6] or '').strip()
                        elif len(row) >= 6:
                            cat1 = str(row[0] or '').strip()
                            cat2 = ''
                            item_names = str(row[1] or '').strip()
                            mrp_vals = str(row[2] or '').strip()
                            lo_qty_vals = str(row[3] or '').strip()
                            sell_qty_vals = str(row[4] or '').strip()
                            load_in_vals = str(row[5] or '').strip()
                        else:
                            continue
                        
                        # Update categories
                        if cat1 and cat1.lower() != 'total':
                            current_category1 = cat1
                        if cat2 and cat2.lower() != 'total':
                            current_category2 = cat2
                        
                        # Skip total rows and empty rows
                        if not item_names or 'total' in item_names.lower():
                            continue
                        
                        # Split multi-line values
                        items = [x.strip() for x in item_names.split('\n') if x.strip()]
                        mrps = [x.strip() for x in mrp_vals.split('\n') if x.strip()]
                        lo_qtys = [x.strip() for x in lo_qty_vals.split('\n') if x.strip()]
                        sell_qtys = [x.strip() for x in sell_qty_vals.split('\n') if x.strip()]
                        load_ins = [x.strip() for x in load_in_vals.split('\n') if x.strip()]
                        
                        # Process each item in the cell
                        for i, item_str in enumerate(items):
                            code, full_code = self.parse_item_code(item_str)
                            if not code:
                                continue
                            
                            # Parse numeric values safely
                            def safe_float(val_list, idx):
                                try:
                                    if idx < len(val_list):
                                        return float(val_list[idx].replace(',', ''))
                                    return 0.0
                                except (ValueError, AttributeError):
                                    return 0.0
                            
                            item = {
                                'itemCode': code,
                                'itemName': code,  # Use code as name (can be enriched later)
                                'fullItemCode': full_code,
                                'category1': current_category1,
                                'category2': current_category2,
                                'mrp': safe_float(mrps, i),
                                'loQty': safe_float(lo_qtys, i),
                                'sellQty': safe_float(sell_qtys, i),
                                'totalLoadInQty': safe_float(load_ins, i),
                            }
                            
                            # Determine if RGB
                            item['isRgb'] = self.is_rgb_product(item)
                            
                            all_items.append(item)
                            
                    except Exception as e:
                        print(f"Warning: Error parsing row {row_idx}: {e}", file=sys.stderr)
                        continue
        
        return all_items
    
    def calculate_totals(self) -> None:
        """Calculate summary totals"""
        self.data['totalItems'] = len(self.data['items'])
        self.data['totalLoQty'] = round(sum(item['loQty'] for item in self.data['items']), 2)
        self.data['totalSellQty'] = round(sum(item['sellQty'] for item in self.data['items']), 2)
        self.data['totalLoadInQty'] = round(sum(item['totalLoadInQty'] for item in self.data['items']), 2)
        self.data['totalMRP'] = round(sum(item['mrp'] * item['sellQty'] for item in self.data['items']), 2)
        
        # Separate RGB and non-RGB items
        self.data['rgbItems'] = [item for item in self.data['items'] if item.get('isRgb')]
        self.data['nonRgbItems'] = [item for item in self.data['items'] if not item.get('isRgb')]
        self.data['totalRgbItems'] = len(self.data['rgbItems'])
        self.data['totalNonRgbItems'] = len(self.data['nonRgbItems'])
    
    def extract_summary_fields(self, pdf, start_page: int = 0) -> None:
        """
        Extract summary fields from all pages starting from start_page
        Fields: expectedCollection, totalCollected, totalItems (from PDF)
        These are usually at the bottom of the last page
        """
        # Collect text from pages starting from start_page
        all_page_texts = []
        for page_num, page in enumerate(pdf.pages):
            if page_num >= start_page:
                page_text = page.extract_text() or ''
                all_page_texts.append(page_text)
        
        # Build search order: last page first (summary usually at end), then all text
        search_texts = []
        if all_page_texts:
            search_texts.append(all_page_texts[-1])  # Last page (most likely)
            if len(all_page_texts) > 1:
                search_texts.append(all_page_texts[0])  # First page
            search_texts.append('\n'.join(all_page_texts))  # All pages combined
        
        # Expected Collection - search all pages
        for search_text in search_texts:
            if self.data['expectedCollection'] == 0:
                # Pattern 1: "Expected Collection (Rs) : 130,964.01"
                match = re.search(r'Expected\s*Collection\s*\(?Rs\.?\)?\s*:?\s*[\s]*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)', search_text, re.I)
                if match:
                    self.data['expectedCollection'] = float(match.group(1).replace(',', ''))
                    print(f"✓ Found expectedCollection: {self.data['expectedCollection']}", file=sys.stderr)
                    break
                # Pattern 2: "Expected Collection : Rs. 130,964.01"
                match = re.search(r'Expected\s*Collection\s*:?\s*(?:Rs\.?\s*)?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)', search_text, re.I)
                if match:
                    self.data['expectedCollection'] = float(match.group(1).replace(',', ''))
                    print(f"✓ Found expectedCollection: {self.data['expectedCollection']}", file=sys.stderr)
                    break
        
        # Total Collected - search all pages  
        for search_text in search_texts:
            if self.data['totalCollected'] == 0:
                # Pattern: "Total Collected : 102,285.67" or with ₹/Rs
                match = re.search(r'Total\s*Collected\s*:?\s*[₹]?\s*(?:Rs\.?\s*)?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)', search_text, re.I)
                if match:
                    self.data['totalCollected'] = float(match.group(1).replace(',', ''))
                    print(f"✓ Found totalCollected: {self.data['totalCollected']}", file=sys.stderr)
                    break
        
        # Total Item (from PDF summary, not calculated) - search all pages
        pdf_total_items = 0
        for search_text in search_texts:
            if pdf_total_items == 0:
                # Pattern: "Total Item : 32.00" or "Total Item: 32"
                match = re.search(r'Total\s*Item\s*:?\s*(\d+(?:\.\d{1,2})?)', search_text, re.I)
                if match:
                    pdf_total_items = float(match.group(1))
                    print(f"✓ Found totalItems from PDF: {pdf_total_items}", file=sys.stderr)
                    break
        
        # Store PDF-extracted totalItems if found, otherwise keep calculated value
        if pdf_total_items > 0:
            self.data['pdfTotalItems'] = int(pdf_total_items)  # Store original PDF value
    
    def extract(self) -> Dict:
        """Main extraction method"""
        try:
            with pdfplumber.open(self.pdf_path) as pdf:
                self.data['pageCount'] = len(pdf.pages)
                
                # Find the page with 2nd "Pick List" header occurrence
                start_page = self.find_second_picklist_page(pdf)
                
                # Extract header from the start page (2nd Pick List page)
                page_text = pdf.pages[start_page].extract_text() or ''
                self.extract_header_info(page_text)
                
                # Extract items from all pages starting from start_page
                self.data['items'] = self.extract_items_from_tables_from_page(pdf, start_page)
                
                # Extract summary fields from all pages starting from start_page
                self.extract_summary_fields(pdf, start_page)
                
                # Calculate totals
                self.calculate_totals()
                
                # Validate extraction
                if not self.data['items']:
                    self.data['extractionMethod'] = 'failed'
                    print("Warning: No items extracted from PDF", file=sys.stderr)
                
                return self.data
                
        except Exception as e:
            print(f"Error extracting PDF: {e}", file=sys.stderr)
            raise


def main():
    if len(sys.argv) < 2:
        print("Usage: python extract_picklist_v2.py <pdf_path>", file=sys.stderr)
        sys.exit(1)
    
    pdf_path = sys.argv[1]
    
    if not Path(pdf_path).exists():
        print(f"Error: PDF file not found: {pdf_path}", file=sys.stderr)
        sys.exit(1)
    
    try:
        extractor = PickListExtractorV2(pdf_path)
        data = extractor.extract()
        
        # Output as JSON (human-readable for debugging)
        print(json.dumps(data, indent=2, ensure_ascii=False, default=str))
        
    except Exception as e:
        error_response = {
            'error': str(e),
            'success': False
        }
        print(json.dumps(error_response), file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()

import { extractPickListFromPDF } from './src/services/pickListService.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const pdfPath = path.join(__dirname, '..', 'pdf', 'PickList_PKL6_20251024225716978.pdf');

console.log('🧪 Testing PDF Extraction...\n');
console.log('📄 PDF Path:', pdfPath);
console.log('='.repeat(80));

try {
  const result = await extractPickListFromPDF(pdfPath, 'PickList_PKL6_20251024225716978.pdf');
  
  console.log('\n📊 EXTRACTION RESULTS:');
  console.log('='.repeat(80));
  console.log('Loadout No:', result.loadoutNo);
  console.log('Loadout Type:', result.loadoutType);
  console.log('Load Out Date:', result.loadOutDate);
  console.log('Vehicle No:', result.vehicleNo);
  console.log('Created Date:', result.createdDate);
  console.log('Sales Man:', result.salesMan);
  console.log('Route:', result.route);
  console.log('Expected Collection:', result.expectedCollection);
  console.log('Total Collected:', result.totalCollected);
  
  console.log('\n📦 ITEMS (' + result.items.length + ' total):');
  console.log('='.repeat(80));
  
  if (result.items.length === 0) {
    console.log('❌ NO ITEMS EXTRACTED! Check the parsing logic.');
  } else {
    console.log('✅ Items extracted successfully!');
    console.log('\nFirst 5 items:');
    result.items.slice(0, 5).forEach((item, index) => {
      console.log(`\n${index + 1}. ${item.itemCode}`);
      console.log(`   Name: ${item.itemName}`);
      console.log(`   MRP: ₹${item.mrp}`);
      console.log(`   LO Qty: ${item.loQty}`);
      console.log(`   Category1: ${item.category1}`);
      console.log(`   Sell Qty: ${item.sellQty}`);
      console.log(`   Tot Load In Qty: ${item.totLoadInQty}`);
    });
    
    // Calculate totals
    const totalLO = result.items.reduce((sum, item) => sum + item.loQty, 0);
    const totalSell = result.items.reduce((sum, item) => sum + item.sellQty, 0);
    const totalLoadIn = result.items.reduce((sum, item) => sum + item.totLoadInQty, 0);
    
    console.log('\n📈 CALCULATED TOTALS:');
    console.log('='.repeat(80));
    console.log('Total Items:', result.items.length);
    console.log('Total LO Qty:', totalLO.toFixed(2));
    console.log('Total Sell Qty:', totalSell.toFixed(2));
    console.log('Total Load In Qty:', totalLoadIn.toFixed(2));
    
    console.log('\n✅ EXPECTED FROM PDF:');
    console.log('='.repeat(80));
    console.log('Total Items: 32');
    console.log('Total LO Qty: 304.00');
    console.log('Total Sales Qty: 276.39');
    console.log('Total LI Qty: 25.28');
    
    console.log('\n🎯 ACCURACY CHECK:');
    console.log('='.repeat(80));
    const itemsMatch = result.items.length === 32;
    const loQtyMatch = Math.abs(totalLO - 304.00) < 0.1;
    const sellQtyMatch = Math.abs(totalSell - 276.39) < 0.1;
    const loadInMatch = Math.abs(totalLoadIn - 25.28) < 0.1;
    
    console.log('Items Count Match:', itemsMatch ? '✅' : '❌', `(${result.items.length}/32)`);
    console.log('LO Qty Match:', loQtyMatch ? '✅' : '❌', `(${totalLO.toFixed(2)}/304.00)`);
    console.log('Sell Qty Match:', sellQtyMatch ? '✅' : '❌', `(${totalSell.toFixed(2)}/276.39)`);
    console.log('Load In Qty Match:', loadInMatch ? '✅' : '❌', `(${totalLoadIn.toFixed(2)}/25.28)`);
    
    const allMatch = itemsMatch && loQtyMatch && sellQtyMatch && loadInMatch;
    console.log('\n' + '='.repeat(80));
    if (allMatch) {
      console.log('🎉 100% ACCURACY ACHIEVED! All data matches PDF perfectly!');
    } else {
      console.log('⚠️  Some data doesn\'t match. Review the extraction logic.');
    }
  }
  
  process.exit(0);
} catch (error) {
  console.error('❌ Error:', error.message);
  console.error(error.stack);
  process.exit(1);
}

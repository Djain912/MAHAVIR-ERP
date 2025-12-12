import XLSX from 'xlsx';
import fs from 'fs';

const analyzeExcel = () => {
  console.log('📊 ANALYZING D.M SETTLEMENT AUGUST 2025.xlsx\n');
  console.log('='.repeat(80));
  
  const wb = XLSX.readFile('../pdf/D.M Settlement AUGUST 2025.xlsx');
  
  console.log('\n📋 Sheet Names:', wb.SheetNames);
  
  const ws = wb.Sheets[wb.SheetNames[0]];
  const range = XLSX.utils.decode_range(ws['!ref']);
  
  console.log(`\n📄 Main Sheet: ${wb.SheetNames[0]}`);
  console.log(`   Range: ${ws['!ref']} (${range.e.r + 1} rows, ${range.e.c + 1} columns)`);
  
  // Get data with formulas
  const data = XLSX.utils.sheet_to_json(ws, {header: 1, defval: '', raw: false});
  
  console.log('\n📐 STRUCTURE ANALYSIS:');
  console.log('─'.repeat(80));
  
  // Analyze first 30 rows to understand structure
  console.log('\n🔍 First 30 rows (showing first 20 columns):');
  data.slice(0, 30).forEach((row, i) => {
    if (row.some(cell => cell !== '')) {
      const displayRow = row.slice(0, 20).map(cell => {
        if (cell === '') return '∅';
        if (typeof cell === 'number') return cell;
        return String(cell).substring(0, 15);
      });
      console.log(`Row ${String(i).padStart(2, '0')}:`, displayRow);
    }
  });
  
  // Check for formulas
  console.log('\n📊 FORMULA ANALYSIS:');
  console.log('─'.repeat(80));
  
  let formulaCount = 0;
  const formulas = [];
  
  for (let R = range.s.r; R <= Math.min(range.e.r, 50); ++R) {
    for (let C = range.s.c; C <= Math.min(range.e.c, 30); ++C) {
      const cellRef = XLSX.utils.encode_cell({r: R, c: C});
      const cell = ws[cellRef];
      
      if (cell && cell.f) {
        formulaCount++;
        formulas.push({
          cell: cellRef,
          formula: cell.f,
          value: cell.v,
          row: R,
          col: C
        });
      }
    }
  }
  
  console.log(`\n✅ Found ${formulaCount} formulas in first 50 rows`);
  
  if (formulas.length > 0) {
    console.log('\n📝 Sample Formulas:');
    formulas.slice(0, 20).forEach(f => {
      console.log(`   ${f.cell}: ${f.formula} = ${f.value}`);
    });
  }
  
  // Analyze column headers
  console.log('\n📊 COLUMN HEADERS (Row 0-5):');
  console.log('─'.repeat(80));
  for (let i = 0; i < Math.min(5, data.length); i++) {
    console.log(`Row ${i}:`, data[i].filter(c => c !== '').slice(0, 15));
  }
  
  console.log('\n\n📊 ANALYZING CHEQUE CREDIT PARTY DETAILS.xlsx\n');
  console.log('='.repeat(80));
  
  const wb2 = XLSX.readFile('../pdf/Mahavir Enterprise Cheque Credit Party details-1st April 2025-26 T.xlsx');
  
  console.log('\n📋 All Sheet Names:');
  wb2.SheetNames.forEach((name, i) => {
    console.log(`   ${i + 1}. ${name}`);
  });
  
  // Analyze first sheet
  const ws2 = wb2.Sheets[wb2.SheetNames[0]];
  const range2 = XLSX.utils.decode_range(ws2['!ref']);
  const data2 = XLSX.utils.sheet_to_json(ws2, {header: 1, defval: '', raw: false});
  
  console.log(`\n📄 First Sheet: "${wb2.SheetNames[0]}"`);
  console.log(`   Range: ${ws2['!ref']} (${range2.e.r + 1} rows, ${range2.e.c + 1} columns)`);
  
  console.log('\n🔍 First 20 rows:');
  data2.slice(0, 20).forEach((row, i) => {
    if (row.some(cell => cell !== '')) {
      const displayRow = row.slice(0, 15).map(cell => {
        if (cell === '') return '∅';
        if (typeof cell === 'number') return cell;
        return String(cell).substring(0, 20);
      });
      console.log(`Row ${String(i).padStart(2, '0')}:`, displayRow);
    }
  });
};

analyzeExcel();

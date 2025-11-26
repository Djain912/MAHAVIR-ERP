import PDFParser from 'pdf2json';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const pdfPath = path.join(__dirname, '..', 'pdf', 'PickList_PKL6_20251024225716978.pdf');
console.log('📄 Testing PDF:', pdfPath);

const pdfParser = new PDFParser();

pdfParser.on('pdfParser_dataError', errData => {
  console.error('❌ PDF parsing error:', errData.parserError);
  process.exit(1);
});

pdfParser.on('pdfParser_dataReady', pdfData => {
  try {
    console.log('✅ PDF parsed successfully!');
    console.log('📊 Pages:', pdfData.Pages.length);
    
    // Extract text from all pages
    let text = '';
    pdfData.Pages.forEach((page, pageNum) => {
      console.log(`\n📄 Page ${pageNum + 1}:`);
      page.Texts.forEach(textItem => {
        textItem.R.forEach(r => {
          text += decodeURIComponent(r.T) + ' ';
        });
      });
      text += '\n';
    });

    console.log('\n📝 Full Extracted Text:');
    console.log('='.repeat(80));
    console.log(text);
    console.log('='.repeat(80));
    
    console.log('\n🔍 Looking for patterns:');
    
    // Test PL Number extraction (updated pattern)
    const plMatch = text.match(/PL[\s-]*(\d+)/i);
    const plNumber = plMatch ? `PKL${plMatch[1]}` : 'Not found';
    console.log('PL Number:', plNumber);
    
    // Test Vehicle Number extraction
    const vehicleMatch = text.match(/Vehicle\s*No\s*:\s*([A-Z]{2}\d{2}[A-Z]{2}\d{4})/i) ||
                        text.match(/([A-Z]{2}\d{2}[A-Z]{2}\d{4})/i);
    console.log('Vehicle Number:', vehicleMatch ? vehicleMatch[1] : 'Not found');
    
    // Test Date extraction
    const dateMatch = text.match(/(\d{1,2}-[A-Za-z]{3}-\d{4})/i);
    console.log('Date:', dateMatch ? dateMatch[1] : 'Not found');
    
    // Count potential items
    const itemPattern = /\d+\.\d+\.[A-Z0-9]+\s+\d+\.\d+\s+\d+\.\d+/gi;
    const items = text.match(itemPattern);
    console.log('Potential Items Found:', items ? items.length : 0);
    if (items) {
      console.log('\n📦 Sample Items:');
      items.slice(0, 5).forEach(item => console.log('  -', item));
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error processing PDF data:', error);
    process.exit(1);
  }
});

pdfParser.loadPDF(pdfPath);

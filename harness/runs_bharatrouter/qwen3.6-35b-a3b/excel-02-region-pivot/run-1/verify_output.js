import fs from 'fs';
import ExcelJS from 'exceljs';

const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile('region_summary.xlsx');

console.log('=== Workbook Sheets ===');
workbook.eachSheet((sheet, sheetId) => {
  console.log(`\n--- Sheet: ${sheet.name} ---`);
  
  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cells = [];
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cells.push({
        col: colNumber,
        value: cell.value,
        formula: cell.value?.formula || null,
        number: cell.value?.number ?? null
      });
    });
    rows.push(cells);
  });
  
  console.log(`Rows: ${rows.length}`);
  
  if (sheet.name === 'Data') {
    console.log('First 3 data rows (invoice_id, region, amount):');
    for (let i = 1; i <= Math.min(3, rows.length); i++) {
      const inv = rows[i][0]?.value || null;
      const reg = rows[i][2]?.value || null;
      const amt = rows[i][4]?.value || null;
      console.log(`  Row ${i}: invoice=${inv}, region="${reg}", amount=${amt}`);
    }
    console.log(`  ... Total ${rows.length - 1} data rows`);
    
    // Check that "Unknown" exists
    const hasUnknown = rows.some(r => r[2]?.value === 'Unknown');
    console.log(`  Contains "Unknown" region: ${hasUnknown}`);
    
    // Check all regions
    const allRegions = [...new Set(rows.slice(1).map(r => r[2]?.value || ''))];
    console.log(`  All regions: ${allRegions.join(', ')}`);
    
    // Check amount is numeric
    const firstAmt = rows[1][4]?.value || null;
    console.log(`  Amount type check: ${typeof firstAmt} (value: ${firstAmt})`);
  }
  
  if (sheet.name === 'Summary') {
    console.log('Summary rows:');
    for (let i = 1; i <= rows.length; i++) {
      const region = rows[i]?.[0]?.value || null;
      const rev = rows[i]?.[1];
      const cnt = rows[i]?.[2];
      
      let revStr = '';
      let cntStr = '';
      
      if (rev?.formula) {
        revStr = rev.formula;
      } else if (rev?.result) {
        revStr = `$${rev.result.toFixed(2)}`;
      }
      
      if (cnt?.formula) {
        cntStr = cnt.formula;
      } else if (cnt?.result) {
        cntStr = cnt.result;
      }
      
      console.log(`  ${region}: Revenue=${revStr}, Count=${cntStr}`);
    }
  }
});

console.log('\n=== Verification Complete ===');

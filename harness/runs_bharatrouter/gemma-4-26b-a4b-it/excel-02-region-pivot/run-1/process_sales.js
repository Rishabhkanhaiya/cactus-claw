import fs from 'fs';
import ExcelJS from 'exceljs';

async function processSales() {
    const input = fs.readFileSync('messy_sales.csv', 'utf-8');
    const lines = input.split(/\r?\n/);
    const headers = lines[0].split(',').map(h => h.trim());
    
    const cleanedData = [];

    for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;

        // Very basic CSV parser to avoid dependency issues
        // Handles quoted values with commas (like "$1,064.50")
        const row = [];
        let current = '';
        let inQuotes = false;
        for (let char of lines[i]) {
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                row.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }
        row.push(current.trim());

        // Since the CSV might have different structures or trailing commas, 
        // we map based on the header indices.
        // Expected headers: invoice_id,order_date,region,rep,amount
        const getVal = (name) => {
            const idx = headers.indexOf(name);
            return idx !== -1 ? row[idx] : '';
        };

        let region = (getVal('region') || '').trim();
        if (!region) region = 'Unknown';

        let amountStr = (getVal('amount') || '0').replace(/[$,]/g, '');
        let amount = parseFloat(amountStr);
        if (isNaN(amount)) amount = 0;

        cleanedData.push({
            invoice_id: getVal('invoice_id'),
            order_date: getVal('order_date'),
            region: region,
            rep: getVal('rep'),
            amount: amount
        });
    }

    const workbook = new ExcelJS.Workbook();
    const dataSheet = workbook.addWorksheet('Data');
    
    dataSheet.columns = [
        { header: 'invoice_id', key: 'invoice_id', width: 15 },
        { header: 'order_date', key: 'order_date', width: 15 },
        { header: 'region', key: 'region', width: 15 },
        { header: 'rep', key: 'rep', width: 15 },
        { header: 'amount', key: 'amount', width: 15 }
    ];

    cleanedData.forEach(item => dataSheet.addRow(item));
    dataSheet.getColumn('amount').numFmt = '#,##0.00';

    const summarySheet = workbook.addWorksheet('Summary');
    summarySheet.columns = [
        { header: 'Region', key: 'region', width: 15 },
        { header: 'Total Revenue', key: 'total_revenue', width: 20 },
        { header: 'Order Count', key: 'order_count', width: 15 }
    ];

    const regions = [...new Set(cleanedData.map(d => d.region))];

    regions.forEach((region, index) => {
        const rowIndex = index + 2;
        summarySheet.getCell(`A${rowIndex}`).value = region;
        summarySheet.getCell(`B${rowIndex}`).value = {
            formula: `SUMIF(Data!C:C, "${region}", Data!E:E)`
        };
        summarySheet.getCell(`B${rowIndex}`).numFmt = '#,##0.00';
        summarySheet.getCell(`C${rowIndex}`).value = {
            formula: `COUNTIF(Data!C:C, "${region}")`
        };
    });

    await workbook.xlsx.writeFile('region_summary.xlsx');
    console.log('Successfully created region_summary.xlsx');
}

processSales().catch(err => {
    console.error(err);
    process.exit(1);
});

import fs from 'fs';
import ExcelJS from 'exceljs';

const content = fs.readFileSync('messy_sales.csv', 'utf-8');
const lines = content.split(/\r?\n/);
const headers = lines[0].split(',');

const data = [];
for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    
    // Simple CSV parsing logic to handle quoted fields like "$1,234.50"
    const row = [];
    let currentVal = '';
    let inQuotes = false;
    for (let j = 0; j < lines[i].length; j++) {
        const char = lines[i][j];
        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            row.push(currentVal.trim());
            currentVal = '';
        } else {
            currentVal += char;
        }
    }
    row.push(currentVal.trim());
    
    if (row.length === headers.length) {
        const entry = {};
        headers.forEach((header, index) => {
            entry[header.trim()] = row[index];
        });
        data.push(entry);
    }
}

const cleanedData = [];
const seenInvoiceIds = new Set();

for (const row of data) {
    const invoiceId = row.invoice_id;

    // Deduplicate by invoice_id keeping the first occurrence
    if (seenInvoiceIds.has(invoiceId)) {
        continue;
    }
    seenInvoiceIds.add(invoiceId);

    // Normalize order_date to YYYY-MM-DD
    let orderDate = row.order_date;
    if (orderDate) {
        // Handle YYYY.MM.DD
        orderDate = orderDate.replace(/\./g, '-');
        
        // Handle MM/DD/YYYY
        if (orderDate.includes('/')) {
            const parts = orderDate.split('/');
            if (parts.length === 3) {
                const m = parts[0].padStart(2, '0');
                const d = parts[1].padStart(2, '0');
                const y = parts[2];
                orderDate = `${y}-${m}-${d}`;
            }
        }
    }

    // Strip $ and commas from amount into numeric values
    let amountStr = row.amount || '0';
    const amount = parseFloat(amountStr.replace(/[$,]/g, ''));

    // Trim whitespace on region (fill blank regions with "Unknown")
    let region = (row.region || '').trim();
    if (region === '') {
        region = 'Unknown';
    }

    cleanedData.push({
        invoice_id: invoiceId,
        order_date: orderDate,
        region: region,
        rep: row.rep,
        amount: amount
    });
}

// Create Excel file
const workbook = new ExcelJS.Workbook();
const worksheet = workbook.addWorksheet('Sales');

worksheet.columns = [
    { header: 'invoice_id', key: 'invoice_id', width: 15 },
    { header: 'order_date', key: 'order_date', width: 15 },
    { header: 'region', key: 'region', width: 15 },
    { header: 'rep', key: 'rep', width: 15 },
    { header: 'amount', key: 'amount', width: 15 },
];

cleanedData.forEach(item => {
    worksheet.addRow(item);
});

await workbook.xlsx.writeFile('cleaned_sales.xlsx');
console.log('Successfully created cleaned_sales.xlsx');

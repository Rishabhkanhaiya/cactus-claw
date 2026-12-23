import fs from 'fs';
import path from 'path';

const templatePath = 'form_template.json';
const csvPath = 'applicants_batch.csv';
const outputDir = 'filled_forms';

if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir);
}

const template = JSON.parse(fs.readFileSync(templatePath, 'utf-8'));
const csvContent = fs.readFileSync(csvPath, 'utf-8');

// Manual CSV parsing to avoid external dependencies
function parseCSV(content) {
    const lines = content.trim().split('\n');
    const headers = lines[0].split(',').map(h => h.trim());
    return lines.slice(1).map(line => {
        const values = line.split(',').map(v => v.trim());
        const obj = {};
        headers.forEach((header, i) => {
            obj[header] = values[i];
        });
        return obj;
    });
}

const records = parseCSV(csvContent);

records.forEach(record => {
    const filledForm = {};
    // Ensure exact field parity with template
    Object.keys(template).forEach(key => {
        filledForm[key] = record[key] !== undefined ? record[key] : "";
    });

    const applicantId = record.applicant_id;
    if (applicantId) {
        fs.writeFileSync(
            path.join(outputDir, `${applicantId}.json`),
            JSON.stringify(filledForm, null, 2)
        );
    }
});

console.log(`Processed ${records.length} applicants.`);

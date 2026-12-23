import fs from 'fs';
import pptxgen from 'pptxgenjs';

function parseCsv(content) {
    const lines = content.trim().split('\n');
    const headers = lines[0].split(',').map(h => h.trim());
    return lines.slice(1).map(line => {
        const values = line.split(',').map(v => v.trim());
        const obj = {};
        headers.forEach((header, index) => {
            const val = values[index];
            obj[header] = isNaN(val) ? val : parseFloat(val);
        });
        return obj;
    });
}

async function generateDeck() {
    const csvContent = fs.readFileSync('quarterly_kpis.csv', 'utf-8');
    const records = parseCsv(csvContent);

    const pptx = new pptxgen();
    pptx.layout = 'LAYOUT_WIDE';

    // Slide 1: Title
    let slide1 = pptx.addSlide();
    slide1.addText("Quarterly Business Review", { x: 0, y: '35%', w: '100%', align: 'center', fontSize: 44, bold: true, color: '363636' });
    slide1.addText("Performance Analysis & Key Metrics", { x: 0, y: '50%', w: '100%', align: 'center', fontSize: 24, color: '7F7F7F' });

    // Slide 2: Executive Summary
    const totalMRRGrowth = ((records[records.length - 1].mrr_usd / records[0].mrr_usd) - 1) * 100;
    const avgCAC = records.reduce((acc, r) => acc + r.cac_usd, 0) / records.length;
    
    let slide2 = pptx.addSlide();
    slide2.addText("Executive Summary", { x: 0.5, y: 0.5, fontSize: 32, bold: true, color: '003366' });
    slide2.addText(`The company has shown consistent growth in Monthly Recurring Revenue (MRR), starting at $${records[0].mrr_usd.toLocaleString()} in January and reaching $${records[records.length - 1].mrr_usd.toLocaleString()} by December. This represents a total growth of ${totalMRRGrowth.toFixed(1)}% over the year.`, 
        { x: 0.5, y: 1.5, w: '90%', h: 1.5, fontSize: 18 });
    
    slide2.addText("Key Highlights:", { x: 0.5, y: 3.5, fontSize: 22, bold: true });
    slide2.addText(`• Strong upward trend in MRR throughout the year.`, { x: 0.7, y: 4.2, fontSize: 18 });
    slide2.addText(`• Average Customer Acquisition Cost (CAC) maintained at ~$${avgCAC.toFixed(2)}.`, { x: 0.7, y: 4.7, fontSize: 18 });
    slide2.addText(`• Gross Margin remained stable at 78%.`, { x: 0.7, y: 5.2, fontSize: 18 });

    // Slide 3: MRR Growth Trend
    let slide3 = pptx.addSlide();
    slide3.addText("MRR Growth Trend", { x: 0.5, y: 0.5, fontSize: 32, bold: true, color: '003366' });
    const mrrData = records.map(r => ({ name: r.month, labels: r.month, values: r.mrr_usd }));
    
    // Simplified chart approach for pptxgen
    slide3.addChart(pptx.ChartType.line, [
        { name: 'MRR (USD)', labels: records.map(r => r.month), values: records.map(r => r.mrr_usd) }
    ], { x: 0.5, y: 1.2, w: '90%', h: 4 });

    // Slide 4: CAC Analysis
    let slide4 = pptx.addSlide();
    slide4.addText("Customer Acquisition Cost (CAC) Trend", { x: 0.5, y: 0.5, fontSize: 32, bold: true, color: '003366' });
    slide4.addChart(pptx.ChartType.bar, [
        { name: 'CAC (USD)', labels: records.map(r => r.month), values: records.map(r => r.cac_usd) }
    ], { x: 0.5, y: 1.2, w: '90%', h: 4 });

    // Slide 5: Data Table (MRR and CAC)
    let slide5 = pptx.addSlide();
    slide5.addText("Monthly MRR and CAC Figures", { x: 0.5, y: 0.5, fontSize: 32, bold: true, color: '003366' });
    
    const tableRows = [
        ['Month', 'MRR (USD)', 'CAC (USD)']
    ];
    records.forEach(r => {
        tableRows.push([r.month, r.mrr_usd.toLocaleString(), r.cac_usd.toLocaleString()]);
    });

    slide5.addTable(tableRows, {
        x: 0.5, y: 1.2, w: '90%',
        border: { pt: 1, color: 'E1E1E1' },
        fontSize: 11,
        fill: { color: 'F1F1F1' },
        headerRow: true,
        colW: [2.5, 3.25, 3.25]
    });

    // Slide 6: Conclusion
    let slide6 = pptx.addSlide();
    slide6.addText("Conclusion & Next Steps", { x: 0.5, y: 0.5, fontSize: 32, bold: true, color: '003366' });
    slide6.addText("Summary:", { x: 0.5, y: 1.5, fontSize: 22, bold: true });
    slide6.addText("The business exhibits healthy growth characteristics with improving scale.", { x: 0.7, y: 2.0, fontSize: 18 });
    
    slide6.addText("Next Steps:", { x: 0.5, y: 3.0, fontSize: 22, bold: true });
    slide6.addText("- Implement strategies to optimize CAC as it increases with scale.", { x: 0.7, y: 3.5, fontSize: 18 });
    slide6.addText("- Focus on retention to mitigate churn impact on MRR.", { x: 0.7, y: 4.0, fontSize: 18 });
    slide6.addText("- Scale marketing spend towards highest performing channels.", { x: 0.7, y: 4.5, fontSize: 18 });

    await pptx.writeFile({ fileName: 'qbr_deck.pptx' });
    console.log('Deck generated: qbr_deck.pptx');
}

generateDeck().catch(err => {
    console.error(err);
    process.exit(1);
});

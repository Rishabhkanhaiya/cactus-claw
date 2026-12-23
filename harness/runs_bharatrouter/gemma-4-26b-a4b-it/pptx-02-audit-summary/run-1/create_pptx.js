import pptxgen from 'pptxgenjs';

async function createSummaryPPTX(outputPath) {
    let pres = new pptxgen();

    // Slide 1: Title Slide
    let slide1 = pres.addSlide();
    slide1.addText("Northstar Hardware Co. Audit Summary", { x: 1, y: 2, w: '80%', h: 1, fontSize: 36, color: '363636', align: 'center' });
    slide1.addText("Executive Operational Review", { x: 1, y: 3.5, w: '80%', h: 1, fontSize: 20, color: '666666', align: 'center' });

    // Slide 2: Performance Overview
    let slide2 = pres.addSlide();
    slide2.addText("Volume & On-Time Performance Trends", { x: 0.5, y: 0.5, w: '90%', h: 0.75, fontSize: 28, color: '363636', bold: true });
    slide2.addText([
        { text: "Shipment volume trended up from 1200 to 2025.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "On-time rates fluctuated between 92.5% and 95.7%.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Steady increase in operational scale observed.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Peak shipments reached 2025 in final Q4.", options: { bullet: true, margin: [0, 0, 0, 20] } }
    ], { x: 0.5, y: 1.5, w: '90%', h: 3, fontSize: 18 });

    // Slide 3: Primary Operational Delays
    let slide3 = pres.addSlide();
    slide3.addText("Key Operational Challenges", { x: 0.5, y: 0.5, w: '90%', h: 0.75, fontSize: 28, color: '363636', bold: true });
    slide3.addText([
        { text: "Customs paperwork reconciliation delays.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Manual invoice matching issues identified.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Recurring friction in documentation workflows.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Processes impacting on-time delivery rates.", options: { bullet: true, margin: [0, 0, 0, 20] } }
    ], { x: 0.5, y: 1.5, w: '90%', h: 3, fontSize: 18 });

    // Slide 4: Recommended Remediation
    let slide4 = pres.addSlide();
    slide4.addText("Proposed Remediation Strategy", { x: 0.5, y: 0.5, w: '90%', h: 0.75, fontSize: 28, color: '363636', bold: true });
    slide4.addText([
        { text: "Implement automated schema validation.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Flag exceptions above $500 variance.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Introduce weekly regional scorecards.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Reduce manual intervention requirements.", options: { bullet: true, margin: [0, 0, 0, 20] } }
    ], { x: 0.5, y: 1.5, w: '90%', h: 3, fontSize: 18 });

    // Slide 5: Summary Conclusion
    let slide5 = pres.addSlide();
    slide5.addText("Executive Conclusion", { x: 0.5, y: 0.5, w: '90%', h: 0.75, fontSize: 28, color: '363636', bold: true });
    slide5.addText([
        { text: "Significant growth in order volume (1200 to 2025).", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Consistency in delay patterns across periods.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Automation is critical for scale management.", options: { bullet: true, margin: [0, 0, 0, 20] } },
        { text: "Targeted validation will mitigate variance risks.", options: { bullet: true, margin: [0, 0, 0, 20] } }
    ], { x: 0.5, y: 1.5, w: '90%', h: 3, fontSize: 18 });

    await pres.writeFile({ fileName: outputPath });
    console.log(`Successfully saved to ${outputPath}`);
}

createSummaryPPTX("exec_summary.pptx").catch(err => console.error(err));

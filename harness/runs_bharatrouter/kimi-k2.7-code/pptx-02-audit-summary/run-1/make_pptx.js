import PptxGenJS from 'pptxgenjs';

const pptx = new PptxGenJS();
pptx.title = 'Executive Summary';
pptx.subject = 'Northstar Hardware Co. Operational Audit';

// Slide 1: Title
let slide = pptx.addSlide();
slide.addText('Executive Summary: Northstar Hardware Co. Operational Audit', { x: 0.5, y: 1.5, w: 9, h: 1.5, fontSize: 28, bold: true, align: 'center' });
slide.addText('Twelve-Quarter Operational Review & Recommended Remediation', { x: 0.5, y: 3.0, w: 9, h: 0.5, fontSize: 16, align: 'center' });

// Slide 2: Volume Growth
slide = pptx.addSlide();
slide.addText('Shipment Volume Growth', { x: 0.5, y: 0.4, w: 9, h: 0.6, fontSize: 22, bold: true });
slide.addText([
  { text: 'Q1 baseline: 1,200 shipments' },
  { text: 'Q4 final period: 2,025 shipments' },
  { text: 'Total growth: +825 shipments (+68.75%)' },
  { text: 'Consistent quarterly increase of 75 shipments' }
], { x: 0.7, y: 1.3, w: 8.6, h: 3.5, fontSize: 18, bullet: true, lineSpacing: 32 });

// Slide 3: On-Time Performance
slide = pptx.addSlide();
slide.addText('On-Time Delivery Performance', { x: 0.5, y: 0.4, w: 9, h: 0.6, fontSize: 22, bold: true });
slide.addText([
  { text: 'Range: 92.5% to 95.7%' },
  { text: 'Best periods: Q1 Year 2 (95.7%) and Q2 Year 3 (95.7%)' },
  { text: 'Lowest periods: Q1, Q2 Year 1 and Q3 Year 3 (all 92.5%)' },
  { text: 'No sustained upward trend despite volume growth' }
], { x: 0.7, y: 1.3, w: 8.6, h: 3.5, fontSize: 18, bullet: true, lineSpacing: 32 });

// Slide 4: Root Causes
slide = pptx.addSlide();
slide.addText('Primary Delay Drivers', { x: 0.5, y: 0.4, w: 9, h: 0.6, fontSize: 22, bold: true });
slide.addText([
  { text: 'Customs paperwork reconciliation' },
  { text: 'Manual invoice matching' },
  { text: 'Both causes remained unchanged across all 12 quarters' },
  { text: 'Process gaps likely limiting further on-time gains' }
], { x: 0.7, y: 1.3, w: 8.6, h: 3.5, fontSize: 18, bullet: true, lineSpacing: 32 });

// Slide 5: Recommendations
slide = pptx.addSlide();
slide.addText('Recommended Remediation', { x: 0.5, y: 0.4, w: 9, h: 0.6, fontSize: 22, bold: true });
slide.addText([
  { text: 'Deploy automated schema validation' },
  { text: 'Flag invoice exceptions above $500 variance' },
  { text: 'Implement weekly regional scorecards' },
  { text: 'Target: reduce recurring customs and matching delays' }
], { x: 0.7, y: 1.3, w: 8.6, h: 3.5, fontSize: 18, bullet: true, lineSpacing: 32 });

pptx.writeFile({ fileName: 'exec_summary.pptx' })
  .then(() => console.log('Created exec_summary.pptx'))
  .catch(err => { console.error(err); process.exit(1); });

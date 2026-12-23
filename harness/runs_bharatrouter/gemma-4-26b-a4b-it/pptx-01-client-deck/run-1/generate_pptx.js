import pptxgen from 'pptxgenjs';

const notes = [
    { title: "Kestrel Logistics Automation Roadmap (Q4 2026)", body: "Strategic Fleet Automation Proposal\nPrepared for Kestrel Logistics" },
    { title: "Executive Summary", body: "Reduce manual dispatch reconciliation across 14 regional hubs." },
    { title: "Current Bottlenecks", body: "• CSV exports take 6 hours/week\n• 3.4% invoice mismatch rate" },
    { title: "Proposed Architecture", body: "• Desktop workspace agent\n• Central Postgres audit trail" },
    { title: "Security Model", body: "• Zero prompt storage\n• OS keychain tokens\n• Signed binaries" },
    { title: "Phase 1 Rollout (Weeks 1-4)", body: "Pilot with 12 dispatch coordinators." },
    { title: "Phase 2 Rollout (Weeks 5-8)", body: "Connect ERP CSV exports and automated anomaly flags." },
    { title: "Cost & ROI Assumptions", body: "• $49/seat/mo Team tier\n• Target 4 hours saved/coordinator/week" },
    { title: "Risks & Mitigations", body: "Legacy CSV format drift mitigated by schema validators." },
    { title: "Next Steps", body: "Sign pilot SOW and provision 12 Team seats." }
];

const pres = new pptxgen();

// Define styles
const titleStyle = { x: 0.5, y: 0.5, w: '90%', h: 1, fontSize: 32, color: '363636', bold: true, valign: 'middle' };
const bodyStyle = { x: 0.5, y: 1.6, w: '90%', h: 3.5, fontSize: 20, color: '666666', valign: 'top' };

notes.forEach(note => {
    const slide = pres.addSlide();
    slide.addText(note.title, titleStyle);
    slide.addText(note.body, bodyStyle);
});

await pres.writeFile({ fileName: 'client_proposal.pptx' });
console.log('Presentation generated successfully.');

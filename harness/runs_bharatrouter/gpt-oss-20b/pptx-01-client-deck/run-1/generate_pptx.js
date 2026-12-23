const PPTXGenJS = require("pptxgenjs");

// Helper to create a slide with title and body
function addSlide(pptx, title, body) {
  const slide = pptx.addSlide();
  slide.addText(title, {
    x: 0.5, y: 0.5,
    w: 9, h: 1,
    fontSize: 24,
    bold: true,
    align: "center",
    valign: "middle",
  });
  slide.addText(body, {
    x: 0.5, y: 1.5,
    w: 9, h: 5,
    fontSize: 16,
    color: "363636",
    align: "left",
    valign: "top",
  });
}

const pptx = new PPTXGenJS();

// Title slide
const titleSlide = pptx.addSlide();
const titleStyle = { x: 1.5, y: 2, w: 7, h: 1, fontSize: 32, bold: true, align: "center", valign: "middle" };
const subtitleStyle = { x: 1.5, y: 3.5, w: 7, h: 0.75, fontSize: 20, color: "666666", align: "center", valign: "middle" };

titleSlide.addText("Kestrel Logistics Automation Roadmap (Q4 2026)", titleStyle);
titleSlide.addText("Proposal", subtitleStyle);

// Slide 2: Executive Summary
addSlide(pptx, "Executive Summary", "Reduce manual dispatch reconciliation across 14 regional hubs.");

// Slide 3: Current Bottlenecks
addSlide(pptx, "Current Bottlenecks", "CSV exports take 6 hours/week; 3.4% invoice mismatch rate.");

// Slide 4: Proposed Architecture
addSlide(pptx, "Proposed Architecture", "Desktop workspace agent + central Postgres audit trail.");

// Slide 5: Security Model
addSlide(pptx, "Security Model", "Zero prompt storage, OS keychain tokens, signed binaries.");

// Slide 6: Phase 1 Rollout (Weeks 1-4)
addSlide(pptx, "Phase 1 Rollout (Weeks 1-4)", "Pilot with 12 dispatch coordinators.");

// Slide 7: Phase 2 Rollout (Weeks 5-8)
addSlide(pptx, "Phase 2 Rollout (Weeks 5-8)", "Connect ERP CSV exports and automated anomaly flags.");

// Slide 8: Cost & ROI Assumptions
addSlide(pptx, "Cost & ROI Assumptions", "$49/seat/mo Team tier; target 4 hours saved/coordinator/week.");

// Slide 9: Risks & Mitigations
addSlide(pptx, "Risks & Mitigations", "Legacy CSV format drift mitigated by schema validators.");

// Slide 10: Next Steps
addSlide(pptx, "Next Steps", "Sign pilot SOW and provision 12 Team seats.");

pptx.writeFile({ fileName: "client_proposal.pptx" });

console.log("Presentation generated: client_proposal.pptx");

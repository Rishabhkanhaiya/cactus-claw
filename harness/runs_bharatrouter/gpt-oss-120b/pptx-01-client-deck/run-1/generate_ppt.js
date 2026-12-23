// generate_ppt.js
// This script generates client_proposal.pptx based on client_deck_notes.md
// Uses pptxgenjs library which is available in the execution environment.

import PptxGenJS from "pptxgenjs";
import fs from "fs";

// Define slide data extracted from notes
const slides = [
  {
    title: "Kestrel Logistics Automation Roadmap (Q4 2026)",
    body: "",
  },
  {
    title: "Executive Summary",
    body: "Reduce manual dispatch reconciliation across 14 regional hubs.",
  },
  {
    title: "Current Bottlenecks",
    body: "• CSV exports take 6 hours/week\n• 3.4% invoice mismatch rate",
  },
  {
    title: "Proposed Architecture",
    body: "Desktop workspace agent + central Postgres audit trail.",
  },
  {
    title: "Security Model",
    body: "Zero prompt storage, OS keychain tokens, signed binaries.",
  },
  {
    title: "Phase 1 Rollout (Weeks 1-4)",
    body: "Pilot with 12 dispatch coordinators.",
  },
  {
    title: "Phase 2 Rollout (Weeks 5-8)",
    body: "Connect ERP CSV exports and automated anomaly flags.",
  },
  {
    title: "Cost & ROI Assumptions",
    body: "$49/seat/mo Team tier; target 4 hours saved/coordinator/week.",
  },
  {
    title: "Risks & Mitigations",
    body: "Legacy CSV format drift mitigated by schema validators.",
  },
  {
    title: "Next Steps",
    body: "Sign pilot SOW and provision 12 Team seats.",
  },
];

const pptx = new PptxGenJS();

// Define common style
const titleOpts = {
  x: 0.5,
  y: 0.5,
  w: "9in",
  fontSize: 32,
  bold: true,
  color: "003366",
  align: "center",
};
const bodyOpts = {
  x: 0.75,
  y: 1.5,
  w: "8.5in",
  fontSize: 24,
  color: "000000",
  lineSpacing: 120,
  bullet: true,
  margin: 0.1,
};

slides.forEach((s, idx) => {
  const slide = pptx.addSlide();
  // Title
  slide.addText(s.title, { ...titleOpts, align: "center" });
  // Body if exists
  if (s.body && s.body.trim().length > 0) {
    slide.addText(s.body, { ...bodyOpts, align: "left" });
  }
});

// Save file
const outputPath = "client_proposal.pptx";
pptx.writeFile({ fileName: outputPath }).then(() => {
  console.log(`Presentation saved to ${outputPath}`);
});

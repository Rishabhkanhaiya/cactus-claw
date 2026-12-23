const pptxgen = require("pptxgenjs");

const doc = new pptxgen();
doc.layout = "LAYOUT_16x9";
doc.author = "CactusClaw";
doc.title = "Kestrel Logistics Fleet Automation Proposal";
doc.subject = "Client Proposal Presentation";

// ── Color palette ──────────────────────────────────────────────
const PALETTE = {
  bg:        "1B1B2F",       // dark navy background
  title:     "FFFFFF",       // white titles
  body:      "D8D8E0",       // light grey body text
  accent:    "00C9A7",       // teal accent
  highlight: "FFD166",       // warm gold highlight
  muted:     "7A7A96",       // muted secondary
  white:     "FFFFFF",
  cardBg:    "252540",       // card/card-like backgrounds
};

// ── Helper: add a slide with standard layout ───────────────────
function addContentSlide(titleText, bulletPoints, slideNum) {
  const slide = doc.addSlide();

  // Background
  slide.background = { color: PALETTE.bg };

  // Slide number badge
  slide.addText(String(slideNum), {
    x: 0.8, y: 9.1, w: 0.6, h: 0.4,
    fontSize: 11, color: PALETTE.muted,
    fontFace: "Inter", bold: false,
    align: "center", valign: "middle",
  });

  // Accent bar (top)
  slide.addShape(pptxgen.ShapeType.rect, {
    x: 0, y: 0, w: "100%", h: 0.08,
    fill: { color: PALETTE.accent },
  });

  // Title
  slide.addText(titleText, {
    x: 0.6, y: 0.4, w: 8.8, h: 0.7,
    fontSize: 28, color: PALETTE.title,
    fontFace: "Inter", bold: true,
    lineSpacingMultiple: 1.1,
    rtlMode: false,
  });

  // Decorative accent underline
  slide.addShape(pptxgen.ShapeType.rect, {
    x: 0.6, y: 1.15, w: 1.2, h: 0.06,
    fill: { color: PALETTE.accent },
  });

  // Bullet points (body)
  if (bulletPoints && bulletPoints.length > 0) {
    const bodyText = bulletPoints.map(bp => ({
      text: bp,
      options: {
        x: 0.6, y: 1.5, w: 8.8, h: 0,
        fontSize: 16,
        color: PALETTE.body,
        fontFace: "Inter",
        lineSpacingMultiple: 1.65,
        bullet: { type: "symbol", char: "▸", color: PALETTE.accent, space: 0.15 },
        paraSpaceBefore: 6,
      },
    }));
    slide.addText(bodyText, { x: 0.6, y: 1.5, w: 8.8, h: 4.5 });
  }

  // Footer
  slide.addText("Kestrel Logistics — Confidential", {
    x: 0.6, y: 9.2, w: 5, h: 0.35,
    fontSize: 9, color: PALETTE.muted,
    fontFace: "Inter",
  });
}

// ── Slide 1: Title Slide (special) ─────────────────────────────
(function () {
  const slide = doc.addSlide();
  slide.background = { color: PALETTE.bg };

  // Top accent bar
  slide.addShape(pptxgen.ShapeType.rect, {
    x: 0, y: 0, w: "100%", h: 0.1,
    fill: { color: PALETTE.accent },
  });

  // Big accent vertical stripe
  slide.addShape(pptxgen.ShapeType.rect, {
    x: 0.6, y: 1.8, w: 0.12, h: 4.2,
    fill: { color: PALETTE.accent },
  });

  // Company name
  slide.addText("Kestrel Logistics", {
    x: 1.0, y: 2.0, w: 6, h: 0.6,
    fontSize: 14, color: PALETTE.accent,
    fontFace: "Inter", bold: true,
    charSpacing: 3,
    align: "left",
  });

  // Title
  slide.addText("Fleet Automation\nRoadmap", {
    x: 1.0, y: 2.6, w: 6, h: 1.6,
    fontSize: 36, color: PALETTE.title,
    fontFace: "Inter", bold: true,
    lineSpacingMultiple: 1.1,
    align: "left",
  });

  // Subtitle / quarter
  slide.addText("Q4 2026  —  Proposal", {
    x: 1.0, y: 4.3, w: 6, h: 0.4,
    fontSize: 14, color: PALETTE.highlight,
    fontFace: "Inter", bold: true,
    align: "left",
  });

  // Footer
  slide.addText("Confidential &amp; Proprietary", {
    x: 0.6, y: 9.2, w: 6, h: 0.35,
    fontSize: 9, color: PALETTE.muted,
    fontFace: "Inter",
  });
})();

// ── Slide 2: Executive Summary ─────────────────────────────────
addContentSlide("Executive Summary", [
  "Reduce manual dispatch reconciliation across 14 regional hubs.",
  "Eliminate spreadsheet-based processes that introduce human error and delay.",
  "Deliver end-to-end visibility from CSV ingestion to invoice verification.",
], 2);

// ── Slide 3: Current Bottlenecks ────────────────────────────────
addContentSlide("Current Bottlenecks", [
  "CSV exports consume 6 hours per week of dispatcher time.",
  "Invoice mismatch rate stands at 3.4 % — costing hundreds of dollars monthly.",
  "No automated anomaly detection; issues surface after the fact.",
  "Dispatch coordinators juggle multiple tools with no single source of truth.",
], 3);

// ── Slide 4: Proposed Architecture ──────────────────────────────
addContentSlide("Proposed Architecture", [
  "Desktop workspace agent provides a unified dispatch interface.",
  "Central Postgres audit trail captures every action for compliance.",
  "REST API layer connects agents, ERP exports, and reporting dashboards.",
  "Modular design enables phased rollout and incremental adoption.",
], 4);

// ── Slide 5: Security Model ────────────────────────────────────
addContentSlide("Security Model", [
  "Zero prompt storage — all AI context is ephemeral.",
  "OS keychain token management for encrypted credential storage.",
  "Signed binaries with transparent update verification.",
  "Role-based access controls aligned to each hub's operational structure.",
], 5);

// ── Slide 6: Phase 1 Rollout (Weeks 1-4) ───────────────────────
addContentSlide("Phase 1 Rollout — Weeks 1–4", [
  "Pilot program with 12 dispatch coordinators.",
  "Onboard first 3 regional hubs in Week 1–2.",
  "Validate CSV ingestion pipeline and audit trail.",
  "Gather feedback via weekly stand-ups; iterate on UX.",
], 6);

// ── Slide 7: Phase 2 Rollout (Weeks 5-8) ───────────────────────
addContentSlide("Phase 2 Rollout — Weeks 5–8", [
  "Connect all ERP CSV exports across remaining hubs.",
  "Deploy automated anomaly-flagging engine.",
  "Enable dashboard reporting for management visibility.",
  "Measure time-savings and invoice-match improvement KPIs.",
], 7);

// ── Slide 8: Cost & ROI Assumptions ─────────────────────────────
addContentSlide("Cost & ROI Assumptions", [
  "Team tier pricing: $49 per seat, per month.",
  "Pilot scope: 12 Team seats for the first 8 weeks.",
  "Target savings: 4 hours per coordinator per week.",
  "Projected monthly savings: ~$7,600 in reclaimed coordinator time.",
], 8);

// ── Slide 9: Risks & Mitigations ───────────────────────────────
addContentSlide("Risks & Mitigations", [
  "Legacy CSV format drift — mitigated by schema validators on ingestion.",
  "Coordinator adoption resistance — mitigated by hands-on training & in-agent guidance.",
  "ERP integration delays — mitigated by parallel manual fallback pipeline.",
  "Data quality issues — mitigated by automated validation dashboards.",
], 9);

// ── Slide 10: Next Steps ───────────────────────────────────────
addContentSlide("Next Steps", [
  "Sign the pilot Statement of Work (SOW).",
  "Provision 12 Team seats for the dispatch cohort.",
  "Schedule kickoff call to align on hub prioritization.",
  "Begin Week-1 onboarding within 48 hours of contract execution.",
], 10);

// ── Write output ────────────────────────────────────────────────
doc.writeFile({ fileName: "client_proposal.pptx" }).then(() => {
  console.log("✓ client_proposal.pptx generated successfully.");
}).catch((err) => {
  console.error("Error generating presentation:", err);
  process.exit(1);
});

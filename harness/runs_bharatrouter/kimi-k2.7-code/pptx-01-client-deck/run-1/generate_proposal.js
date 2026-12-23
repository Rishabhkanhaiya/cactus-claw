import pptxgen from "pptxgenjs";

const pres = new pptxgen();

pres.layout = "LAYOUT_16x9";
pres.author = "Kestrel Logistics";
pres.title = "Kestrel Logistics Automation Roadmap";
pres.subject = "Q4 2026 Fleet Automation Proposal";

const theme = {
  primary: "1F4E78",    // deep navy
  secondary: "5B9BD5",  // soft blue
  accent: "F2C94C",     // gold
  darkText: "1F2937",
  lightText: "FFFFFF",
  bg: "FFFFFF",
};

const fonts = {
  title: { fontFace: "Calibri", fontSize: 36, bold: true, color: theme.lightText },
  subtitle: { fontFace: "Calibri", fontSize: 20, color: theme.lightText },
  sectionTitle: { fontFace: "Calibri", fontSize: 32, bold: true, color: theme.primary },
  body: { fontFace: "Calibri", fontSize: 20, color: theme.darkText },
  footer: { fontFace: "Calibri", fontSize: 10, color: "666666" },
};

const slides = [
  {
    type: "title",
    title: "Kestrel Logistics Automation Roadmap",
    body: "Q4 2026 Fleet Automation Proposal",
  },
  {
    type: "content",
    title: "Executive Summary",
    body: "Reduce manual dispatch reconciliation across 14 regional hubs by introducing a secure desktop automation agent backed by a centralized Postgres audit trail.",
  },
  {
    type: "content",
    title: "Current Bottlenecks",
    body: [
      { text: "CSV exports consume 6 hours per week per hub.", bullet: true },
      { text: "Invoice mismatch rate sits at 3.4%, driving rework.", bullet: true },
      { text: "Dispatch coordinators split time between dispatch tools and spreadsheets.", bullet: true },
    ],
  },
  {
    type: "content",
    title: "Proposed Architecture",
    body: [
      { text: "Desktop workspace agent: records user actions, suggests automations, runs on operator endpoints.", bullet: true },
      { text: "Central Postgres audit trail: tamper-evident logs, replay, and compliance reporting.", bullet: true },
      { text: "API bridge to ERP and dispatch systems via read-only service account.", bullet: true },
    ],
  },
  {
    type: "content",
    title: "Security Model",
    body: [
      { text: "Zero prompt storage — no user prompts retained on disk.", bullet: true },
      { text: "OS keychain tokens — credentials bound to device keychain / Windows Credential Locker.", bullet: true },
      { text: "Signed binaries — verify publisher signature before every update.", bullet: true },
    ],
  },
  {
    type: "content",
    title: "Phase 1 Rollout — Weeks 1-4",
    body: [
      { text: "Pilot with 12 dispatch coordinators in two regional hubs.", bullet: true },
      { text: "Deploy desktop agents, configure keychain auth, and enable action logging.", bullet: true },
      { text: "Collect baseline metrics: time-on-task and error rate.", bullet: true },
    ],
  },
  {
    type: "content",
    title: "Phase 2 Rollout — Weeks 5-8",
    body: [
      { text: "Connect ERP CSV exports to the automation pipeline.", bullet: true },
      { text: "Enable automated anomaly flags for invoice mismatches.", bullet: true },
      { text: "Expand to remaining 12 hubs with trained coordinators.", bullet: true },
    ],
  },
  {
    type: "content",
    title: "Cost & ROI Assumptions",
    body: [
      { text: "Team tier: $49 per seat per month.", bullet: true },
      { text: "Target savings: 4 hours per coordinator per week.", bullet: true },
      { text: "Pilot ROI measured against dispatch labor cost and error reduction.", bullet: true },
    ],
  },
  {
    type: "content",
    title: "Risks & Mitigations",
    body: [
      { text: "Risk: Legacy CSV format drift.", bullet: true },
      { text: "Mitigation: Schema validators with automated alerts when headers change.", bullet: true },
      { text: "Risk: User adoption. Mitigation: shadow mode + weekly feedback loops.", bullet: true },
    ],
  },
  {
    type: "content",
    title: "Next Steps",
    body: [
      { text: "Approve and sign the pilot Statement of Work.", bullet: true },
      { text: "Provision 12 Team seats for the Week 1-4 pilot cohort.", bullet: true },
      { text: "Schedule kickoff and onboarding sessions with selected hubs.", bullet: true },
    ],
  },
];

function addFooter(slide, idx, total) {
  slide.addText(`Kestrel Logistics — Q4 2026 Proposal`, {
    x: 0.5, y: 7.1, w: 4.5, h: 0.25,
    ...fonts.footer,
  });
  slide.addText(`${idx + 1} / ${total}`, {
    x: 8.8, y: 7.1, w: 1.2, h: 0.25,
    align: "right",
    ...fonts.footer,
  });
  slide.addShape(pres.shapes.RECTANGLE, {
    x: 0, y: 7.05, w: "100%", h: 0.02,
    fill: theme.secondary,
  });
}

slides.forEach((s, idx) => {
  const slide = pres.addSlide();

  if (s.type === "title") {
    slide.background = { color: theme.primary };
    slide.addShape(pres.shapes.RECTANGLE, {
      x: 0, y: 0, w: "100%", h: "100%",
      fill: theme.primary,
    });
    slide.addText(s.title, {
      x: 0.8, y: 2.4, w: 8.4, h: 1.6,
      align: "center",
      valign: "middle",
      ...fonts.title,
    });
    slide.addText(s.body, {
      x: 1.0, y: 4.0, w: 8.0, h: 1.0,
      align: "center",
      valign: "middle",
      ...fonts.subtitle,
    });
    slide.addShape(pres.shapes.RECTANGLE, {
      x: 3.5, y: 5.3, w: 3.0, h: 0.08,
      fill: theme.accent,
    });
  } else {
    slide.background = { color: theme.bg };
    slide.addShape(pres.shapes.RECTANGLE, {
      x: 0, y: 0, w: "100%", h: 1.1,
      fill: theme.primary,
    });
    slide.addText(s.title, {
      x: 0.5, y: 0.25, w: 9.0, h: 0.7,
      valign: "middle",
      ...fonts.sectionTitle,
      color: theme.lightText,
    });

    if (Array.isArray(s.body)) {
      slide.addText(s.body, {
        x: 0.7, y: 1.7, w: 8.6, h: 4.8,
        valign: "top",
        lineSpacing: 34,
        bullet: { type: "number", color: theme.secondary },
        ...fonts.body,
      });
    } else {
      slide.addText(s.body, {
        x: 0.7, y: 1.7, w: 8.6, h: 4.8,
        valign: "top",
        lineSpacing: 34,
        ...fonts.body,
      });
    }

    addFooter(slide, idx, slides.length);
  }
});

pres.writeFile({ fileName: "client_proposal.pptx" })
  .then(() => console.log("client_proposal.pptx created"))
  .catch((err) => {
    console.error("Failed to create PPTX:", err);
    process.exit(1);
  });

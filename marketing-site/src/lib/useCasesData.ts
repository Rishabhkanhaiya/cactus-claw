export type UseCaseCategory = 'workflow' | 'role';

export type UseCaseIconName =
  | 'FileSpreadsheet'
  | 'Presentation'
  | 'FileSearch'
  | 'FileText'
  | 'TableProperties'
  | 'CalendarClock'
  | 'Landmark'
  | 'Workflow'
  | 'BriefcaseBusiness'
  | 'ChartNoAxesCombined'
  | 'ClipboardList'
  | 'Scale'
  | 'Layers'
  | 'Compass';

export interface UseCaseStat {
  label: string;
  value: string;
  detail: string;
}

export interface UseCaseStep {
  step: string;
  title: string;
  description: string;
  artifact: string;
}

export interface UseCaseDeliverable {
  title: string;
  description: string;
}

export interface UseCaseAnimatedPreview {
  prompt: string;
  files: string[];
  steps: string[];
  outputTitle: string;
  outputBadge: string;
  columns: [string, string, string];
  rows: Array<{
    col1: string;
    col2: string;
    col3: string;
    highlight?: boolean;
  }>;
}

export interface UseCaseItem {
  slug: string;
  title: string;
  menuTitle: string;
  category: UseCaseCategory;
  categoryLabel: string;
  iconName: UseCaseIconName;
  tagline: string;
  heroDescription: string;
  summary: string;
  stats: UseCaseStat[];
  workflowSteps: UseCaseStep[];
  animatedPreview: UseCaseAnimatedPreview;
  deliverables: UseCaseDeliverable[];
  reviewChecklist: string[];
  examplePrompts: string[];
  relatedSlugs: string[];
}

export const USE_CASES: UseCaseItem[] = [
  // ── Workflow use cases (6) ──────────────────────────────────────────────
  {
    slug: 'spreadsheets-and-reporting',
    title: 'Spreadsheets & financial reporting',
    menuTitle: 'Spreadsheets & reporting',
    category: 'workflow',
    categoryLabel: 'Workflow use case',
    iconName: 'FileSpreadsheet',
    tagline: 'Reconcile monthly exports into clean, formula-backed workbooks.',
    heroDescription:
      'Point CactusClaw at raw CSVs, regional sales exports, and expense logs. It normalizes columns, builds summary tabs, flags exceptions, and gives you an editable workbook ready to verify.',
    summary: 'Turn monthly sales and expense exports into a reconciled workbook with regional totals and an exceptions tab.',
    stats: [
      { label: 'Source format', value: 'CSV / XLSX', detail: 'Ingests multi-tab exports & raw ledgers' },
      { label: 'Deliverable', value: 'Editable .xlsx', detail: 'Live formulas, totals, and exception flags' },
      { label: 'Verification', value: '100% traceable', detail: 'Every rollup links back to source rows' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Attach source exports',
        description: 'Select your monthly sales CSVs, expense ledgers, and prior-month template from your local workspace.',
        artifact: 'sales_q4.csv, expenses_dec.xlsx',
      },
      {
        step: '02',
        title: 'Normalize & reconcile',
        description: 'CactusClaw aligns date formats, maps cost centers, computes regional subtotals, and isolates unmatched rows.',
        artifact: 'Regional_Summary + Exceptions tabs',
      },
      {
        step: '03',
        title: 'Review exceptions',
        description: 'Open the workbook directly in your workspace, inspect flagged variances, and confirm totals against source exports.',
        artifact: '3 flagged variances resolved',
      },
      {
        step: '04',
        title: 'Export & close',
        description: 'Save the final reconciled workbook with clean formatting and audit notes ready for leadership or accounting.',
        artifact: 'Q4_Close_Reconciled.xlsx',
      },
    ],
    animatedPreview: {
      prompt: 'Reconcile December regional sales against expense exports and flag any variance over 5%.',
      files: ['sales_dec_export.csv', 'expenses_ledger.xlsx', 'cost_centers.csv'],
      steps: [
        'Reading 1,420 ledger rows across 4 regions',
        'Normalizing currency & cost-center codes',
        'Generating Regional Summary & Exceptions sheet',
      ],
      outputTitle: 'December_Reconciliation.xlsx',
      outputBadge: 'Workbook ready',
      columns: ['Region', 'Net Revenue', 'Variance'],
      rows: [
        { col1: 'North America', col2: '$482,900', col3: '+2.4% OK' },
        { col1: 'EMEA', col2: '$318,450', col3: '+1.1% OK' },
        { col1: 'APAC', col2: '$204,120', col3: '-6.8% Flagged', highlight: true },
        { col1: 'LATAM', col2: '$119,800', col3: '+0.9% OK' },
      ],
    },
    deliverables: [
      { title: 'Executive summary tab', description: 'Clean KPI rollup with MoM and QoQ comparisons using native spreadsheet formulas.' },
      { title: 'Exceptions & variance log', description: 'Dedicated sheet listing missing cost centers, duplicate entries, or threshold breaches.' },
      { title: 'Formatted print-ready layout', description: 'Consistent number formatting, frozen headers, and auto-fitted columns.' },
    ],
    reviewChecklist: [
      'Compare regional grand totals against the raw source export totals.',
      'Inspect every row in the Exceptions tab before closing the period.',
      'Confirm FX rates or tax assumptions match your accounting policy.',
    ],
    examplePrompts: [
      'Combine these 4 regional CSVs into one workbook with a Summary tab, a MoM variance column, and an Exceptions tab for missing IDs.',
      'Clean up this vendor expense export, group spend by department, and highlight any line item above $2,500.',
    ],
    relatedSlugs: ['data-cleaning-and-reconciliation', 'finance-and-accounting', 'presentations-and-decks'],
  },
  {
    slug: 'presentations-and-decks',
    title: 'Presentations & client decks',
    menuTitle: 'Presentations & decks',
    category: 'workflow',
    categoryLabel: 'Workflow use case',
    iconName: 'Presentation',
    tagline: 'Turn raw notes and quarterly numbers into editable slide decks.',
    heroDescription:
      'Stop spending Sunday evenings formatting slides. Give CactusClaw your account notes, performance figures, and outline—it builds a structured, editable presentation you can polish in minutes.',
    summary: 'Transform account notes and quarterly performance figures into an editable client review deck.',
    stats: [
      { label: 'Input', value: 'Notes + Data', detail: 'Markdown, docs, or spreadsheet figures' },
      { label: 'Output', value: 'Editable .pptx', detail: 'Structured slides with clear takeaways' },
      { label: 'Focus', value: 'Narrative-first', detail: 'Every slide leads with one clear message' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Gather notes & metrics',
        description: 'Drop in call transcripts, QBR spreadsheets, and last quarter’s deck for tone and structure.',
        artifact: 'qbr_metrics.xlsx, account_notes.md',
      },
      {
        step: '02',
        title: 'Structure the storyline',
        description: 'CactusClaw sequences executive summary, wins, metric trends, risks, and next-quarter priorities.',
        artifact: '10-slide narrative outline',
      },
      {
        step: '03',
        title: 'Verify figures & charts',
        description: 'Check each slide’s numbers against your source workbook and adjust talking points.',
        artifact: 'All KPI callouts verified',
      },
      {
        step: '04',
        title: 'Present with confidence',
        description: 'Export the editable PowerPoint deck and walk into your client or board meeting prepared.',
        artifact: 'Acme_Q4_Review_Deck.pptx',
      },
    ],
    animatedPreview: {
      prompt: 'Build an 8-slide Q4 client review deck from our account notes and retention metrics.',
      files: ['acme_q4_notes.md', 'retention_kpis.xlsx'],
      steps: [
        'Extracting key wins & renewal milestones',
        'Mapping quarterly KPIs into slide callouts',
        'Assembling editable 8-slide presentation',
      ],
      outputTitle: 'Acme_Q4_Client_Review.pptx',
      outputBadge: '8 slides built',
      columns: ['Slide', 'Section', 'Key Takeaway'],
      rows: [
        { col1: '01–02', col2: 'Executive Summary', col3: '98.4% uptime, +22% adoption' },
        { col1: '03–04', col2: 'Usage & ROI', col3: '1,840 hrs saved across 4 teams', highlight: true },
        { col1: '05–06', col2: 'Open Risks', col3: 'SSO rollout scheduled for Jan' },
        { col1: '07–08', col2: 'Q1 Roadmap', col3: '3 expansion milestones agreed' },
      ],
    },
    deliverables: [
      { title: 'Title & executive summary', description: 'Crisp opening slides that frame outcomes before diving into details.' },
      { title: 'Metric & milestone slides', description: 'Cleanly grouped KPIs, quarter-over-quarter comparisons, and delivery timelines.' },
      { title: 'Next-steps action table', description: 'Owner-assigned follow-ups ready to align stakeholders at the end of the call.' },
    ],
    reviewChecklist: [
      'Cross-check every percentage and dollar figure against the source workbook.',
      'Confirm customer names, dates, and confidential details before external sharing.',
      'Review slide pacing so each slide communicates one clear point.',
    ],
    examplePrompts: [
      'Create a 10-slide QBR deck from these meeting notes and this KPI spreadsheet, with a clear Next Steps slide at the end.',
      'Turn this 4-page product brief into a 6-slide executive readout for leadership.',
    ],
    relatedSlugs: ['sales-and-account-management', 'marketing-and-agencies', 'spreadsheets-and-reporting'],
  },
  {
    slug: 'sourced-research-and-briefs',
    title: 'Sourced research & briefs',
    menuTitle: 'Sourced research & briefs',
    category: 'workflow',
    categoryLabel: 'Workflow use case',
    iconName: 'FileSearch',
    tagline: 'Compare competitors, policies, and markets with clickable source links.',
    heroDescription:
      'When accuracy matters, summaries without citations aren’t enough. CactusClaw compiles structured comparison briefs where every claim, price tier, and date links back to the original source.',
    summary: 'Produce structured comparison briefs with clickable source links for fast fact-checking.',
    stats: [
      { label: 'Citations', value: 'Inline links', detail: 'Every claim tied to its source page' },
      { label: 'Format', value: 'Matrix + Brief', detail: 'Side-by-side tables & executive notes' },
      { label: 'Review', value: 'Fast audit', detail: 'Click through to verify dates & pricing' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Define scope & shortlist',
        description: 'Provide the competitors, vendors, or policy questions you want evaluated.',
        artifact: 'vendor_shortlist.txt',
      },
      {
        step: '02',
        title: 'Synthesize & structure',
        description: 'CactusClaw organizes findings into a clean comparison matrix with pricing, capabilities, and gaps.',
        artifact: 'Comparison matrix drafted',
      },
      {
        step: '03',
        title: 'Attach source links',
        description: 'Every data point preserves its source URL and retrieval context so nothing is a black box.',
        artifact: '18 source citations linked',
      },
      {
        step: '04',
        title: 'Verify & circulate',
        description: 'Click through key links to confirm current pricing or terms, then share the brief with your team.',
        artifact: 'Market_Landscape_Brief.md',
      },
    ],
    animatedPreview: {
      prompt: 'Compare 4 enterprise billing platforms on pricing model, SOC2 status, and API limits with source links.',
      files: ['evaluation_criteria.md', 'vendor_urls.txt'],
      steps: [
        'Structuring evaluation criteria matrix',
        'Extracting pricing & compliance details',
        'Linking every row to verified source pages',
      ],
      outputTitle: 'Billing_Vendor_Brief.md',
      outputBadge: '14 citations',
      columns: ['Vendor', 'Pricing Tier', 'Source'],
      rows: [
        { col1: 'Platform A', col2: '$499/mo + usage', col3: 'pricing.example/a' },
        { col1: 'Platform B', col2: 'Custom annual', col3: 'docs.example/b', highlight: true },
        { col1: 'Platform C', col2: '0.5% GMV', col3: 'terms.example/c' },
        { col1: 'Platform D', col2: '$299/mo flat', col3: 'pricing.example/d' },
      ],
    },
    deliverables: [
      { title: 'Side-by-side comparison table', description: 'Consistent criteria across every option so trade-offs are immediately visible.' },
      { title: 'Annotated takeaways', description: 'Key differentiators, caveats, and open questions highlighted for decision-makers.' },
      { title: 'Full citation appendix', description: 'Ordered list of source links and dates for rapid verification.' },
    ],
    reviewChecklist: [
      'Open the cited links to confirm pricing, dates, and plan limits haven’t changed.',
      'Check that your team’s specific evaluation constraints are weighted accurately.',
      'Verify any assumptions before using the brief in procurement or board docs.',
    ],
    examplePrompts: [
      'Build a comparison brief of these 5 CRM vendors focused on seat pricing, SSO support, and export limits, keeping source links for every row.',
      'Summarize the key differences between these two regulatory updates with direct citations.',
    ],
    relatedSlugs: ['legal-and-compliance-review', 'product-and-engineering-ops', 'founders-and-executives'],
  },
  {
    slug: 'document-drafting-and-notes',
    title: 'Document drafting & meeting notes',
    menuTitle: 'Document drafting & notes',
    category: 'workflow',
    categoryLabel: 'Workflow use case',
    iconName: 'FileText',
    tagline: 'Turn scattered notes, transcripts, and outlines into polished documents.',
    heroDescription:
      'From rough bullet points and call transcripts to crisp memos, SOPs, and weekly updates. CactusClaw organizes messy inputs into clear prose while keeping owners, decisions, and dates intact.',
    summary: 'Convert rough notes and transcripts into structured memos, SOPs, and weekly status reports.',
    stats: [
      { label: 'Inputs', value: 'Notes & audio', detail: 'Transcripts, bullets, or rough drafts' },
      { label: 'Clarity', value: 'Structured', detail: 'Decisions, owners & action items' },
      { label: 'Output', value: 'DOCX / MD', detail: 'Ready to edit in your workspace' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Drop in raw notes',
        description: 'Provide meeting transcripts, Slack snippets, or rough bullet points from your working folder.',
        artifact: 'weekly_sync_transcript.txt',
      },
      {
        step: '02',
        title: 'Extract decisions & owners',
        description: 'CactusClaw separates signal from chatter—grouping decisions, blockers, and dated next steps.',
        artifact: '6 action items extracted',
      },
      {
        step: '03',
        title: 'Review tone & accuracy',
        description: 'Confirm every owner name, deadline, and commitment matches what was actually agreed.',
        artifact: 'Owners & dates verified',
      },
      {
        step: '04',
        title: 'Publish & distribute',
        description: 'Save as a clean document or paste directly into your team’s weekly update channel.',
        artifact: 'Weekly_Status_Dec23.docx',
      },
    ],
    animatedPreview: {
      prompt: 'Turn this 45-minute product sync transcript into a crisp weekly memo with owners and deadlines.',
      files: ['product_sync_notes.txt', 'previous_status.md'],
      steps: [
        'Parsing transcript for decisions & blockers',
        'Assigning owners & target dates',
        'Formatting executive-ready memo',
      ],
      outputTitle: 'Weekly_Product_Memo.docx',
      outputBadge: 'Memo drafted',
      columns: ['Item', 'Owner', 'Target Date'],
      rows: [
        { col1: 'Finalize v2 onboarding copy', col2: 'Maya R.', col3: 'Dec 27' },
        { col1: 'Sign off on billing migration', col2: 'Liam K.', col3: 'Dec 29', highlight: true },
        { col1: 'Publish Q1 release calendar', col2: 'Priya S.', col3: 'Jan 03' },
        { col1: 'Audit support macro backlog', col2: 'Noah T.', col3: 'Jan 06' },
      ],
    },
    deliverables: [
      { title: 'Executive memo', description: 'Top-line summary followed by structured context and open questions.' },
      { title: 'Action & owner table', description: 'Clear accountability with specific dates and dependencies.' },
      { title: 'Reusable SOP template', description: 'Step-by-step documentation formatted for easy team onboarding.' },
    ],
    reviewChecklist: [
      'Confirm that every assigned owner and deadline matches the source notes.',
      'Check that sensitive internal remarks are removed before external sharing.',
      'Verify technical terms or product names against your team’s glossary.',
    ],
    examplePrompts: [
      'Turn these rough meeting notes into a structured weekly update with Decisions, Blockers, and Next Steps.',
      'Draft an onboarding SOP from these three process docs and highlight any missing steps.',
    ],
    relatedSlugs: ['project-delivery-and-pmo', 'founders-and-executives', 'operations-and-procurement'],
  },
  {
    slug: 'data-cleaning-and-reconciliation',
    title: 'Data cleaning & reconciliation',
    menuTitle: 'Data cleaning & reconciliation',
    category: 'workflow',
    categoryLabel: 'Workflow use case',
    iconName: 'TableProperties',
    tagline: 'Deduplicate, standardize, and cross-check messy spreadsheets in minutes.',
    heroDescription:
      'Inconsistent dates, trailing spaces, mismatched IDs, and duplicate rows slow down every analysis. CactusClaw standardizes messy tables and gives you a clear log of every fix and unmatched record.',
    summary: 'Standardize messy CSVs, deduplicate records, and reconcile mismatched IDs with a full change log.',
    stats: [
      { label: 'Cleanup', value: 'Automated', detail: 'Dates, casing, whitespace & duplicates' },
      { label: 'Matching', value: 'Cross-sheet', detail: 'Finds orphaned IDs & partial matches' },
      { label: 'Auditability', value: 'Change log', detail: 'Every modified row is documented' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Load messy tables',
        description: 'Point CactusClaw at two or more exports with inconsistent formatting or duplicate entries.',
        artifact: 'crm_export.csv, billing_export.csv',
      },
      {
        step: '02',
        title: 'Standardize & deduplicate',
        description: 'Normalize ISO dates, trim whitespace, unify currency formats, and merge duplicate records.',
        artifact: '48 duplicates flagged',
      },
      {
        step: '03',
        title: 'Reconcile across files',
        description: 'Match customer or invoice IDs across sheets and isolate unmatched rows in a dedicated tab.',
        artifact: '12 orphaned records isolated',
      },
      {
        step: '04',
        title: 'Inspect & export',
        description: 'Review the change log and unmatched rows before importing the clean dataset into your system.',
        artifact: 'Clean_Master_Dataset.xlsx',
      },
    ],
    animatedPreview: {
      prompt: 'Clean this CRM export, standardize all dates to YYYY-MM-DD, and reconcile against billing IDs.',
      files: ['crm_contacts_raw.csv', 'stripe_customers.csv'],
      steps: [
        'Normalizing 3,200 date & phone formats',
        'Detecting 48 duplicate company records',
        'Reconciling CRM IDs against billing export',
      ],
      outputTitle: 'CRM_Billing_Reconciled.xlsx',
      outputBadge: '3,152 clean rows',
      columns: ['Check', 'Records', 'Action'],
      rows: [
        { col1: 'Date standardization', col2: '1,104 rows', col3: 'Converted to ISO' },
        { col1: 'Exact duplicates', col2: '48 rows', col3: 'Merged safely' },
        { col1: 'Missing billing ID', col2: '12 rows', col3: 'Flagged for review', highlight: true },
        { col1: 'Matched accounts', col2: '3,140 rows', col3: 'Verified 1:1' },
      ],
    },
    deliverables: [
      { title: 'Clean master sheet', description: 'Consistent schema, normalized types, and zero duplicate keys.' },
      { title: 'Unmatched records tab', description: 'Isolated exceptions so you never lose track of orphaned rows.' },
      { title: 'Transformation summary', description: 'Counts of normalized fields, merged duplicates, and skipped rows.' },
    ],
    reviewChecklist: [
      'Spot-check merged duplicate rows to ensure no distinct records were combined.',
      'Review the Unmatched tab to resolve orphaned IDs manually.',
      'Confirm row counts before uploading to your CRM or warehouse.',
    ],
    examplePrompts: [
      'Standardize all dates and phone numbers in this CSV, remove exact duplicates, and put potential near-duplicates on a separate tab.',
      'Cross-check this inventory sheet against our warehouse export and list quantity mismatches.',
    ],
    relatedSlugs: ['spreadsheets-and-reporting', 'operations-and-procurement', 'finance-and-accounting'],
  },
  {
    slug: 'scheduled-reports-and-monitoring',
    title: 'Scheduled reports & monitoring',
    menuTitle: 'Scheduled reports & monitoring',
    category: 'workflow',
    categoryLabel: 'Workflow use case',
    iconName: 'CalendarClock',
    tagline: 'Prepare recurring weekly digests, tracker updates, and KPI rollups.',
    heroDescription:
      'Recurring reporting shouldn’t mean repeating the same manual steps every Monday morning. Use CactusClaw to assemble consistent weekly digests, status rollups, and threshold alerts from your latest exports.',
    summary: 'Automate recurring Monday morning KPI digests, tracker updates, and threshold checks.',
    stats: [
      { label: 'Cadence', value: 'Weekly / Monthly', detail: 'Consistent structure every cycle' },
      { label: 'Consistency', value: 'Template-locked', detail: 'Same KPIs, same layout, zero drift' },
      { label: 'Control', value: 'Draft-first', detail: 'You review before anything goes out' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Point to fresh exports',
        description: 'Drop this week’s updated CSVs or logs alongside last week’s report template.',
        artifact: 'wk51_metrics.csv, wk50_digest.md',
      },
      {
        step: '02',
        title: 'Compute week-over-week deltas',
        description: 'CactusClaw calculates WoW changes, highlights threshold breaches, and drafts the narrative.',
        artifact: 'WoW deltas & alerts computed',
      },
      {
        step: '03',
        title: 'Verify anomalies',
        description: 'Inspect any flagged spikes or drops against raw logs before finalizing.',
        artifact: '2 anomalies annotated',
      },
      {
        step: '04',
        title: 'Ship the digest',
        description: 'Export the finished weekly report in seconds with identical formatting every single week.',
        artifact: 'Weekly_Ops_Digest_W51.md',
      },
    ],
    animatedPreview: {
      prompt: 'Generate this week’s Monday KPI digest comparing Week 51 exports against Week 50.',
      files: ['wk51_support_metrics.csv', 'wk50_digest_template.md'],
      steps: [
        'Loading Week 51 metrics & prior baseline',
        'Computing WoW deltas & SLA compliance',
        'Drafting formatted Monday digest',
      ],
      outputTitle: 'Monday_KPI_Digest_W51.md',
      outputBadge: 'Digest ready',
      columns: ['Metric', 'Week 51', 'WoW Change'],
      rows: [
        { col1: 'Ticket Volume', col2: '1,284', col3: '-8.2% improved' },
        { col1: 'First Response SLA', col2: '97.6%', col3: '+1.4 pts' },
        { col1: 'Escalation Rate', col2: '4.9%', col3: '+1.1 pts Watch', highlight: true },
        { col1: 'CSAT Score', col2: '4.82 / 5', col3: '+0.06' },
      ],
    },
    deliverables: [
      { title: 'Consistent KPI summary', description: 'Same metrics, same order, and clear WoW/MoM comparisons every cycle.' },
      { title: 'Anomaly callouts', description: 'Automatic highlights when a metric crosses your defined threshold.' },
      { title: 'Ready-to-send digest', description: 'Formatted for email, Slack, or executive workspace distribution.' },
    ],
    reviewChecklist: [
      'Confirm the date range of the new export matches the reporting window.',
      'Investigate any flagged threshold breaches before sending to leadership.',
      'Verify denominators on percentage metrics.',
    ],
    examplePrompts: [
      'Using last week’s digest as the template, update all KPIs with this new CSV and write a 3-bullet executive summary.',
      'Compare this month’s SLA log against target thresholds and list every breach.',
    ],
    relatedSlugs: ['operations-and-procurement', 'project-delivery-and-pmo', 'spreadsheets-and-reporting'],
  },

  // ── Teams & roles (8) ───────────────────────────────────────────────────
  {
    slug: 'finance-and-accounting',
    title: 'Finance & accounting',
    menuTitle: 'Finance & accounting',
    category: 'role',
    categoryLabel: 'Team & role',
    iconName: 'Landmark',
    tagline: 'Speed up month-end close, variance analysis, and audit prep.',
    heroDescription:
      'Finance teams live in multi-tab workbooks and strict reconciliation rules. CactusClaw helps you prepare month-end rollups, flag out-of-policy expenses, and document variances while keeping every formula transparent.',
    summary: 'Accelerate month-end close, expense audits, and budget-vs-actual variance workbooks.',
    stats: [
      { label: 'Close prep', value: 'Formula-first', detail: 'Native Excel/Sheets formulas, never hardcoded' },
      { label: 'Audit trail', value: 'Exceptions tab', detail: 'Every flagged item documented' },
      { label: 'Security', value: 'Local-first', detail: 'Files stay in your desktop workspace' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Gather trial balance & sub-ledgers',
        description: 'Place AP/AR exports, payroll summaries, and budget sheets in your workspace folder.',
        artifact: 'gl_export.xlsx, budget_fy26.xlsx',
      },
      {
        step: '02',
        title: 'Build BvA & variance tabs',
        description: 'CactusClaw aligns chart-of-accounts codes, computes budget vs. actuals, and flags material variances.',
        artifact: 'BvA_Analysis.xlsx drafted',
      },
      {
        step: '03',
        title: 'Validate formulas & totals',
        description: 'Inspect every SUM/XLOOKUP formula and confirm tie-outs to the general ledger.',
        artifact: 'Tie-out verified to $0.00',
      },
      {
        step: '04',
        title: 'Deliver close package',
        description: 'Export a clean, review-ready close workbook and summary commentary for the CFO or auditors.',
        artifact: 'Dec_Close_Package.xlsx',
      },
    ],
    animatedPreview: {
      prompt: 'Prepare our December Budget vs. Actuals workbook and flag any department over 10% variance.',
      files: ['gl_actuals_dec.xlsx', 'fy26_budget.xlsx'],
      steps: [
        'Mapping GL account codes to budget categories',
        'Computing dollar & percentage variances',
        'Flagging departments exceeding 10% threshold',
      ],
      outputTitle: 'Dec_BvA_Close_Pack.xlsx',
      outputBadge: 'Balanced',
      columns: ['Department', 'Actual vs Budget', 'Status'],
      rows: [
        { col1: 'Engineering', col2: '$412k / $420k', col3: '-1.9% Under' },
        { col1: 'Cloud Infra', col2: '$138k / $118k', col3: '+16.9% Flagged', highlight: true },
        { col1: 'Sales & GTM', col2: '$264k / $260k', col3: '+1.5% On track' },
        { col1: 'G&A', col2: '$94k / $98k', col3: '-4.1% Under' },
      ],
    },
    deliverables: [
      { title: 'Budget vs. Actuals workbook', description: 'Clean department and GL-level breakdown with dynamic formulas.' },
      { title: 'Expense policy exceptions', description: 'List of missing receipts, duplicate charges, or out-of-policy spend.' },
      { title: 'Close commentary memo', description: 'Plain-English explanation of top variances ready for board packets.' },
    ],
    reviewChecklist: [
      'Confirm the general ledger tie-out equals zero variance against source exports.',
      'Review accrual and prepayment cutoffs manually.',
      'Verify sensitive payroll or compensation tabs are excluded before broader sharing.',
    ],
    examplePrompts: [
      'Build a Budget vs. Actuals workbook from these two files using formulas, and write a 1-page variance commentary.',
      'Audit this corporate card export for duplicate transactions, missing memos, and spend over $1,000.',
    ],
    relatedSlugs: ['spreadsheets-and-reporting', 'data-cleaning-and-reconciliation', 'founders-and-executives'],
  },
  {
    slug: 'operations-and-procurement',
    title: 'Operations & procurement',
    menuTitle: 'Operations & procurement',
    category: 'role',
    categoryLabel: 'Team & role',
    iconName: 'Workflow',
    tagline: 'Consolidate vendor invoices, SLAs, and operational trackers effortlessly.',
    heroDescription:
      'Operations teams juggle vendor PDFs, renewal spreadsheets, and inventory logs. CactusClaw consolidates scattered vendor records into clean trackers with missing fields, upcoming renewals, and discrepancies clearly flagged.',
    summary: 'Consolidate vendor invoices and tracking sheets into clean trackers with missing fields flagged.',
    stats: [
      { label: 'Consolidation', value: 'Multi-source', detail: 'Invoices, POs, and tracking sheets' },
      { label: 'Risk control', value: 'Renewal alerts', detail: 'Flags upcoming auto-renewals & gaps' },
      { label: 'Accuracy', value: 'Line-item', detail: 'Cross-checks PO vs. invoice amounts' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Collect vendor files',
        description: 'Gather vendor invoices, PO logs, and your master procurement spreadsheet.',
        artifact: 'invoices_q4/, vendor_tracker.xlsx',
      },
      {
        step: '02',
        title: 'Extract & consolidate',
        description: 'CactusClaw normalizes vendor names, invoice dates, payment terms, and line totals into one tracker.',
        artifact: '42 invoices consolidated',
      },
      {
        step: '03',
        title: 'Flag missing fields',
        description: 'Missing PO numbers, mismatched totals, or upcoming renewal dates are highlighted automatically.',
        artifact: '5 missing POs flagged',
      },
      {
        step: '04',
        title: 'Approve & archive',
        description: 'Verify flagged items against original invoices and update your master tracker.',
        artifact: 'Master_Procurement_Log.xlsx',
      },
    ],
    animatedPreview: {
      prompt: 'Consolidate these Q4 vendor invoices into our tracker and flag any missing PO numbers or mismatches.',
      files: ['vendor_tracker.xlsx', 'q4_invoices_batch.csv'],
      steps: [
        'Matching vendor names & invoice numbers',
        'Cross-checking billed amounts against POs',
        'Flagging missing fields & upcoming renewals',
      ],
      outputTitle: 'Q4_Procurement_Tracker.xlsx',
      outputBadge: '3 flags found',
      columns: ['Vendor', 'Invoice Total', 'Audit Check'],
      rows: [
        { col1: 'Northstar Logistics', col2: '$18,400', col3: 'PO Matched' },
        { col1: 'Apex Packaging', col2: '$9,250', col3: 'Missing PO #', highlight: true },
        { col1: 'CloudVault Inc.', col2: '$14,000', col3: 'Renews in 14d', highlight: true },
        { col1: 'Metro Freight', col2: '$6,780', col3: 'PO Matched' },
      ],
    },
    deliverables: [
      { title: 'Consolidated vendor tracker', description: 'Unified view of spend, terms, owners, and renewal dates.' },
      { title: 'Invoice discrepancy log', description: 'Immediate visibility into overbilling or missing approvals.' },
      { title: 'SOP & runbook drafts', description: 'Clear operational checklists for recurring vendor reviews.' },
    ],
    reviewChecklist: [
      'Confirm vendor names, invoice dates, and amounts against original PDFs.',
      'Follow up on any missing PO numbers before releasing payment.',
      'Verify renewal notice windows on flagged contracts.',
    ],
    examplePrompts: [
      'Merge these vendor invoice CSVs into our master tracker, flag missing POs, and sort by renewal date.',
      'Compare supplier quote A vs. quote B across unit cost, lead time, and minimum order quantity.',
    ],
    relatedSlugs: ['data-cleaning-and-reconciliation', 'scheduled-reports-and-monitoring', 'finance-and-accounting'],
  },
  {
    slug: 'sales-and-account-management',
    title: 'Sales & account management',
    menuTitle: 'Sales & account teams',
    category: 'role',
    categoryLabel: 'Team & role',
    iconName: 'BriefcaseBusiness',
    tagline: 'Prep QBR decks, account briefs, and renewal summaries in a fraction of the time.',
    heroDescription:
      'Account teams should spend time with customers, not wrestling with slide layouts and CRM exports. CactusClaw turns account notes, support history, and usage metrics into tailored client review decks and renewal briefs.',
    summary: 'Turn account notes and quarterly usage figures into client-ready QBR decks and renewal briefs.',
    stats: [
      { label: 'Prep time', value: 'Minutes', detail: 'From raw notes to structured QBR deck' },
      { label: 'Personalization', value: 'Account-specific', detail: 'Pulls real usage & milestone wins' },
      { label: 'Handoff', value: 'Editable .pptx', detail: 'Tweak any slide before the call' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Gather account context',
        description: 'Drop in call notes, CRM deal history, and customer usage exports.',
        artifact: 'globex_notes.md, usage_q4.csv',
      },
      {
        step: '02',
        title: 'Draft QBR narrative',
        description: 'CactusClaw highlights realized ROI, adoption trends, open support items, and expansion fit.',
        artifact: 'QBR storyline assembled',
      },
      {
        step: '03',
        title: 'Verify customer metrics',
        description: 'Confirm usage numbers, seat counts, and contract dates against your CRM.',
        artifact: 'Metrics verified',
      },
      {
        step: '04',
        title: 'Lead the renewal call',
        description: 'Walk in with a crisp, customized deck and clear mutual action plan.',
        artifact: 'Globex_QBR_Deck.pptx',
      },
    ],
    animatedPreview: {
      prompt: 'Create a QBR deck and 1-page renewal brief for Globex Corp using their Q4 usage export and call notes.',
      files: ['globex_call_notes.md', 'globex_usage_q4.csv'],
      steps: [
        'Summarizing 6 months of account milestones',
        'Calculating seat adoption & ROI metrics',
        'Generating QBR slides & renewal brief',
      ],
      outputTitle: 'Globex_QBR_Package.pptx',
      outputBadge: 'Ready for review',
      columns: ['Account Metric', 'Q3', 'Q4'],
      rows: [
        { col1: 'Active Seats', col2: '140 / 200', col3: '188 / 200 (+34%)' },
        { col1: 'Workflows Run', col2: '4,120', col3: '7,890 (+91%)', highlight: true },
        { col1: 'Open P1 Tickets', col2: '2', col3: '0 Resolved' },
        { col1: 'Renewal Date', col2: '—', col3: 'Feb 15, 2027' },
      ],
    },
    deliverables: [
      { title: 'Client-facing QBR deck', description: 'Tailored slides covering wins, usage trends, and next-quarter goals.' },
      { title: 'Internal renewal brief', description: 'Risk signals, champion map, and expansion opportunities for your manager.' },
      { title: 'Follow-up email draft', description: 'Concise post-call recap with agreed owners and dates.' },
    ],
    reviewChecklist: [
      'Verify seat counts, ARR, and renewal dates against your CRM record.',
      'Remove internal-only risk notes before exporting the client-facing deck.',
      'Confirm stakeholder names and titles on the cover slide.',
    ],
    examplePrompts: [
      'Turn these account notes and usage CSV into an 8-slide QBR deck plus a 1-page internal renewal brief.',
      'Draft a mutual action plan table for a 45-day enterprise onboarding.',
    ],
    relatedSlugs: ['presentations-and-decks', 'marketing-and-agencies', 'document-drafting-and-notes'],
  },
  {
    slug: 'marketing-and-agencies',
    title: 'Marketing & agencies',
    menuTitle: 'Marketing & agencies',
    category: 'role',
    categoryLabel: 'Team & role',
    iconName: 'ChartNoAxesCombined',
    tagline: 'Turn campaign exports and client briefs into clear performance narratives.',
    heroDescription:
      'Agencies and growth teams spend hours stitching ad platform CSVs into client-friendly reports. CactusClaw combines channel exports with your campaign brief to produce performance summaries, charts, and slide-ready narratives.',
    summary: 'Combine campaign exports and client briefs into performance summaries with slide-ready narratives.',
    stats: [
      { label: 'Channels', value: 'Multi-export', detail: 'Blends search, social, email & web CSVs' },
      { label: 'Output', value: 'Deck + Sheet', detail: 'Reconciled metrics & client narrative' },
      { label: 'Clarity', value: 'Attribution-safe', detail: 'Preserves windows & campaign notes' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Import campaign exports',
        description: 'Collect ad platform CSVs, analytics exports, and the original campaign brief.',
        artifact: 'meta_ads.csv, google_ads.csv, brief.md',
      },
      {
        step: '02',
        title: 'Normalize & calculate ROAS',
        description: 'CactusClaw aligns spend, impressions, conversions, CPA, and ROAS across channels.',
        artifact: 'Cross-channel table built',
      },
      {
        step: '03',
        title: 'Draft client narrative',
        description: 'Translate raw numbers into what worked, what fatigued, and next month’s budget recommendations.',
        artifact: 'Client narrative drafted',
      },
      {
        step: '04',
        title: 'Verify & present',
        description: 'Confirm attribution windows match the source exports and send the report.',
        artifact: 'Nov_Campaign_Report.pptx',
      },
    ],
    animatedPreview: {
      prompt: 'Build a monthly client performance report combining Google Ads and Meta Ads exports against our Q4 brief.',
      files: ['google_ads_nov.csv', 'meta_ads_nov.csv', 'q4_brief.md'],
      steps: [
        'Aligning spend & conversion windows',
        'Computing blended CPA & ROAS by campaign',
        'Generating client report & recommendations',
      ],
      outputTitle: 'Nov_Client_Performance.pptx',
      outputBadge: 'ROAS 4.2x',
      columns: ['Channel', 'Spend', 'ROAS'],
      rows: [
        { col1: 'Search Brand', col2: '$12,400', col3: '6.8x' },
        { col1: 'Search Non-Brand', col2: '$24,100', col3: '3.4x' },
        { col1: 'Meta Prospecting', col2: '$18,500', col3: '2.9x Watch', highlight: true },
        { col1: 'Meta Retargeting', col2: '$8,200', col3: '5.6x' },
      ],
    },
    deliverables: [
      { title: 'Cross-channel KPI workbook', description: 'Clean spend, CPA, CTR, and ROAS breakdown by campaign.' },
      { title: 'Client performance deck', description: 'Executive summary, creative winners, and next-month test plan.' },
      { title: 'Budget reallocation sheet', description: 'Data-backed recommendations for shifting spend toward top performers.' },
    ],
    reviewChecklist: [
      'Confirm attribution windows (e.g., 7-day click vs. 1-day view) match the client brief.',
      'Compare total spend in the report against platform billing invoices.',
      'Verify campaign names and creative labels.',
    ],
    examplePrompts: [
      'Combine these Google and Meta Ads CSVs into a client monthly report with blended CPA, ROAS, and 3 optimization recommendations.',
      'Summarize these 15 customer interview notes into key messaging themes and objections.',
    ],
    relatedSlugs: ['presentations-and-decks', 'spreadsheets-and-reporting', 'sourced-research-and-briefs'],
  },
  {
    slug: 'project-delivery-and-pmo',
    title: 'Project delivery & PMO',
    menuTitle: 'Project delivery & PMO',
    category: 'role',
    categoryLabel: 'Team & role',
    iconName: 'ClipboardList',
    tagline: 'Keep milestones, risks, and stakeholder updates aligned every week.',
    heroDescription:
      'Delivery leads spend too much time chasing status across meeting notes and issue trackers. CactusClaw synthesizes your status logs and standup notes into crisp weekly reports with decisions, owners, and slipping milestones clearly surfaced.',
    summary: 'Turn meeting notes and status logs into weekly delivery reports with decisions, owners, and risks.',
    stats: [
      { label: 'Tracking', value: 'RAID + Status', detail: 'Risks, assumptions, issues & decisions' },
      { label: 'Accountability', value: 'Owner-linked', detail: 'Every task tied to a person & date' },
      { label: 'Cadence', value: 'Weekly ready', detail: 'Consistent executive format' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Collect standup & log files',
        description: 'Gather this week’s meeting notes, milestone tracker, and blocker list.',
        artifact: 'standup_notes.md, milestone_log.xlsx',
      },
      {
        step: '02',
        title: 'Surface schedule shifts',
        description: 'CactusClaw compares target dates against last week and flags slipping dependencies.',
        artifact: '2 slipping milestones flagged',
      },
      {
        step: '03',
        title: 'Confirm owners & dates',
        description: 'Verify every owner assignment and revised target date against the source notes.',
        artifact: 'RAID log updated',
      },
      {
        step: '04',
        title: 'Share stakeholder update',
        description: 'Send a clear Red/Amber/Green status report to leadership and client sponsors.',
        artifact: 'PMO_Weekly_Status.docx',
      },
    ],
    animatedPreview: {
      prompt: 'Generate our weekly PMO status report from these standup notes and flag any milestone slipping past Jan 10.',
      files: ['standup_wk51.md', 'program_milestones.xlsx'],
      steps: [
        'Comparing current ETA against baseline dates',
        'Extracting new risks & cross-team blockers',
        'Formatting RAG status & action table',
      ],
      outputTitle: 'PMO_Weekly_Status_W51.docx',
      outputBadge: 'RAG updated',
      columns: ['Workstream', 'Status', 'Next Milestone'],
      rows: [
        { col1: 'Core API Migration', col2: 'Green', col3: 'UAT Jan 05' },
        { col1: 'SSO Integration', col2: 'Amber', col3: 'Vendor sign-off Dec 30', highlight: true },
        { col1: 'Data Backfill', col2: 'Green', col3: 'Dry run Jan 03' },
        { col1: 'Training Rollout', col2: 'Green', col3: 'Deck review Jan 08' },
      ],
    },
    deliverables: [
      { title: 'RAG status report', description: 'Workstream-by-workstream health with concise reasons for Amber/Red items.' },
      { title: 'Updated RAID log', description: 'Risks, assumptions, issues, and decisions organized in one table.' },
      { title: 'Executive escalation brief', description: 'Clear summary of decisions needed from leadership this week.' },
    ],
    reviewChecklist: [
      'Confirm that owners and deadlines match the latest source meeting notes.',
      'Validate Red/Amber criteria with workstream leads before publishing.',
      'Check that resolved items are archived cleanly.',
    ],
    examplePrompts: [
      'Synthesize these 4 team standup notes into one PMO weekly report with RAG status and a RAID table.',
      'Compare this project plan against last week’s export and list every task whose due date moved.',
    ],
    relatedSlugs: ['document-drafting-and-notes', 'scheduled-reports-and-monitoring', 'operations-and-procurement'],
  },
  {
    slug: 'legal-and-compliance-review',
    title: 'Legal & compliance review',
    menuTitle: 'Legal & compliance',
    category: 'role',
    categoryLabel: 'Team & role',
    iconName: 'Scale',
    tagline: 'Compare contract redlines, DPAs, and policy checklists with clear citations.',
    heroDescription:
      'Legal and compliance teams need precision and traceability. CactusClaw helps you compare vendor agreements against your standard playbook, summarize policy obligations, and build structured review matrices—keeping files local on your machine.',
    summary: 'Compare vendor agreements and compliance checklists against your playbook with clause-level citations.',
    stats: [
      { label: 'Privacy', value: 'Local workspace', detail: 'Documents stay on your desktop' },
      { label: 'Precision', value: 'Clause-cited', detail: 'Quotes exact sections for fast review' },
      { label: 'Output', value: 'Issue matrix', detail: 'Maps deviations against your playbook' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Load agreement & playbook',
        description: 'Open the vendor MSA/DPA alongside your internal fallback positions and compliance checklist.',
        artifact: 'vendor_dpa.docx, playbook.md',
      },
      {
        step: '02',
        title: 'Map clause deviations',
        description: 'CactusClaw compares liability caps, data residency, breach windows, and subprocessor terms.',
        artifact: '11 clauses mapped',
      },
      {
        step: '03',
        title: 'Review quoted text',
        description: 'Inspect the exact quoted clause and section number before deciding on redlines.',
        artifact: '3 non-standard terms flagged',
      },
      {
        step: '04',
        title: 'Prepare redline notes',
        description: 'Export a structured issues list for counsel sign-off or vendor negotiation.',
        artifact: 'DPA_Issue_Matrix.xlsx',
      },
    ],
    animatedPreview: {
      prompt: 'Compare this vendor DPA against our standard compliance playbook and list deviations with section numbers.',
      files: ['vendor_dpa_draft.docx', 'compliance_playbook.md'],
      steps: [
        'Scanning 24 sections of vendor DPA',
        'Matching terms against internal playbook',
        'Building clause-cited deviation matrix',
      ],
      outputTitle: 'DPA_Deviation_Matrix.xlsx',
      outputBadge: '3 deviations',
      columns: ['Topic', 'Vendor Term', 'Playbook Check'],
      rows: [
        { col1: 'Breach Notice (§6.2)', col2: '72 hours', col3: 'Exceeds 48h target', highlight: true },
        { col1: 'Data Residency (§4.1)', col2: 'US / EU', col3: 'Compliant' },
        { col1: 'Subprocessor Notice', col2: '15 days', col3: 'Below 30d standard', highlight: true },
        { col1: 'Audit Rights (§9.1)', col2: 'Annual SOC2', col3: 'Compliant' },
      ],
    },
    deliverables: [
      { title: 'Clause deviation matrix', description: 'Side-by-side comparison of vendor language vs. your standard position.' },
      { title: 'Subprocessor & transfer log', description: 'Clean extraction of regions, subprocessors, and retention periods.' },
      { title: 'Negotiation summary', description: 'Plain-language summary of key asks for business stakeholders.' },
    ],
    reviewChecklist: [
      'Always verify quoted clause text and section numbers directly in the source contract.',
      'Have qualified legal counsel review and approve all final redlines.',
      'Confirm statutory deadlines and jurisdiction-specific requirements.',
    ],
    examplePrompts: [
      'Compare this vendor MSA against our fallback playbook and produce an issue table citing exact section numbers.',
      'Extract all data retention periods, breach notification windows, and subprocessor clauses from these 3 DPAs.',
    ],
    relatedSlugs: ['sourced-research-and-briefs', 'operations-and-procurement', 'finance-and-accounting'],
  },
  {
    slug: 'product-and-engineering-ops',
    title: 'Product & engineering ops',
    menuTitle: 'Product & eng ops',
    category: 'role',
    categoryLabel: 'Team & role',
    iconName: 'Layers',
    tagline: 'Synthesize user feedback, release notes, and technical specs into action.',
    heroDescription:
      'Product and engineering ops sit at the intersection of customer feedback, sprint logs, and release communication. CactusClaw turns raw support exports, PR changelogs, and research notes into structured specs and release summaries.',
    summary: 'Turn feedback logs, sprint exports, and changelogs into structured specs and release notes.',
    stats: [
      { label: 'Synthesis', value: 'Feedback -> Spec', detail: 'Clusters themes with customer quotes' },
      { label: 'Releases', value: 'Changelog ready', detail: 'Turns technical PRs into user notes' },
      { label: 'Alignment', value: 'PRD drafts', detail: 'Consistent scope, metrics & edge cases' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Gather feedback & logs',
        description: 'Drop in support ticket exports, user interview notes, or sprint issue lists.',
        artifact: 'feedback_q4.csv, release_prs.md',
      },
      {
        step: '02',
        title: 'Cluster & prioritize',
        description: 'CactusClaw groups recurring requests by frequency, segment, and severity.',
        artifact: 'Top 5 friction themes ranked',
      },
      {
        step: '03',
        title: 'Draft spec or changelog',
        description: 'Generate a clean PRD outline or customer-facing release notes with clear headings.',
        artifact: 'Release_Notes_v2.4.md',
      },
      {
        step: '04',
        title: 'Verify & ship',
        description: 'Confirm technical accuracy with engineering leads and publish.',
        artifact: 'Spec & release pack ready',
      },
    ],
    animatedPreview: {
      prompt: 'Cluster these 250 support tickets by theme, count frequency, and draft a Q1 product priority brief.',
      files: ['support_tickets_q4.csv', 'enterprise_requests.md'],
      steps: [
        'Tagging 250 tickets across 6 product areas',
        'Counting frequency & enterprise impact',
        'Drafting Q1 priority brief with quotes',
      ],
      outputTitle: 'Q1_Feedback_Synthesis.md',
      outputBadge: '250 tickets',
      columns: ['Theme', 'Mentions', 'Impact'],
      rows: [
        { col1: 'Bulk CSV Export', col2: '64 tickets', col3: 'High (Enterprise)', highlight: true },
        { col1: 'SSO Role Mapping', col2: '41 tickets', col3: 'High (Security)' },
        { col1: 'Scheduled Digests', col2: '33 tickets', col3: 'Medium' },
        { col1: 'Keyboard Shortcuts', col2: '19 tickets', col3: 'Low / Quick win' },
      ],
    },
    deliverables: [
      { title: 'Feedback synthesis brief', description: 'Quantified themes backed by verbatim customer quotes.' },
      { title: 'PRD & RFC starter', description: 'Problem statement, goals, non-goals, and open questions.' },
      { title: 'Customer release notes', description: 'Clear, jargon-free changelog grouped by New, Improved, and Fixed.' },
    ],
    reviewChecklist: [
      'Spot-check ticket counts and customer quotes against the raw export.',
      'Confirm feature flags, rollout dates, and breaking changes with engineering.',
      'Ensure internal issue IDs are stripped from public release notes.',
    ],
    examplePrompts: [
      'Group these 200 feature requests by theme, count each theme, and include 2 representative quotes per group.',
      'Turn these merged PR titles into clear customer-facing release notes.',
    ],
    relatedSlugs: ['sourced-research-and-briefs', 'project-delivery-and-pmo', 'document-drafting-and-notes'],
  },
  {
    slug: 'founders-and-executives',
    title: 'Founders & executives',
    menuTitle: 'Founders & executives',
    category: 'role',
    categoryLabel: 'Team & role',
    iconName: 'Compass',
    tagline: 'Prepare board packets, investor updates, and strategic memos faster.',
    heroDescription:
      'Founders and executives need to synthesize finance, sales, product, and people updates into one coherent narrative. CactusClaw brings your departmental files together into crisp board decks and investor updates you can review in minutes.',
    summary: 'Synthesize finance, pipeline, and product updates into board packets and investor memos.',
    stats: [
      { label: 'Synthesis', value: 'Cross-functional', detail: 'Finance, GTM & product in one view' },
      { label: 'Output', value: 'Board-ready', detail: 'Memos, decks & KPI summary tables' },
      { label: 'Control', value: 'Your voice', detail: 'Matches your prior update style' },
    ],
    workflowSteps: [
      {
        step: '01',
        title: 'Drop in team updates',
        description: 'Place finance BvA, sales pipeline export, and product roadmap notes in one folder.',
        artifact: 'bva_q4.xlsx, pipeline.csv, roadmap.md',
      },
      {
        step: '02',
        title: 'Build KPI & narrative rollup',
        description: 'CactusClaw extracts ARR, burn, runway, pipeline coverage, and top wins/misses.',
        artifact: 'Board KPI table compiled',
      },
      {
        step: '03',
        title: 'Verify every headline number',
        description: 'Check ARR, cash, and headcount figures directly against finance’s source sheet.',
        artifact: 'Headline metrics verified',
      },
      {
        step: '04',
        title: 'Send board packet',
        description: 'Export the board memo and deck ahead of the meeting with zero late-night formatting.',
        artifact: 'Q4_Board_Update.pptx',
      },
    ],
    animatedPreview: {
      prompt: 'Compile our Q4 board KPI table and 1-page investor update from finance, pipeline, and product notes.',
      files: ['q4_finance_bva.xlsx', 'crm_pipeline.csv', 'product_wins.md'],
      steps: [
        'Extracting ARR, net burn & runway metrics',
        'Summarizing Q4 wins, misses & Q1 focus',
        'Formatting investor update & board table',
      ],
      outputTitle: 'Q4_Investor_Update.md',
      outputBadge: 'Board ready',
      columns: ['Headline KPI', 'Q4 Actual', 'QoQ'],
      rows: [
        { col1: 'Ending ARR', col2: '$4.82M', col3: '+18.4% QoQ', highlight: true },
        { col1: 'Net Dollar Retention', col2: '116%', col3: '+3 pts' },
        { col1: 'Monthly Net Burn', col2: '$84k', col3: '-12% Improved' },
        { col1: 'Cash Runway', col2: '26 months', col3: 'Healthy' },
      ],
    },
    deliverables: [
      { title: 'Investor update memo', description: 'Highlights, lowlights, KPI table, and specific asks.' },
      { title: 'Board slide deck', description: 'Structured 10–12 slide deck covering financials, GTM, and roadmap.' },
      { title: 'All-hands talking points', description: 'Clear company-wide narrative aligned with board priorities.' },
    ],
    reviewChecklist: [
      'Sign off on ARR, cash balance, and burn figures with your finance lead.',
      'Confirm forward-looking hiring or revenue targets before sending to investors.',
      'Check confidentiality of customer logos or deal specifics.',
    ],
    examplePrompts: [
      'Using our last investor update for tone, draft the Q4 update from these finance, sales, and product files.',
      'Turn this board memo into a 10-slide presentation with a KPI summary slide.',
    ],
    relatedSlugs: ['finance-and-accounting', 'presentations-and-decks', 'sourced-research-and-briefs'],
  },
];

export const WORKFLOW_USE_CASES = USE_CASES.filter((u) => u.category === 'workflow');
export const ROLE_USE_CASES = USE_CASES.filter((u) => u.category === 'role');

export function getUseCaseBySlug(slug: string): UseCaseItem | undefined {
  return USE_CASES.find((u) => u.slug === slug);
}

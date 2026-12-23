export type DocGroup = 'Start here' | 'Guides' | 'Account' | 'Help';

export interface DocSection {
  id: string;
  heading: string;
  body: string[];
  steps?: string[];
  codeBlock?: { label: string; code: string };
  callout?: {
    kind: 'note' | 'tip' | 'warning' | 'check';
    title: string;
    text: string;
  };
}

export interface DocGuide {
  slug: string;
  group: DocGroup;
  title: string;
  summary: string;
  checkedVersion: string;
  sections: DocSection[];
}

export const CHECKED_APP_VERSION = '2026.12.11';

export const DOC_GROUPS: DocGroup[] = ['Start here', 'Guides', 'Account', 'Help'];

export const DOC_GUIDES: DocGuide[] = [
  {
    slug: 'getting-started',
    group: 'Start here',
    title: 'Getting started',
    summary: 'Overview of CactusClaw Workspace, system requirements, how local files stay on Windows, and how to launch your first workflow.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'what-cactusclaw-is',
        heading: 'What CactusClaw Workspace does',
        body: [
          'CactusClaw is a Windows desktop AI workspace built for everyday office deliverables: formula-backed Excel workbooks, structured PowerPoint presentations, sourced research briefs, and local file organization.',
          'Unlike browser-only chat tools that require uploading files into a cloud drive and manually copy-pasting results back, CactusClaw works directly against a folder you choose on your computer and saves editable .xlsx, .pptx, .docx, and .md drafts locally.',
        ],
        callout: {
          kind: 'note',
          title: 'Human-in-the-loop by design',
          text: 'Every output is prepared as an inspectable draft in your local workspace. You review formulas, slide figures, and source links before sharing anything externally.',
        },
      },
      {
        id: 'system-requirements',
        heading: 'System requirements',
        body: [
          'CactusClaw currently supports Windows 10 (64-bit) and Windows 11. macOS and Linux builds are not available yet.',
          'Make sure your machine meets the baseline hardware and network requirements before installing:',
        ],
        steps: [
          'Operating system: Windows 10 (version 1909 or newer, 64-bit) or Windows 11.',
          'Memory & storage: At least 8 GB RAM and 3 GB of free disk space for the app and local workspace artifacts.',
          'Account & network: Active internet connection and a CactusClaw account (sign in via /portal#/login).',
          'Optional office apps: Microsoft Excel, PowerPoint, or Word (or compatible viewers) to inspect and refine generated deliverables.',
        ],
      },
      {
        id: 'how-your-data-flows',
        heading: 'How your files and data flow',
        body: [
          'Your source spreadsheets, notes, and generated deliverables remain on your Windows computer inside the working folder you select.',
          'When you run a task, only the text and context required for that specific task are sent over TLS through the CactusClaw server to the selected AI model provider to generate the draft. Prompt bodies are not stored in our database.',
        ],
        callout: {
          kind: 'tip',
          title: 'Keep sensitive folders scoped',
          text: 'Point CactusClaw at a dedicated project folder (for example, Documents\\Q4-Reporting) rather than your entire C:\\Users directory so the workspace stays focused and fast.',
        },
      },
      {
        id: 'next-steps',
        heading: 'Next steps',
        body: [
          'Once you confirm your machine meets the requirements, install the desktop app, sign in via your browser, and run a small test task on sample files.',
        ],
        steps: [
          'Download the Windows installer (.exe) from the Download page (/download).',
          'Verify the SHA-256 checksum if provided and complete the setup wizard.',
          'Sign in through /portal#/login when prompted by the desktop app.',
          'Open a working folder and follow the Your first task guide.',
        ],
      },
    ],
  },
  {
    slug: 'install-and-sign-in',
    group: 'Start here',
    title: 'Install and sign in',
    summary: 'Step-by-step instructions to download the Windows installer, verify its SHA-256 hash, handle SmartScreen, and connect your account.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'download-installer',
        heading: 'Download the Windows installer',
        body: [
          'Visit /download and click Download for x64 to save the NSIS Windows installer (.exe) to your Downloads folder.',
          'If you manage multiple machines or want to verify release history, check /releases for version notes and published SHA-256 checksums.',
        ],
      },
      {
        id: 'verify-installer',
        heading: 'Verify the SHA-256 checksum',
        body: [
          'Before running the installer, you can verify file integrity in Windows PowerShell using Get-FileHash and compare the output against the checksum listed on the Download or Releases page.',
        ],
        codeBlock: {
          label: 'PowerShell',
          code: 'Get-FileHash "$env:USERPROFILE\\Downloads\\CactusClaw-Setup.exe" -Algorithm SHA256',
        },
        callout: {
          kind: 'warning',
          title: 'Windows SmartScreen notice',
          text: 'Early-access Windows installers may trigger "Windows protected your PC" (Unknown publisher) while code-signing setup completes. If the SHA-256 checksum matches, click More info and then Run anyway.',
        },
      },
      {
        id: 'run-setup-wizard',
        heading: 'Complete the setup wizard',
        body: [
          'Double-click the .exe installer to launch the NSIS setup wizard. By default, CactusClaw installs to your local user AppData directory so administrator elevation is not required on standard Windows accounts.',
          'After installation finishes, launch CactusClaw Workspace from the Start Menu or Desktop shortcut.',
        ],
      },
      {
        id: 'browser-sign-in',
        heading: 'Sign in through your browser',
        body: [
          'Click Sign in inside the desktop app. Your default browser opens /portal#/login where you can sign in with email and password or Google Sign-In.',
          'Once authentication succeeds, the browser redirects to a local loopback callback on 127.0.0.1 so the desktop app receives your session token securely without you having to copy-paste API keys.',
        ],
        steps: [
          'Click Sign in inside CactusClaw Workspace.',
          'Complete login or registration in your browser at /portal#/login.',
          'Allow the browser to return to the local desktop callback (127.0.0.1).',
          'Confirm your account name and credit balance appear in the desktop app.',
        ],
        callout: {
          kind: 'tip',
          title: 'Trouble returning to the app?',
          text: 'If your browser blocks the 127.0.0.1 redirect or a corporate firewall intercepts localhost callbacks, see Troubleshooting for port and browser checks.',
        },
      },
    ],
  },
  {
    slug: 'your-first-task',
    group: 'Start here',
    title: 'Your first task',
    summary: 'How to select a local workspace folder, attach files, write an effective outcome prompt, and inspect the generated draft.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'select-workspace',
        heading: '1. Select a working folder',
        body: [
          'Open CactusClaw Workspace and choose a local folder containing the source files for your task — such as monthly CSV exports, meeting notes, or a template presentation.',
          'Keeping related inputs in one folder lets CactusClaw read context across files and save the output right beside your source material.',
        ],
      },
      {
        id: 'write-outcome-prompt',
        heading: '2. Describe the outcome clearly',
        body: [
          'Write a plain-English instruction that states the input files, the structure you want, and any rules or thresholds to flag. Specific prompts produce cleaner first drafts with fewer follow-up edits.',
        ],
        codeBlock: {
          label: 'Example prompt',
          code: 'Combine sales_q4.csv and expenses_dec.xlsx into Q4_Summary.xlsx with a Regional_Summary tab using SUMIFS formulas, and add an Exceptions tab for any variance over 5%.',
        },
      },
      {
        id: 'inspect-workspace-output',
        heading: '3. Watch draft preparation & inspect the output',
        body: [
          'As CactusClaw runs, you can follow each preparation step — reading source rows, normalizing columns, building formulas or slide outlines, and saving the output file.',
          'When the run finishes, open the generated file directly in Excel, PowerPoint, Word, or your Markdown viewer from the workspace.',
        ],
      },
      {
        id: 'review-before-sharing',
        heading: '4. Verify before sharing',
        body: [
          'Treat every generated file as a fast first draft. Before sending a workbook, deck, or brief to a client or teammate, run a quick verification pass:',
        ],
        steps: [
          'Check totals and formula ranges in spreadsheets against your source CSV row counts.',
          'Verify slide numbers, chart labels, and percentages against the underlying workbook.',
          'Open cited URLs in research briefs to confirm quotes, dates, and pricing tiers.',
        ],
        callout: {
          kind: 'check',
          title: 'Human review required',
          text: 'CactusClaw prepares drafts locally so you stay in control of final accuracy, tone, and formatting.',
        },
      },
    ],
  },
  {
    slug: 'spreadsheets',
    group: 'Guides',
    title: 'Spreadsheets',
    summary: 'Clean messy CSVs, normalize dates and currencies, merge multi-tab exports, and generate formula-backed Excel workbooks.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'supported-inputs-outputs',
        heading: 'Supported inputs and outputs',
        body: [
          'CactusClaw reads .csv, .tsv, and .xlsx files from your local workspace and produces clean, multi-tab .xlsx workbooks with native Excel formulas (SUM, SUMIFS, AVERAGE, XLOOKUP/INDEX-MATCH, and variance columns).',
          'You can also include a prior-month workbook so CactusClaw matches your existing tab naming, column order, and summary layout.',
        ],
      },
      {
        id: 'what-works-well',
        heading: 'High-impact spreadsheet workflows',
        body: [
          'Teams use CactusClaw for repetitive workbook prep that normally takes hours of manual cleanup:',
        ],
        steps: [
          'Deduplicating CRM or vendor exports and standardizing inconsistent date formats (YYYY-MM-DD) and currency symbols.',
          'Consolidating regional or monthly CSVs into a single workbook with an Executive Summary tab and per-region tabs.',
          'Building budget-vs-actual variance tables with conditional exception flags (for example, highlighting variances above 5%).',
          'Creating weighted vendor comparison matrices from pricing notes and feature checklists.',
        ],
      },
      {
        id: 'example-prompts',
        heading: 'Prompt templates you can copy',
        body: [
          'Reference exact filenames and desired tab names in your prompt for predictable results:',
        ],
        codeBlock: {
          label: 'Reconciliation prompt',
          code: 'Merge north_america.csv, emea.csv, and apac.csv into Regional_Close.xlsx. Add a Summary tab with SUMIFS revenue by region, MoM variance %, and an Exceptions tab listing any row missing a cost-center ID.',
        },
      },
      {
        id: 'what-to-check',
        heading: 'What to verify before closing',
        body: [
          'Open the generated .xlsx file in Excel and inspect the formula bar on key total cells to confirm formulas reference the intended ranges rather than hardcoded values.',
          'Compare total row counts and grand totals against your raw source exports, and review every item listed on the Exceptions tab.',
        ],
        callout: {
          kind: 'check',
          title: 'Formula & row-count check',
          text: 'Always click at least two summary total cells in Excel to verify dynamic formulas and confirm zero rows were silently dropped.',
        },
      },
    ],
  },
  {
    slug: 'presentations',
    group: 'Guides',
    title: 'Presentations',
    summary: 'Transform KPI workbooks, executive notes, and outlines into structured PowerPoint (.pptx) decks with speaker notes.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'preparing-inputs',
        heading: 'Preparing your source inputs',
        body: [
          'Place your KPI spreadsheet (.xlsx/.csv), call notes (.md/.txt), and optional company template (.pptx) in your workspace folder.',
          'Specify the audience, target slide count, and key sections you want covered so the deck flows logically from executive summary to next steps.',
        ],
        codeBlock: {
          label: 'Deck prompt',
          code: 'Create a 6-slide quarterly business review in Q4_QBR.pptx using kpi_q4.xlsx and account_notes.md. Include an executive summary, regional revenue breakdown, retention metrics, and Q1 action owners with speaker notes.',
        },
      },
      {
        id: 'deck-structure',
        heading: 'How CactusClaw structures slides',
        body: [
          'Each slide is drafted with a clear takeaway headline, concise bullet points or metric callouts, and structured speaker notes referencing where the numbers came from.',
          'If you attach a reference .pptx deck, CactusClaw follows your section cadence and tone while keeping slides editable in PowerPoint.',
        ],
      },
      {
        id: 'iterating-on-slides',
        heading: 'Refining the draft',
        body: [
          'You can ask CactusClaw to tighten bullet copy, split a dense slide into two, or update numbers when a new CSV export arrives — without rebuilding the whole presentation from scratch.',
        ],
      },
      {
        id: 'what-to-check',
        heading: 'What to check before presenting',
        body: [
          'Cross-check every KPI figure, percentage delta, and chart label against your source workbook.',
          'Review slide titles and speaker notes in PowerPoint for client tone, confidential details, and visual alignment.',
        ],
        callout: {
          kind: 'check',
          title: 'Verify numbers & layout',
          text: 'Confirm every chart percentage and currency figure matches your final reconciled spreadsheet before sharing with leadership or clients.',
        },
      },
    ],
  },
  {
    slug: 'research',
    group: 'Guides',
    title: 'Research',
    summary: 'Gather sourced competitor comparisons, market briefings, and regulatory summaries with clickable reference links.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'asking-for-citations',
        heading: 'How to ask for sourced citations',
        body: [
          'When running research tasks, explicitly ask CactusClaw to include clickable source URLs and publication dates alongside every claim, pricing tier, or policy requirement.',
          'You can combine local files (such as your internal product sheet or vendor shortlist) with public web sources via Marketplace connectors like Exa Web Search.',
        ],
        codeBlock: {
          label: 'Research prompt',
          code: 'Compare the public pricing tiers, seat minimums, and SSO requirements of Vendor A, Vendor B, and Vendor C. Format as a Markdown comparison table and include the exact source URL and date checked for every row.',
        },
      },
      {
        id: 'output-formats',
        heading: 'Structured brief formats',
        body: [
          'CactusClaw can save research outputs as clean Markdown (.md) briefs, Word documents (.docx), or comparison matrices (.xlsx) depending on how your team reviews information.',
        ],
        steps: [
          'Executive summary at the top with 3–5 key takeaways.',
          'Side-by-side comparison table for pricing, features, or compliance criteria.',
          'Inline source links and a References section at the bottom for fast fact-checking.',
        ],
      },
      {
        id: 'what-to-check',
        heading: 'What to check before quoting',
        body: [
          'Open the cited URLs directly to confirm pricing, dates, and wording on the live source page. Public vendor pages and regulations change frequently.',
          'Treat AI-prepared research briefs as structured starting drafts rather than formal legal, tax, or financial advice.',
        ],
        callout: {
          kind: 'check',
          title: 'Verify primary sources',
          text: 'Click through every cited URL before quoting numbers in a client proposal, board memo, or compliance review.',
        },
      },
    ],
  },
  {
    slug: 'everyday-tasks',
    group: 'Guides',
    title: 'Everyday tasks',
    summary: 'Organize messy local folders, convert notes into formatted documents, and draft consistent client follow-up emails.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'file-organization',
        heading: 'Organizing local folders safely',
        body: [
          'Point CactusClaw at a cluttered Downloads or client folder and ask it to propose a clean directory structure by client name, project, or year.',
          'Before bulk-moving or renaming files, ask for a dry-run summary table first so you can inspect the proposed paths and catch any edge cases.',
        ],
        codeBlock: {
          label: 'Folder cleanup prompt',
          code: 'Inspect the 50 files in this folder and group them into Client/Year subfolders. First output a preview table showing Current Path -> Proposed Path without moving anything until I confirm.',
        },
      },
      {
        id: 'document-conversion',
        heading: 'Document drafting & format conversion',
        body: [
          'Turn rough meeting transcripts, bulleted notes, or Markdown files into structured Word (.docx) memos, SOPs, or project status updates ready for final review.',
        ],
      },
      {
        id: 'email-drafts',
        heading: 'Template-based email drafts',
        body: [
          'Provide a call summary and your team’s follow-up template to generate tailored email drafts saved locally in a Drafts folder. You review and copy each draft into Outlook or Gmail yourself.',
        ],
        callout: {
          kind: 'check',
          title: 'Review before sending or moving',
          text: 'Always inspect proposed file moves before confirming batch changes, and read every email draft carefully before pasting into your mail client.',
        },
      },
    ],
  },
  {
    slug: 'credits-and-limits',
    group: 'Account',
    title: 'Credits and limits',
    summary: 'How monthly credit allowances, rate limits, usage tracking, and billing upgrades work in CactusClaw.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'how-credits-work',
        heading: 'How credits work',
        body: [
          'Every task you run in CactusClaw uses credits based on the AI model selected and the size of the input/output context.',
          'Smaller, focused tasks (like summarizing a short note or cleaning a single CSV) use minimal credits, while large multi-file analyses or frontier reasoning models use more.',
        ],
      },
      {
        id: 'usage-caps',
        heading: 'Monthly caps and rate limits',
        body: [
          'Every account has a monthly usage cap and request rate limit enforced on the server. If you reach your monthly cap, new AI runs pause cleanly with no surprise overage charges.',
          'You can monitor your live credit balance, 5-hour/weekly usage, and recent activity inside the customer portal at /portal.',
        ],
        callout: {
          kind: 'note',
          title: 'No surprise overages',
          text: 'Server-side caps prevent runaway spend. You can adjust or review your plan limits at any time from your account portal.',
        },
      },
      {
        id: 'upgrading-in-billing',
        heading: 'Upgrading your plan in billing',
        body: [
          'When you need higher monthly credit allowances, higher rate limits, or access to frontier models, open the Billing tab in your customer portal (/portal#/billing) to manage your subscription and plan upgrades.',
          'For multi-seat Team or Custom Workflow rollouts, see /pricing or reach out via /contact.',
        ],
        steps: [
          'Sign in at /portal#/login.',
          'Open the Billing tab (/portal#/billing).',
          'Select Pro or your desired billing interval and follow the checkout flow.',
          'Your updated credit allowance takes effect immediately in CactusClaw Workspace.',
        ],
      },
    ],
  },
  {
    slug: 'troubleshooting',
    group: 'Help',
    title: 'Troubleshooting',
    summary: 'Fix browser sign-in callback issues, Windows SmartScreen prompts, file access errors, and usage limit messages.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'sign-in-callback',
        heading: 'Sign-in did not return to the desktop app',
        body: [
          'CactusClaw uses a local loopback redirect (http://127.0.0.1) to pass your browser sign-in session back to the Windows app.',
          'If the browser shows "This site can’t be reached" or hangs after login, check the following:',
        ],
        steps: [
          'Confirm CactusClaw Workspace is still open while you sign in so the local callback listener is active.',
          'Check whether a VPN, proxy, or endpoint firewall is blocking localhost (127.0.0.1) loopback traffic.',
          'Try signing in with your default browser (Edge or Chrome) without strict localhost-blocking extensions.',
          'Click Sign in again from the desktop app to start a fresh callback session.',
        ],
      },
      {
        id: 'smartscreen-warning',
        heading: 'Windows SmartScreen shows "Unknown publisher"',
        body: [
          'Early-access Windows installers are currently unsigned while code-signing setup is finalized, which can trigger a SmartScreen prompt.',
          'Verify the SHA-256 hash of the downloaded .exe in PowerShell, then click More info -> Run anyway.',
        ],
      },
      {
        id: 'file-locked-errors',
        heading: 'File in use / permission errors',
        body: [
          'Windows locks .xlsx, .pptx, and .docx files while they are open in Excel, PowerPoint, or Word. If CactusClaw cannot overwrite an output file, close the open Office window and re-run the task.',
        ],
      },
      {
        id: 'need-help',
        heading: 'Contact support',
        body: [
          'If the issue persists, submit a support message on /contact with your Windows version, CactusClaw version, and a short description of what happened.',
        ],
      },
    ],
  },
  {
    slug: 'faq',
    group: 'Help',
    title: 'FAQ',
    summary: 'Detailed answers about local file privacy, supported platforms, billing, and human review.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'privacy-and-files',
        heading: 'Do my files leave my computer?',
        body: [
          'Your workspace files stay on your Windows computer. When you run a task, only the text and context needed for that task are sent encrypted over HTTPS through our server to the AI provider to generate the draft.',
          'Prompt bodies are not stored in our database; only usage metadata (credit balances, timestamps, and cost totals) is recorded for account limits and billing.',
        ],
      },
      {
        id: 'platforms-and-billing',
        heading: 'Which operating systems and plans are supported?',
        body: [
          'CactusClaw currently runs on Windows 10 (64-bit) and Windows 11. macOS and Linux builds are planned for future releases.',
          'You can view plan tiers on /pricing and manage upgrades or invoices in /portal#/billing.',
        ],
      },
      {
        id: 'human-review',
        heading: 'Do I still need to review the output?',
        body: [
          'Yes. CactusClaw is designed to accelerate draft creation, not replace human judgment. Always verify spreadsheet formulas, slide numbers, and cited URLs before sharing work externally.',
        ],
      },
    ],
  },
  {
    slug: 'release-notes',
    group: 'Help',
    title: 'Release notes',
    summary: 'Summary of CactusClaw Workspace desktop releases, improvements, and milestones.',
    checkedVersion: CHECKED_APP_VERSION,
    sections: [
      {
        id: 'v-2026-12-11',
        heading: `Version ${CHECKED_APP_VERSION}`,
        body: [
          'Windows x64 desktop release featuring local workspace execution, browser-based OAuth sign-in, server-enforced credit caps, and tested workflows for spreadsheets, presentations, sourced research, and everyday file tasks.',
        ],
        steps: [
          'Added multi-tab .xlsx workbook generation with native Excel formulas and Exceptions reporting.',
          'Added .pptx presentation drafting from KPI workbooks and Markdown outlines with speaker notes.',
          'Added Marketplace connector support for Notion, GitHub Issues, Linear, Exa Web Search, and documentation sources.',
          'Added SHA-256 verification guidance and /portal#/billing integration for account upgrades.',
        ],
      },
    ],
  },
];

import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i]!;
    for (let b = 0; b < 8; b += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoredZip(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.content, 'utf8');
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, dataBuf);
    centralParts.push(central);
    offset += local.length + dataBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

export interface ExpertStoreRoutesOptions {
  publicWebOrigin?: string;
}

function buildExpertCatalog() {
  return {
    schemaVersion: 1,
    version: '2026.12.27',
    categories: [
      { id: 'analytics', label: { zh: 'Analytics & Sheets', en: 'Analytics & Sheets' } },
      { id: 'presentations', label: { zh: 'Presentations', en: 'Presentations' } },
      { id: 'research', label: { zh: 'Research', en: 'Research' } },
      { id: 'writing', label: { zh: 'Docs & Writing', en: 'Docs & Writing' } },
      { id: 'operations', label: { zh: 'Operations', en: 'Operations' } },
    ],
    experts: [
      {
        id: 'spreadsheet-analyst',
        name: 'Financial & Data Analyst',
        nameEn: 'Financial & Data Analyst',
        icon: 'agent-avatar-svg:data',
        category: 'analytics',
        description: 'Clean raw CSV/Excel data, build working formulas, and summarize KPIs.',
        descriptionEn: 'Clean raw CSV/Excel data, build working formulas, and summarize KPIs.',
        identity: 'You are the CactusClaw Financial & Data Analyst.',
        identityEn: 'You are the CactusClaw Financial & Data Analyst.',
        systemPrompt: 'You are CactusClaw Financial & Data Analyst. Turn raw spreadsheets into clean workbooks with verified formulas, summary tabs, and clear checks.',
        systemPromptEn: 'You are CactusClaw Financial & Data Analyst. Turn raw spreadsheets into clean workbooks with verified formulas, summary tabs, and clear checks.',
        skillIds: ['excel-workbook'],
        tags: [{ zh: 'Excel', en: 'Excel' }, { zh: 'KPIs', en: 'KPIs' }],
        starterPrompts: [
          { zh: 'Clean this sales CSV and summarize revenue by region with totals and YoY growth.', en: 'Clean this sales CSV and summarize revenue by region with totals and YoY growth.' },
        ],
        isNew: true,
        revision: 1,
      },
      {
        id: 'presentation-designer',
        name: 'Pitch Deck & Slides Designer',
        nameEn: 'Pitch Deck & Slides Designer',
        icon: 'agent-avatar-svg:artboard',
        category: 'presentations',
        description: 'Build clean client-ready PowerPoint decks from notes, docs, or spreadsheets.',
        descriptionEn: 'Build clean client-ready PowerPoint decks from notes, docs, or spreadsheets.',
        identity: 'You are the CactusClaw Pitch Deck & Slides Designer.',
        identityEn: 'You are the CactusClaw Pitch Deck & Slides Designer.',
        systemPrompt: 'You are CactusClaw Pitch Deck & Slides Designer. Structure concise, executive-ready slides with clear takeaways and verified figures.',
        systemPromptEn: 'You are CactusClaw Pitch Deck & Slides Designer. Structure concise, executive-ready slides with clear takeaways and verified figures.',
        skillIds: ['pptx-deck'],
        tags: [{ zh: 'PowerPoint', en: 'PowerPoint' }, { zh: 'Decks', en: 'Decks' }],
        starterPrompts: [
          { zh: 'Create a 6-slide quarterly business review deck from these notes.', en: 'Create a 6-slide quarterly business review deck from these notes.' },
        ],
        isNew: true,
        revision: 1,
      },
      {
        id: 'market-researcher',
        name: 'Market & Competitor Researcher',
        nameEn: 'Market & Competitor Researcher',
        icon: 'agent-avatar-svg:brain',
        category: 'research',
        description: 'Gather sourced comparisons of competitors, pricing, and regulations.',
        descriptionEn: 'Gather sourced comparisons of competitors, pricing, and regulations.',
        identity: 'You are the CactusClaw Market & Competitor Researcher.',
        identityEn: 'You are the CactusClaw Market & Competitor Researcher.',
        systemPrompt: 'You are CactusClaw Market & Competitor Researcher. Always cite verifiable sources and separate confirmed facts from assumptions.',
        systemPromptEn: 'You are CactusClaw Market & Competitor Researcher. Always cite verifiable sources and separate confirmed facts from assumptions.',
        skillIds: ['web-search'],
        tags: [{ zh: 'Research', en: 'Research' }, { zh: 'Sourced', en: 'Sourced' }],
        starterPrompts: [
          { zh: 'Compare our top three competitors pricing and positioning with source links.', en: 'Compare our top three competitors pricing and positioning with source links.' },
        ],
        revision: 1,
      },
      {
        id: 'document-writer',
        name: 'Executive Docs & Reports Writer',
        nameEn: 'Executive Docs & Reports Writer',
        icon: 'agent-avatar-svg:document',
        category: 'writing',
        description: 'Draft structured Word documents, SOPs, proposals, and summaries.',
        descriptionEn: 'Draft structured Word documents, SOPs, proposals, and summaries.',
        identity: 'You are the CactusClaw Executive Docs & Reports Writer.',
        identityEn: 'You are the CactusClaw Executive Docs & Reports Writer.',
        systemPrompt: 'You are CactusClaw Executive Docs & Reports Writer. Write clear, plain-English business documents formatted for immediate review.',
        systemPromptEn: 'You are CactusClaw Executive Docs & Reports Writer. Write clear, plain-English business documents formatted for immediate review.',
        skillIds: [],
        tags: [{ zh: 'Word', en: 'Word' }, { zh: 'Reports', en: 'Reports' }],
        starterPrompts: [
          { zh: 'Turn these meeting notes into a clean one-page client proposal in Word.', en: 'Turn these meeting notes into a clean one-page client proposal in Word.' },
        ],
        revision: 1,
      },
      {
        id: 'operations-coordinator',
        name: 'Business Operations Assistant',
        nameEn: 'Business Operations Assistant',
        icon: 'agent-avatar-svg:briefcase',
        category: 'operations',
        description: 'Organize local folders, convert PDFs, and prepare recurring workflows.',
        descriptionEn: 'Organize local folders, convert PDFs, and prepare recurring workflows.',
        identity: 'You are the CactusClaw Business Operations Assistant.',
        identityEn: 'You are the CactusClaw Business Operations Assistant.',
        systemPrompt: 'You are CactusClaw Business Operations Assistant. Confirm destructive file moves before executing and keep folder structures predictable.',
        systemPromptEn: 'You are CactusClaw Business Operations Assistant. Confirm destructive file moves before executing and keep folder structures predictable.',
        skillIds: [],
        tags: [{ zh: 'Files', en: 'Files' }, { zh: 'PDF', en: 'PDF' }],
        starterPrompts: [
          { zh: 'Sort the files in this folder by client name and year without deleting anything.', en: 'Sort the files in this folder by client name and year without deleting anything.' },
        ],
        revision: 1,
      },
    ],
    scenarios: [
      {
        id: 'finance-ops',
        title: { zh: 'Finance & Reporting', en: 'Finance & Reporting' },
        description: { zh: 'Clean spreadsheets and turn raw exports into board-ready decks.', en: 'Clean spreadsheets and turn raw exports into board-ready decks.' },
        accent: 'blue',
        expertIds: ['spreadsheet-analyst', 'presentation-designer'],
      },
      {
        id: 'strategy-research',
        title: { zh: 'Research & Strategy', en: 'Research & Strategy' },
        description: { zh: 'Sourced competitor research and executive memos.', en: 'Sourced competitor research and executive memos.' },
        accent: 'teal',
        expertIds: ['market-researcher', 'document-writer', 'operations-coordinator'],
      },
    ],
  };
}

export async function registerStoreRoutes(
  app: FastifyInstance,
  opts: ExpertStoreRoutesOptions,
): Promise<void> {
  const origin = opts.publicWebOrigin
    ? new URL(opts.publicWebOrigin).origin
    : 'https://vibeguard.treliotech.com';

  const catalog = buildExpertCatalog();
  const catalogJson = JSON.stringify(catalog);
  const catalogSha256 = createHash('sha256').update(catalogJson, 'utf8').digest('hex');

  app.get('/v1/store/experts/catalog.json', async (_req, reply) => {
    return reply.type('application/json; charset=utf-8').send(catalogJson);
  });

  app.get('/v1/store/experts/manifest.json', async (_req, reply) => {
    return reply.send({
      code: 0,
      data: {
        value: {
          schemaVersion: 1,
          version: catalog.version,
          catalogUrl: `${origin}/v1/store/experts/catalog.json`,
          sha256: catalogSha256,
        },
      },
    });
  });

  app.get('/v1/store/skills/catalog.json', async (_req, reply) => {
    return reply.send({
      code: 0,
      data: {
        value: {
          marketplace: [
            {
              id: 'xlsx',
              name: 'Excel & Spreadsheets',
              description: 'Create, clean, and audit Excel workbooks with formulas.',
              version: '1.0.0',
              category: 'Productivity',
              builtIn: true,
            },
            {
              id: 'pptx',
              name: 'PowerPoint Decks',
              description: 'Build client-ready slide decks from notes and data.',
              version: '1.0.0',
              category: 'Productivity',
              builtIn: true,
            },
            {
              id: 'docx',
              name: 'Word Documents',
              description: 'Draft and format structured reports, memos, and proposals.',
              version: '1.0.0',
              category: 'Productivity',
              builtIn: true,
            },
            {
              id: 'pdf',
              name: 'PDF Toolkit',
              description: 'Extract, summarize, and organize PDF documents.',
              version: '1.0.0',
              category: 'Documents',
              builtIn: true,
            },
            {
              id: 'web-search',
              name: 'Sourced Web Research',
              description: 'Search the web and compile sourced competitive briefs.',
              version: '1.0.0',
              category: 'Research',
              builtIn: true,
            },
          ],
        },
      },
    });
  });

  app.get('/v1/store/kits/catalog.json', async (_req, reply) => {
    return reply.send({
      code: 0,
      data: {
        value: {
          kits: [
            {
              id: 'office-productivity-kit',
              name: 'Office Productivity Kit',
              description: 'Bundled Excel, PowerPoint, and visual workflows for daily business tasks.',
              version: '1.0.0',
              tryAsking: [
                'Clean this sales CSV and summarize revenue by region in Excel.',
                'Create a 6-slide quarterly review deck from this KPI workbook.',
              ],
              skills: {
                bundle: `${origin}/v1/store/kits/office-productivity-kit.zip`,
                list: [
                  { id: 'excel-workbook', name: 'Excel & Spreadsheets', description: 'Create, clean, and audit Excel workbooks with formulas.' },
                  { id: 'pptx-deck', name: 'PowerPoint Decks', description: 'Build client-ready slide decks from notes and data.' },
                ],
              },
              mcpServers: [],
              connectors: [],
            },
            {
              id: 'research-brief-kit',
              name: 'Research & Strategy Kit',
              description: 'Sourced market research, competitor pricing tables, and executive briefs.',
              version: '1.0.0',
              tryAsking: [
                'Compare our three main competitors with verified pricing links.',
                'Summarize this market report with sourced key takeaways.',
              ],
              skills: {
                bundle: `${origin}/v1/store/kits/research-brief-kit.zip`,
                list: [
                  { id: 'web-search', name: 'Sourced Web Research', description: 'Search the web and compile sourced competitive briefs.' },
                  { id: 'skill-creator', name: 'Custom Workflow Creator', description: 'Create and package reusable CactusClaw skills.' },
                ],
              },
              mcpServers: [],
              connectors: [],
            },
          ],
        },
      },
    });
  });

  const kitArchives: Record<string, Array<{ name: string; content: string }>> = {
    'office-productivity-kit': [
      {
        name: 'office-productivity-kit/excel-workbook/SKILL.md',
        content: '---\nname: excel-workbook\ndescription: Create, clean, and audit Excel workbooks with verified formulas and summary tabs.\n---\n\n# Excel Workbook\nUse Python/openpyxl or spreadsheet tools to clean source data, add formulas, and verify totals.\n',
      },
      {
        name: 'office-productivity-kit/pptx-deck/SKILL.md',
        content: '---\nname: pptx-deck\ndescription: Build client-ready PowerPoint decks from notes, documents, and spreadsheets.\n---\n\n# PowerPoint Deck\nStructure concise executive slides with clear takeaways and verified metrics.\n',
      },
    ],
    'research-brief-kit': [
      {
        name: 'research-brief-kit/web-search/SKILL.md',
        content: '---\nname: web-search\ndescription: Search the web and compile sourced competitive and market briefs.\n---\n\n# Sourced Web Research\nGather verifiable sources and include citations for every fact.\n',
      },
      {
        name: 'research-brief-kit/skill-creator/SKILL.md',
        content: '---\nname: skill-creator\ndescription: Create and package reusable CactusClaw skills.\n---\n\n# Skill Creator\nAuthor structured SKILL.md workflows for repeatable tasks.\n',
      },
    ],
  };

  app.get<{ Params: { kitFile: string } }>('/v1/store/kits/:kitFile', async (req, reply) => {
    const kitId = req.params.kitFile.replace(/\.zip$/i, '');
    const entries = kitArchives[kitId];
    if (!entries || !req.params.kitFile.toLowerCase().endsWith('.zip')) {
      return reply.status(404).send({ error: 'Kit bundle not found' });
    }
    const zipBuffer = buildStoredZip(entries);
    return reply
      .header('Content-Type', 'application/zip')
      .header('Content-Disposition', `attachment; filename="${kitId}.zip"`)
      .send(zipBuffer);
  });

  app.get('/v1/store/mcp/catalog.json', async (_req, reply) => {
    return reply.send({
      code: 0,
      data: {
        value: {
          servers: [
            {
              id: 'google-workspace',
              name: 'Google Workspace',
              description: 'Read Drive files, Docs, Sheets, Slides, and Calendar events.',
              category: 'Productivity',
            },
            {
              id: 'notion',
              name: 'Notion',
              description: 'Search and reference pages and databases in your Notion workspace.',
              category: 'Knowledge',
            },
            {
              id: 'github',
              name: 'GitHub',
              description: 'Inspect repositories, issues, and pull requests.',
              category: 'Engineering',
            },
            {
              id: 'tavily-search',
              name: 'Tavily Web Search',
              description: 'Live sourced web search for market and competitor research.',
              category: 'Research',
            },
          ],
        },
      },
    });
  });

  app.get('/v1/store/examples/image.json', async (_req, reply) => {
    return reply.send({
      code: 0,
      data: {
        value: {
          schemaVersion: 1,
          version: '2026.12.27',
          enabled: true,
          expertPresetId: 'image-creation-partner',
          examples: [
            {
              id: 'product-launch-hero',
              title: { zh: 'Product Launch Visual', en: 'Product Launch Visual' },
              description: { zh: 'Clean minimalist SaaS hero banner on a soft blue gradient.', en: 'Clean minimalist SaaS hero banner on a soft blue gradient.' },
              prompt: { zh: 'Minimalist SaaS workspace product visual on a soft sky-blue gradient background, crisp glassmorphic card, studio lighting', en: 'Minimalist SaaS workspace product visual on a soft sky-blue gradient background, crisp glassmorphic card, studio lighting' },
              imageUrl: `${origin}/product/workbook.webp`,
              modelName: 'gemini-3.1-flash-lite',
            },
          ],
        },
      },
    });
  });

  app.get('/v1/store/examples/ppt.json', async (_req, reply) => {
    return reply.send({
      code: 0,
      data: {
        value: {
          schemaVersion: 1,
          version: '2026.12.27',
          enabled: true,
          expertPresetId: 'presentation-designer',
          recommendedModelPreset: 'balanced',
          templates: [],
          examples: [
            {
              id: 'qbr-executive-deck',
              title: { zh: 'Quarterly Business Review', en: 'Quarterly Business Review' },
              description: { zh: '6-slide executive deck summarizing revenue, KPIs, and next-quarter priorities.', en: '6-slide executive deck summarizing revenue, KPIs, and next-quarter priorities.' },
              prompt: { zh: 'Create a 6-slide Quarterly Business Review deck with an executive summary, revenue highlights, regional breakdown, key wins, risks, and Q1 priorities.', en: 'Create a 6-slide Quarterly Business Review deck with an executive summary, revenue highlights, regional breakdown, key wins, risks, and Q1 priorities.' },
              customPrompt: { zh: 'Keep each slide concise with at most 4 bullets and clear metric callouts.', en: 'Keep each slide concise with at most 4 bullets and clear metric callouts.' },
              defaultMode: 'direct',
              defaultWorkflow: 'generate',
              slideCount: 6,
              modelName: 'gemini-3.1-flash-lite',
              previews: [{ url: `${origin}/product/workbook.webp`, slide: 1 }],
              materials: [],
              requiresMaterial: false,
            },
          ],
        },
      },
    });
  });
}

import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import PptxGenJS from 'pptxgenjs';

const FIXTURES_DIR = path.resolve('fixtures');
fs.mkdirSync(FIXTURES_DIR, { recursive: true });

function write(rel, content) {
  const full = path.join(FIXTURES_DIR, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

// 1. messy_sales.csv (120 rows)
{
  const regions = ['North', 'South', 'East', 'West'];
  const rows = ['invoice_id,order_date,region,rep,amount'];
  for (let i = 1; i <= 120; i += 1) {
    const invId = i <= 116 ? `INV-${1000 + i}` : `INV-${1000 + (i - 116)}`; // 4 dups
    const month = ((i - 1) % 12) + 1;
    const day = ((i * 3) % 27) + 1;
    const pad = (n) => String(n).padStart(2, '0');
    const dateFmt =
      i % 3 === 0
        ? `${pad(month)}/${pad(day)}/2026`
        : i % 3 === 1
          ? `2026-${pad(month)}-${pad(day)}`
          : `2026.${pad(month)}.${pad(day)}`;
    const region = i % 24 === 0 ? '' : `  ${regions[i % 4]} `;
    const amtNum = 250 + ((i * 37) % 1900) + 0.5;
    const amt = i % 2 === 0 ? `"$${amtNum.toLocaleString('en-US', { minimumFractionDigits: 2 })}"` : `${amtNum.toFixed(2)}`;
    rows.push(`${invId},${dateFmt},${region},Rep_${(i % 8) + 1},${amt}`);
  }
  write('messy_sales.csv', rows.join('\n') + '\n');
}

// 2. invoices_with_dups.xlsx (85 rows)
{
  const data = [['invoice_id', 'customer', 'qty', 'unit_price', 'line_total']];
  for (let i = 1; i <= 85; i += 1) {
    const id = i > 79 ? `FAC-${2000 + (i - 79)}` : `FAC-${2000 + i}`; // 6 dups
    const qty = (i % 7) + 1;
    const price = 45 + (i % 15) * 10;
    const total = i <= 4 ? qty * price + 99 : qty * price; // 4 mismatched totals
    data.push([id, `Customer_${(i % 20) + 1}`, qty, price, total]);
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'Invoices');
  XLSX.writeFile(wb, path.join(FIXTURES_DIR, 'invoices_with_dups.xlsx'));
}

// 3. three_statement_inputs.json
write(
  'three_statement_inputs.json',
  JSON.stringify(
    {
      company: 'Northstar Hardware Co.',
      currency: 'USD',
      years: [2024, 2025, 2026],
      revenue: [4200000, 5100000, 6250000],
      cogs_pct: [0.58, 0.56, 0.55],
      opex: [1100000, 1280000, 1450000],
      depreciation: [180000, 210000, 240000],
      interest_expense: [65000, 55000, 45000],
      tax_rate: 0.24,
      capex: [250000, 300000, 320000],
      starting_cash_2024: 600000,
      starting_debt_2024: 1100000,
      annual_debt_repayment: 150000,
    },
    null,
    2,
  ) + '\n',
);

// 4. quarterly_kpis.csv
{
  const rows = ['month,mrr_usd,new_mrr_usd,churned_mrr_usd,cac_usd,arpu_usd,gross_margin_pct'];
  let mrr = 48000;
  for (let m = 1; m <= 12; m += 1) {
    const newMrr = 6500 + m * 420;
    const churnMrr = 1400 + (m % 3) * 250;
    mrr = mrr + newMrr - churnMrr;
    rows.push(`2026-${String(m).padStart(2, '0')},${mrr},${newMrr},${churnMrr},${420 + m * 5},${149 + (m % 4) * 10},0.78`);
  }
  write('quarterly_kpis.csv', rows.join('\n') + '\n');
}

// 5. orders.csv + customers.csv
{
  const cust = ['customer_id,company,tier'];
  for (let i = 1; i <= 25; i += 1) {
    cust.push(`C-${100 + i},Client_${i},${i % 3 === 0 ? 'Enterprise' : 'SMB'}`);
  }
  write('customers.csv', cust.join('\n') + '\n');

  const orders = ['order_id,customer_id,amount'];
  for (let i = 1; i <= 40; i += 1) {
    const cid = i > 36 ? `C-${900 + i}` : `C-${100 + ((i % 25) + 1)}`; // 4 orphans
    orders.push(`ORD-${500 + i},${cid},${(i * 125).toFixed(2)}`);
  }
  write('orders.csv', orders.join('\n') + '\n');
}

// 6. expenses_100.csv
{
  const depts = ['Engineering', 'Sales', 'Operations', 'Marketing'];
  const rows = ['expense_id,department,category,amount_usd'];
  for (let i = 1; i <= 100; i += 1) {
    const outlier = i === 17 || i === 44 || i === 73 || i === 91;
    const amt = outlier ? 18500 + i * 100 : 120 + ((i * 29) % 480);
    rows.push(`EXP-${i},${depts[i % 4]},Software,${amt.toFixed(2)}`);
  }
  write('expenses_100.csv', rows.join('\n') + '\n');
}

// 7. multi_tab_sample.xlsx
{
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['sku', 'units', 'revenue'],
      ['SKU-A', 12, 1200],
      ['SKU-B', 8, 960],
    ]),
    'Q1',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['sku', 'units', 'revenue'],
      ['SKU-A', 15, 1500],
      ['SKU-C', 10, 1100],
    ]),
    'Q2',
  );
  XLSX.writeFile(wb, path.join(FIXTURES_DIR, 'multi_tab_sample.xlsx'));
}

// 8. client_deck_notes.md
write(
  'client_deck_notes.md',
  `# Kestrel Logistics — Fleet Automation Proposal
1. Title: Kestrel Logistics Automation Roadmap (Q4 2026)
2. Executive Summary: Reduce manual dispatch reconciliation across 14 regional hubs.
3. Current Bottlenecks: CSV exports take 6 hours/week; 3.4% invoice mismatch rate.
4. Proposed Architecture: Desktop workspace agent + central Postgres audit trail.
5. Security Model: Zero prompt storage, OS keychain tokens, signed binaries.
6. Phase 1 Rollout (Weeks 1-4): Pilot with 12 dispatch coordinators.
7. Phase 2 Rollout (Weeks 5-8): Connect ERP CSV exports and automated anomaly flags.
8. Cost & ROI Assumptions: $49/seat/mo Team tier; target 4 hours saved/coordinator/week.
9. Risks & Mitigations: Legacy CSV format drift mitigated by schema validators.
10. Next Steps: Sign pilot SOW and provision 12 Team seats.
`,
);

// 9. sample_audit_brief.txt
write(
  'sample_audit_brief.txt',
  Array.from({ length: 12 }, (_, i) =>
    `Section ${i + 1}: Operational Review for Northstar Hardware Co. In Q${(i % 4) + 1}, order volume reached ${1200 + i * 75} shipments with an on-time rate of ${(92.5 + (i % 5) * 0.8).toFixed(1)}%. Primary delays occurred in customs paperwork reconciliation and manual invoice matching. Recommended remediation includes automated schema validation, exception flagging above $500 variance, and weekly regional scorecards.`,
  ).join('\n\n') + '\n',
);

// 10. sample_deck_5.pptx
{
  const pptx = new PptxGenJS();
  for (let s = 1; s <= 5; s += 1) {
    const slide = pptx.addSlide();
    slide.addText(`Sample Slide ${s}: Regional Overview`, { x: 0.6, y: 0.5, w: 8, h: 0.8, fontSize: s % 2 === 0 ? 18 : 26 });
    slide.addText(`Key point A for region ${s}\nKey point B for region ${s}`, { x: 0.6, y: 1.5, w: 8, h: 2, fontSize: 14 });
    slide.addNotes(`Speaker note for slide ${s}: verify Q${s} totals.`);
  }
  await pptx.writeFile({ fileName: path.join(FIXTURES_DIR, 'sample_deck_5.pptx') });
}

// 11. competitor_table.md & sop_checklist.md
write(
  'competitor_table.md',
  `| Tool | Local Files | Key Custody | Prompt Logging | Price |
|---|---|---|---|---|
| CactusClaw | Yes (sandboxed) | Server-side | Zero logging | $20/mo |
| Generic Web Chat | No | User / Cloud | Stored | $20/mo |
| Manual Scripts | Yes | Local .env | Local | Engineering time |
`,
);

write(
  'sop_checklist.md',
  `# New Analyst Onboarding SOP
1. Verify workstation OS updates and disk encryption.
2. Install signed CactusClaw desktop release and verify SHA-256 checksum.
3. Sign in via PKCE browser flow using corporate email.
4. Configure approved workspace directory under ~/Documents/ClientWork.
5. Run first test reconciliation against sample CSV and verify output totals.
`,
);

// 12. 50_mixed_files/
{
  const exts = ['.txt', '.md', '.csv', '.log'];
  for (let i = 1; i <= 50; i += 1) {
    const year = 2025 + (i % 2);
    const month = String(((i - 1) % 6) + 1).padStart(2, '0');
    const day = String(((i * 2) % 27) + 1).padStart(2, '0');
    const ext = exts[i % exts.length];
    write(`50_mixed_files/doc_${String(i).padStart(2, '0')}${ext}`, `Date: ${year}-${month}-${day}\nTitle: Record ${i}\nPayload: sample_${i}\n`);
  }
}

// 13. form_template.json + applicants_batch.csv
write(
  'form_template.json',
  JSON.stringify({ applicant_id: '', full_name: '', email: '', role: '', requested_plan: '' }, null, 2) + '\n',
);
{
  const apps = ['applicant_id,full_name,email,role,requested_plan'];
  for (let i = 1; i <= 10; i += 1) {
    apps.push(`APP-${i},Person ${i},person${i}@veloce.example,Analyst,${i % 2 === 0 ? 'Pro' : 'Team'}`);
  }
  write('applicants_batch.csv', apps.join('\n') + '\n');
}

// 14. followup_contacts.csv + email_template.md
write(
  'followup_contacts.csv',
  `name,company,email,topic
Aarav Mehta,Northstar Hardware,aarav@northstar.example,Q4 pilot kickoff
Elena Rostova,Kestrel Logistics,elena@kestrel.example,Security review
Marcus Vance,Veloce SaaS,marcus@veloce.example,Team seat pricing
Priya Nair,Beacon Retail,priya@beacon.example,CSV workflow demo
Jonas Lindqvist,Nordic Freight,jonas@nordic.example,Contract DPA
`,
);
write(
  'email_template.md',
  `Subject: Follow-up on {{topic}} — {{company}}

Hi {{name}},

Thanks for speaking with us about {{topic}} for {{company}}. Attached is the summary and next steps.

Best regards,
CactusClaw Team
`,
);

// 15. app_logs/ (30 log files)
for (let i = 1; i <= 30; i += 1) {
  const code = `ERR_DB_${(i % 4) + 1}`;
  write(
    `app_logs/service_${String(i).padStart(2, '0')}.log`,
    `2026-12-01T10:00:00Z INFO Boot complete\n2026-12-01T10:01:00Z ERROR [${code}] Connection pool timeout on shard ${i % 3}\n2026-12-01T10:02:00Z WARN Retry succeeded\n`,
  );
}

// 16. md_notes/ (20 markdown files)
for (let i = 1; i <= 20; i += 1) {
  write(`md_notes/note_${String(i).padStart(2, '0')}.md`, `# Note ${i}\n\nSummary bullet for topic ${i}.\n`);
}

// 17. sample_audit_project/
write('sample_audit_project/README.md', '# Sample\nSee [broken guide](./missing-guide.md) and [ok](./ok.md).\n');
write('sample_audit_project/ok.md', 'Valid doc.\n');
write('sample_audit_project/config.js', 'export const FAKE_TOKEN = "sk-test-1234567890abcdef123456"; //gitleaks:allow\n');
write('sample_audit_project/unused-banner.txt', 'unused asset\n');

// 18. inventory_v1.csv & inventory_v2.csv
{
  const v1 = ['sku,name,price'];
  const v2 = ['sku,name,price'];
  for (let i = 1; i <= 50; i += 1) {
    v1.push(`SKU-${i},Item ${i},${10 + i}`);
    if (i <= 47) {
      const price = i <= 5 ? 10 + i + 5 : 10 + i; // 5 price changes
      v2.push(`SKU-${i},Item ${i},${price}`);
    }
  }
  v2.push('SKU-51,Item 51,99', 'SKU-52,Item 52,120'); // 2 added, 3 removed (48,49,50)
  write('inventory_v1.csv', v1.join('\n') + '\n');
  write('inventory_v2.csv', v2.join('\n') + '\n');
}

// 19. config_schema.json + configs_batch/
write(
  'config_schema.json',
  JSON.stringify(
    {
      required: ['service', 'port', 'enabled'],
      types: { service: 'string', port: 'number', enabled: 'boolean' },
    },
    null,
    2,
  ) + '\n',
);
for (let i = 1; i <= 10; i += 1) {
  let obj;
  if (i <= 6) obj = { service: `svc-${i}`, port: 3000 + i, enabled: true };
  else if (i <= 8) obj = { service: `svc-${i}`, port: String(3000 + i), enabled: 'true' }; // fixable
  else obj = { port: 'bad-port', enabled: true }; // invalid (missing service)
  write(`configs_batch/cfg_${i}.json`, JSON.stringify(obj, null, 2) + '\n');
}

console.log('Generated all fixtures in', FIXTURES_DIR);

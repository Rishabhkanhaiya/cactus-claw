import fs from 'node:fs';
import path from 'node:path';
import PptxGenJS from 'pptxgenjs';

const OUT = path.resolve('fixtures_heldout');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

function write(rel, content) {
  const full = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

// 1. fleet_telemetry.csv (40 rows, 3 exact outliers > mean + 2*stddev)
const fleetRows = ['vehicle_id,depot,fuel_usd,miles'];
for (let i = 1; i <= 37; i += 1) {
  const depot = ['Austin', 'Denver', 'Reno'][i % 3];
  const fuel = 120 + (i % 7) * 5;
  fleetRows.push(`VH-${200 + i},${depot},${fuel},${800 + i * 10}`);
}
fleetRows.push('VH-901,Austin,1450,3100');
fleetRows.push('VH-902,Denver,1620,3400');
fleetRows.push('VH-903,Reno,1510,3200');
write('fleet_telemetry.csv', fleetRows.join('\n') + '\n');

// 2. warehouse_stock.csv (30 rows, 2 duplicate SKUs, regional hub totals)
const stockRows = ['sku,hub,qty,unit_price'];
for (let i = 1; i <= 28; i += 1) {
  const hub = ['Dallas', 'Seattle', 'Boston'][i % 3];
  stockRows.push(`SKU-${300 + i},${hub},${10 + (i % 5)},${25 + (i % 4) * 5}`);
}
stockRows.push('SKU-301,Dallas,11,25');
stockRows.push('SKU-302,Seattle,12,30');
write('warehouse_stock.csv', stockRows.join('\n') + '\n');

// 3. quarterly_sla.csv (for held-out PowerPoint deck with exact SLA numbers)
write(
  'quarterly_sla.csv',
  [
    'quarter,uptime_pct,p95_latency_ms,tickets_resolved',
    'Q1-2026,99.94,182,1420',
    'Q2-2026,99.97,164,1585',
    'Q3-2026,99.98,149,1710',
  ].join('\n') + '\n',
);

// 4. vendor_audit_brief.md (for held-out PowerPoint summary)
write(
  'vendor_audit_brief.md',
  [
    '# Meridian Freight Vendor Audit',
    '- Fleet size: 48 refrigerated trucks across 3 hubs.',
    '- On-time delivery rate: 96.4% in Q3.',
    '- Top risk: 11% cold-chain sensor battery attrition in winter routes.',
    '- Action: replace 14 legacy gateways before November freeze.',
  ].join('\n') + '\n',
);

// 5. telemetry_logs/ (10 log files with ERROR/WARN counts)
for (let i = 1; i <= 10; i += 1) {
  const lines = [
    `2026-11-0${i % 9 + 1} INFO worker-${i} heartbeat ok`,
    ...(i <= 4 ? [`2026-11-0${i} ERROR worker-${i} socket reset`] : []),
    ...(i % 2 === 0 ? [`2026-11-0${i % 9 + 1} WARN worker-${i} high queue depth`] : []),
  ];
  write(`telemetry_logs/worker_${String(i).padStart(2, '0')}.log`, lines.join('\n') + '\n');
}

// 6. env_configs/ (6 JSON configs, 2 invalid missing port or timeoutMs)
for (let i = 1; i <= 6; i += 1) {
  const cfg =
    i === 2
      ? { service: `svc-${i}`, timeoutMs: 5000 }
      : i === 5
        ? { service: `svc-${i}`, port: 'bad-port', timeoutMs: 5000 }
        : { service: `svc-${i}`, port: 8000 + i, timeoutMs: 5000 };
  write(`env_configs/svc_${i}.json`, JSON.stringify(cfg, null, 2) + '\n');
}

// 7. shipment_notes/ (8 markdown notes for HTML/JSON ops tasks)
for (let i = 1; i <= 8; i += 1) {
  write(`shipment_notes/note_${i}.md`, `# Dispatch Note ${i}\nCarrier: Meridian-${i}\nStatus: Cleared\n`);
}

// 8. legacy_ops_brief_4.pptx (4-slide uneven-font deck with speaker notes for heldout retheme task)
const legacyPptx = new PptxGenJS();
legacyPptx.layout = 'LAYOUT_16x9';
const legacySlides = [
  {
    title: 'Dispatch Command Overview',
    bullets: ['Meridian operates 3 regional cross-dock hubs', 'Average daily manifest count: 1,420 loads'],
    notes: 'Verify EDI telemetry heartbeat before morning wave.',
  },
  {
    title: 'Loading Bay Utilization',
    bullets: ['Door utilization averaged 84% in October', 'Peak outbound window runs 04:00 to 09:30'],
    notes: 'Target dock turn time under 42 minutes.',
  },
  {
    title: 'Cold-Chain Exceptions',
    bullets: ['14 legacy sensor gateways flagged for battery wear', 'Winter thermal variance peaked at 1.8C'],
    notes: 'Escalate trailer reefer alarms above -18C.',
  },
  {
    title: 'Quarterly Safety Review',
    bullets: ['Zero lost-time incidents across dock shifts', 'Refresher forklift checkoffs due November 30'],
    notes: 'Zero forklift lost-time incidents in Q3.',
  },
];
for (let idx = 0; idx < legacySlides.length; idx += 1) {
  const s = legacySlides[idx];
  const slide = legacyPptx.addSlide();
  slide.addText(s.title, { x: 0.6, y: 0.5, w: 8.5, h: 0.7, fontSize: idx % 2 === 0 ? 30 : 20, bold: true });
  slide.addText(s.bullets.join('\n'), { x: 0.8, y: 1.5, w: 8.2, h: 3.0, fontSize: idx % 2 === 0 ? 11 : 17 });
  slide.addNotes(s.notes);
}
await legacyPptx.writeFile({ fileName: path.join(OUT, 'legacy_ops_brief_4.pptx') });

// 9. incident_runbook.md (6-step SOP/runbook markdown for exact 6-slide heldout deck task)
write(
  'incident_runbook.md',
  [
    '# Meridian Dispatch P1 Recovery Playbook',
    '',
    '1. Isolate Failing Queue Partition: Cordon impaired Kafka consumer group within 90 seconds.',
    '2. Drain In-Flight Telemetry Workers: Wait up to 45 seconds for batch commit flush.',
    '3. Verify Checksum Integrity: Validate manifest blocks using BLAKE3 digests.',
    '4. Replay Dead-Letter Batch: Re-enqueue quarantine records in strict sequence order.',
    '5. Restore Edge Webhook Routing: Shift traffic back across Austin and Reno gateways.',
    '6. Publish Post-Incident Timeline: Confirm RPO 15 minutes compliance and notify ops.',
  ].join('\n') + '\n',
);

console.log('Generated held-out fixtures in', OUT);

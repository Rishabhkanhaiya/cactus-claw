import fs from 'node:fs';
import path from 'node:path';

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

console.log('Generated held-out fixtures in', OUT);

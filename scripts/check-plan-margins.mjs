#!/usr/bin/env node
/**
 * Plan margin check for CactusClaw.
 *
 * For each paid plan (pro, team), computes:
 *   worstCaseAiCostUsd = monthlySpendCapMicros / 1_000_000 (or measured-cost mode average cost * tasks)
 *   paymentFeeUsd      = priceUsd * 0.03 + 0.30
 *   totalCostUsd       = worstCaseAiCostUsd + paymentFeeUsd
 *
 * Fails (exit 1) if:
 *   - A plan has a published price (in plans.json or via CLI) without a verified monthlySpendCapMicros > 0.
 *   - totalCostUsd / priceUsd > maxCostRatio (default 0.50).
 *
 * Usage:
 *   node scripts/check-plan-margins.mjs
 *   node scripts/check-plan-margins.mjs --pro-price=55 --team-price=215 --max-cost-ratio=0.50
 *   node scripts/check-plan-margins.mjs --measured-cost=harness/results.json --tasks-per-month=200 --pro-price=20
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const plansPath = path.join(repoRoot, 'shared', 'plans.json');
const plansData = JSON.parse(fs.readFileSync(plansPath, 'utf8'));

function parseArg(name) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

const maxCostRatio = Number(parseArg('max-cost-ratio') ?? process.env.MAX_COST_RATIO ?? '0.50');
if (!Number.isFinite(maxCostRatio) || maxCostRatio <= 0 || maxCostRatio >= 1) {
  console.error(`Invalid max-cost-ratio: ${maxCostRatio}`);
  process.exit(1);
}

const measuredCostPath = parseArg('measured-cost');
const tasksPerMonth = Number(parseArg('tasks-per-month') ?? '100');

let measuredByModel = new Map();
if (measuredCostPath) {
  const resolved = path.resolve(repoRoot, measuredCostPath);
  if (!fs.existsSync(resolved)) {
    console.error(`Measured-cost file not found: ${resolved}`);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  const entries = Array.isArray(raw) ? raw : Array.isArray(raw.results) ? raw.results : [];
  const totals = new Map();
  for (const row of entries) {
    const model = String(row.model ?? 'unknown');
    const costUsd = Number(row.costUsd ?? (typeof row.costMicros === 'number' ? row.costMicros / 1_000_000 : NaN));
    if (!Number.isFinite(costUsd) || costUsd < 0) continue;
    const acc = totals.get(model) ?? { sum: 0, count: 0 };
    acc.sum += costUsd;
    acc.count += 1;
    totals.set(model, acc);
  }
  for (const [model, acc] of totals.entries()) {
    measuredByModel.set(model, acc.sum / acc.count);
  }
  console.log(`Measured-cost mode: loaded ${measuredByModel.size} model averages from ${measuredCostPath} (${tasksPerMonth} tasks/mo)`);
}

let catalog = [];
const rawCatalog = process.env.CACTUS_MODEL_CATALOG_JSON?.trim();
if (rawCatalog) {
  catalog = JSON.parse(rawCatalog);
}

const priceOverridesUsd = {
  pro: parseArg('pro-price') ? Number(parseArg('pro-price')) : undefined,
  team: parseArg('team-price') ? Number(parseArg('team-price')) : undefined,
};

let hasFailure = false;
console.log(`CactusClaw Plan Margin Check (maxCostRatio=${(maxCostRatio * 100).toFixed(0)}%)`);
console.log('Formula: worstCaseTotal = aiCapUsd + (priceUsd * 0.03 + 0.30) <= maxCostRatio * priceUsd');
console.log('Minimum price for cap: minPrice = (aiCapUsd + 0.30) / (maxCostRatio - 0.03)');
console.log('----------------------------------------------------------------');

for (const plan of plansData.plans) {
  if (plan.id !== 'pro' && plan.id !== 'team') continue;

  const priceUsd =
    priceOverridesUsd[plan.id] ??
    (typeof plan.publishedPriceCents === 'number' ? plan.publishedPriceCents / 100 : null);

  const hasVerifiedCap = typeof plan.monthlySpendCapMicros === 'number' && plan.monthlySpendCapMicros > 0;
  const monthlyCapUsd = hasVerifiedCap ? plan.monthlySpendCapMicros / 1_000_000 : 0;

  if (priceUsd !== null && !hasVerifiedCap) {
    console.error(`[${plan.id.toUpperCase()}] FAIL: published price ($${priceUsd.toFixed(2)}) has no verified monthlySpendCapMicros > 0.`);
    hasFailure = true;
    continue;
  }

  const planModels = catalog.filter(
    (m) => m && m.enabled !== false && (!Array.isArray(m.plans) || m.plans.includes(plan.id)),
  );
  let maxModelLabel = 'server monthlySpendCapMicros ceiling';
  if (planModels.length > 0) {
    const mostExpensive = [...planModels].sort(
      (a, b) => Number(b.outputMicrosPer1M ?? 0) - Number(a.outputMicrosPer1M ?? 0),
    )[0];
    maxModelLabel = `${mostExpensive.id} (out=$${(Number(mostExpensive.outputMicrosPer1M) / 1_000_000).toFixed(2)}/1M)`;
  }

  let worstCaseAiUsd = monthlyCapUsd;
  if (measuredCostPath && measuredByModel.size > 0) {
    const maxAvgTaskCost = Math.max(...measuredByModel.values());
    worstCaseAiUsd = Math.min(monthlyCapUsd, maxAvgTaskCost * tasksPerMonth);
    maxModelLabel = `measured max avg $${maxAvgTaskCost.toFixed(4)}/task * ${tasksPerMonth}`;
  }

  const minPriceAtRatio = (worstCaseAiUsd + 0.30) / (maxCostRatio - 0.03);

  if (priceUsd === null || !Number.isFinite(priceUsd) || priceUsd <= 0) {
    console.log(
      `[${plan.id.toUpperCase()}] price=UNPUBLISHED (early access) | serverCap=$${monthlyCapUsd.toFixed(2)}/mo | minSafePrice=$${minPriceAtRatio.toFixed(2)} | model=${maxModelLabel}`,
    );
    continue;
  }

  const paymentFeeUsd = priceUsd * 0.03 + 0.30;
  const totalCostUsd = worstCaseAiUsd + paymentFeeUsd;
  const ratio = totalCostUsd / priceUsd;
  const passed = ratio <= maxCostRatio;

  console.log(
    `[${plan.id.toUpperCase()}] price=$${priceUsd.toFixed(2)} | aiCost=$${worstCaseAiUsd.toFixed(2)} | fee=$${paymentFeeUsd.toFixed(2)} | total=$${totalCostUsd.toFixed(2)} | costRatio=${(ratio * 100).toFixed(1)}% (minSafe=$${minPriceAtRatio.toFixed(2)}) -> ${passed ? 'PASS' : 'FAIL'}`,
  );
  if (!passed) hasFailure = true;
}

if (hasFailure) {
  console.error('\nMargin check FAILED.');
  process.exit(1);
}
console.log('\nMargin check passed.');

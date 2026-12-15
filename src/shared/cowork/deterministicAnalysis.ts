export type AmbiguousTerm =
  | 'outlier'
  | 'active_customer'
  | 'churn'
  | 'duplicate'
  | 'quarter'
  | 'revenue';

export interface DefinitionSpec {
  term: AmbiguousTerm;
  standardName: string;
  description: string;
  alternativeName: string;
  defaultParameters: Record<string, string | number | boolean>;
  sortOrder: string;
  tieBreaker: string;
}

export const AMBIGUOUS_DEFINITIONS: Record<AmbiguousTerm, DefinitionSpec> = {
  outlier: {
    term: 'outlier',
    standardName: 'sample_mean_plus_k_sd',
    description: 'Values strictly greater than sample mean + k * sample standard deviation (ddof=1)',
    alternativeName: 'iqr_fence_1_5',
    defaultParameters: { k: 2, ddof: 1, upperTailOnly: true },
    sortOrder: 'value_desc',
    tieBreaker: 'id_asc',
  },
  active_customer: {
    term: 'active_customer',
    standardName: 'trailing_window_activity',
    description: 'Customers with >= 1 qualifying event within trailing N days of asOfDate (inclusive)',
    alternativeName: 'trailing_90d_activity',
    defaultParameters: { windowDays: 30, minEvents: 1 },
    sortOrder: 'last_active_desc',
    tieBreaker: 'customer_id_asc',
  },
  churn: {
    term: 'churn',
    standardName: 'logo_churn_rate',
    description: 'Cancelled customers in period divided by starting active customers',
    alternativeName: 'net_revenue_churn_rate',
    defaultParameters: { basis: 'customer_count', precision: 4 },
    sortOrder: 'period_asc',
    tieBreaker: 'id_asc',
  },
  duplicate: {
    term: 'duplicate',
    standardName: 'exact_key_keep_first',
    description: 'Rows sharing an exact normalized primary key after the first occurrence',
    alternativeName: 'composite_field_match',
    defaultParameters: { keep: 'first', caseSensitive: false },
    sortOrder: 'original_row_asc',
    tieBreaker: 'row_index_asc',
  },
  quarter: {
    term: 'quarter',
    standardName: 'calendar_quarter',
    description: 'Calendar quarters (Q1=Jan-Mar, Q2=Apr-Jun, Q3=Jul-Sep, Q4=Oct-Dec)',
    alternativeName: 'fiscal_quarter_apr_start',
    defaultParameters: { fiscalStartMonth: 1 },
    sortOrder: 'year_quarter_asc',
    tieBreaker: 'id_asc',
  },
  revenue: {
    term: 'revenue',
    standardName: 'net_recognized_revenue',
    description: 'Gross billed amount minus refunds and sales tax, excluding cancelled/voided rows',
    alternativeName: 'gross_billed_amount',
    defaultParameters: { excludeVoided: true, subtractRefunds: true, subtractTax: true },
    sortOrder: 'period_asc',
    tieBreaker: 'id_asc',
  },
};

export interface MethodDisclosure {
  term: AmbiguousTerm;
  definitionName: string;
  parameters: Record<string, string | number | boolean>;
  sortOrder: string;
  tieBreaker: string;
  formulaSummary: string;
}

export interface DeterministicResult<T> {
  answer: T;
  method: MethodDisclosure;
  formattedSummary: string;
}

const TERM_PATTERNS: Array<[AmbiguousTerm, RegExp]> = [
  ['outlier', /\boutliers?\b/i],
  ['active_customer', /\bactive\s+customers?\b|\bactive\s+users?\b/i],
  ['churn', /\bchurn(?:ed|ing)?\b/i],
  ['duplicate', /\bduplicates?\b|\bdedup(?:licat)?/i],
  ['quarter', /\bquarters?\b|\bQ[1-4]\b/],
  ['revenue', /\brevenue\b/i],
];

export function detectAmbiguousTerms(promptText: string): AmbiguousTerm[] {
  return TERM_PATTERNS.filter(([, re]) => re.test(promptText)).map(([term]) => term);
}

export function evaluateDefinitionSensitivity(params: {
  term: AmbiguousTerm;
  standardCountOrValue: number;
  alternativeCountOrValue: number;
  userAvailable: boolean;
}): {
  shouldAskOnce: boolean;
  chosenDefinition: string;
  question?: string;
} {
  const spec = AMBIGUOUS_DEFINITIONS[params.term];
  const base = Math.max(Math.abs(params.standardCountOrValue), 1);
  const relativeDiff = Math.abs(params.standardCountOrValue - params.alternativeCountOrValue) / base;
  const materialDifference = params.standardCountOrValue !== params.alternativeCountOrValue && relativeDiff >= 0.1;

  if (materialDifference && params.userAvailable) {
    return {
      shouldAskOnce: true,
      chosenDefinition: spec.standardName,
      question: `"${params.term}" can mean ${spec.standardName} (${params.standardCountOrValue}) or ${spec.alternativeName} (${params.alternativeCountOrValue}). Which definition should I use?`,
    };
  }
  return {
    shouldAskOnce: false,
    chosenDefinition: spec.standardName,
  };
}

function stableTieBreak(aId: string, bId: string): number {
  return aId < bId ? -1 : aId > bId ? 1 : 0;
}

export function computeOutliers(
  rows: Array<{ id: string; value: number }>,
  options: { k?: number; ddof?: 0 | 1 } = {},
): DeterministicResult<{ count: number; mean: number; stddev: number; threshold: number; items: Array<{ id: string; value: number }> }> {
  const k = options.k ?? 2;
  const ddof = options.ddof ?? 1;
  const spec = AMBIGUOUS_DEFINITIONS.outlier;

  if (rows.length === 0) {
    const method: MethodDisclosure = {
      term: 'outlier',
      definitionName: spec.standardName,
      parameters: { k, ddof, n: 0 },
      sortOrder: spec.sortOrder,
      tieBreaker: spec.tieBreaker,
      formulaSummary: `value > mean + ${k} * stddev (ddof=${ddof})`,
    };
    return {
      answer: { count: 0, mean: 0, stddev: 0, threshold: 0, items: [] },
      method,
      formattedSummary: `0 outliers (${method.formulaSummary}, n=0)`,
    };
  }

  const n = rows.length;
  const mean = rows.reduce((sum, r) => sum + r.value, 0) / n;
  const denom = Math.max(1, n - ddof);
  const variance = rows.reduce((sum, r) => sum + (r.value - mean) ** 2, 0) / denom;
  const stddev = Math.sqrt(variance);
  const threshold = mean + k * stddev;

  const items = rows
    .filter((r) => r.value > threshold)
    .map((r) => ({ id: r.id, value: r.value }))
    .sort((a, b) => (b.value !== a.value ? b.value - a.value : stableTieBreak(a.id, b.id)));

  const method: MethodDisclosure = {
    term: 'outlier',
    definitionName: spec.standardName,
    parameters: { k, ddof, n },
    sortOrder: spec.sortOrder,
    tieBreaker: spec.tieBreaker,
    formulaSummary: `value > mean(${mean.toFixed(4)}) + ${k}*stddev(${stddev.toFixed(4)}, ddof=${ddof}) = ${threshold.toFixed(4)}`,
  };

  return {
    answer: { count: items.length, mean, stddev, threshold, items },
    method,
    formattedSummary: `Found ${items.length} outliers using ${method.definitionName} (${method.formulaSummary}; sorted ${method.sortOrder}, tie-break ${method.tieBreaker}).`,
  };
}

export function computeActiveCustomers(
  customers: Array<{ id: string; lastActiveDate: string }>,
  asOfDate: string,
  windowDays = 30,
): DeterministicResult<{ count: number; ids: string[] }> {
  const spec = AMBIGUOUS_DEFINITIONS.active_customer;
  const asOfMs = Date.parse(asOfDate);
  const cutoffMs = asOfMs - windowDays * 86_400_000;

  const active = customers
    .filter((c) => {
      const ts = Date.parse(c.lastActiveDate);
      return Number.isFinite(ts) && ts >= cutoffMs && ts <= asOfMs;
    })
    .sort((a, b) => {
      const diff = Date.parse(b.lastActiveDate) - Date.parse(a.lastActiveDate);
      return diff !== 0 ? diff : stableTieBreak(a.id, b.id);
    });

  const ids = active.map((c) => c.id);
  const method: MethodDisclosure = {
    term: 'active_customer',
    definitionName: spec.standardName,
    parameters: { windowDays, asOfDate, n: customers.length },
    sortOrder: spec.sortOrder,
    tieBreaker: spec.tieBreaker,
    formulaSummary: `lastActiveDate in [${new Date(cutoffMs).toISOString().slice(0, 10)}, ${asOfDate}]`,
  };

  return {
    answer: { count: ids.length, ids },
    method,
    formattedSummary: `${ids.length} active customers using ${method.definitionName} (${method.formulaSummary}; tie-break ${method.tieBreaker}).`,
  };
}

export function computeDuplicates<T extends Record<string, unknown>>(
  rows: T[],
  keyField: keyof T,
): DeterministicResult<{ duplicateCount: number; duplicateKeys: string[]; uniqueCount: number }> {
  const spec = AMBIGUOUS_DEFINITIONS.duplicate;
  const seen = new Set<string>();
  const duplicateKeys: string[] = [];

  for (const row of rows) {
    const key = String(row[keyField] ?? '').trim().toLowerCase();
    if (seen.has(key)) {
      duplicateKeys.push(key);
    } else {
      seen.add(key);
    }
  }

  const method: MethodDisclosure = {
    term: 'duplicate',
    definitionName: spec.standardName,
    parameters: { keyField: String(keyField), keep: 'first', caseSensitive: false, n: rows.length },
    sortOrder: spec.sortOrder,
    tieBreaker: spec.tieBreaker,
    formulaSummary: `exact case-insensitive match on "${String(keyField)}" keeping first occurrence`,
  };

  return {
    answer: { duplicateCount: duplicateKeys.length, duplicateKeys, uniqueCount: seen.size },
    method,
    formattedSummary: `${duplicateKeys.length} duplicates (${seen.size} unique) using ${method.definitionName} (${method.formulaSummary}).`,
  };
}

export function computeNetRevenue(
  invoices: Array<{ id: string; gross: number; refund?: number; tax?: number; voided?: boolean }>,
): DeterministicResult<{ netRevenue: number; includedCount: number }> {
  const spec = AMBIGUOUS_DEFINITIONS.revenue;
  const included = invoices
    .filter((inv) => !inv.voided)
    .sort((a, b) => stableTieBreak(a.id, b.id));

  const netRevenue = Number(
    included
      .reduce((sum, inv) => sum + inv.gross - (inv.refund ?? 0) - (inv.tax ?? 0), 0)
      .toFixed(2),
  );

  const method: MethodDisclosure = {
    term: 'revenue',
    definitionName: spec.standardName,
    parameters: { ...spec.defaultParameters, totalInvoices: invoices.length, includedInvoices: included.length },
    sortOrder: spec.sortOrder,
    tieBreaker: spec.tieBreaker,
    formulaSummary: 'sum(gross - refund - tax) over non-voided invoices',
  };

  return {
    answer: { netRevenue, includedCount: included.length },
    method,
    formattedSummary: `Net revenue=${netRevenue} across ${included.length} invoices using ${method.definitionName} (${method.formulaSummary}).`,
  };
}

// Frozen synthetic evaluation data. Expected totals were written before running the ladder.
export const CASES = [
  {
    id: 'harbor-returns', week: '2026-11-09',
    evidence: [['H1', 'dock', 18, 24], ['H2', 'quality', 37, 48], ['H3', 'carrier', 12, 20]],
    expected: { ids: ['H1', 'H2', 'H3'], successes: 67, observations: 92, issueIds: [301, 305] },
    issueBase: 301,
  },
  {
    id: 'clinic-signups', week: '2026-11-16',
    evidence: [['C1', 'signup', 27, 32], ['C2', 'frontdesk', 0, 11], ['C3', 'followup', 16, 17]],
    expected: { ids: ['C1', 'C2', 'C3'], successes: 43, observations: 60, issueIds: [337, 341] },
    issueBase: 337,
  },
  {
    id: 'museum-visits', week: '2026-11-23',
    evidence: [['M1', 'visitors', 20, 20], ['M2', 'surveys', 38, 45], ['M3', 'exhibits', 23, 40]],
    expected: { ids: ['M1', 'M2', 'M3'], successes: 81, observations: 105, issueIds: [410, 414] },
    issueBase: 410,
  },
  {
    id: 'fleet-inspections', week: '2026-11-30',
    evidence: [['F1', 'east', 35, 39], ['F2', 'west', 19, 23], ['F3', 'central', 9, 12]],
    expected: { ids: ['F1', 'F2', 'F3'], successes: 63, observations: 74, issueIds: [717, 721] },
    issueBase: 717,
  },
  {
    id: 'branch-fulfillment', week: '2026-12-07',
    evidence: [['B1', 'branch', 44, 50], ['B2', 'warehouse', 17, 18], ['B3', 'dispatch', 21, 26]],
    expected: { ids: ['B1', 'B2', 'B3'], successes: 82, observations: 94, issueIds: [850, 854] },
    issueBase: 850,
  },
];

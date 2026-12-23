export interface MaharashtraDistrictMeta {
  officialName: string;
  legacyNames: string[];
  lgdCode: string;
  census2011Code: string | null;
  census2001Code?: string;
  geojsonName: string;
  male2011: number | null;
  female2011: number | null;
  total2011: number | null;
  splitCaveat: string | null;
  discrepancyNote: string | null;
  isPilotPriority: boolean;
}

export interface IncidenceResult {
  ratePer100k: number | null;
  compatible: boolean;
  reason: string;
}

export interface SequenceGapReport {
  presentNumbers: number[];
  missingNumbers: number[];
  hasGaps: boolean;
}

export interface HeadlineReconciliation {
  headlineCount: number;
  detailSum: number;
  difference: number;
  matches: boolean;
  statusLabel: string;
}

export interface ResolvedDistrictResult {
  matched: boolean;
  query: string;
  officialName: string | null;
  records: MaharashtraDistrictMeta[];
  caveats: string[];
  combinedPopulation2011: number | null;
  isMergedBoundary: boolean;
}

const KNOWN_SENTINELS = new Set([-999, -999.0, -9999, -9999.0]);

/**
 * Converts meteorological sentinel missing markers (e.g., IMD Pune -999.0, NASA POWER -999)
 * and non-finite numeric values strictly to null so they are never aggregated as real values.
 */
export function maskSentinelNull(value: number | null | undefined, extraSentinels: number[] = []): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (KNOWN_SENTINELS.has(value) || extraSentinels.includes(value)) return null;
  return value;
}

/**
 * Computes Case Fatality Rate (%) safely without coercing null/missing deaths to 0.
 */
export function calculateSafeCfr(cases: number | null | undefined, deaths: number | null | undefined): number | null {
  if (cases === null || cases === undefined || deaths === null || deaths === undefined) return null;
  if (!Number.isFinite(cases) || !Number.isFinite(deaths)) return null;
  if (cases <= 0 || deaths < 0) return null;
  return Number(((deaths / cases) * 100).toFixed(2));
}

/**
 * Prevents incompatible demographic denominators (e.g. dividing 2026 case counts by Census 2011 population).
 * Returns null rate whenever year difference exceeds maxYearGap.
 */
export function calculateCompatibleIncidencePer100k(
  cases: number | null | undefined,
  caseYear: number,
  population: number | null | undefined,
  populationYear: number,
  maxYearGap = 2
): IncidenceResult {
  if (cases === null || cases === undefined || !Number.isFinite(cases) || cases < 0) {
    return {
      ratePer100k: null,
      compatible: false,
      reason: 'Case count unavailable or invalid.',
    };
  }
  if (population === null || population === undefined || !Number.isFinite(population) || population <= 0) {
    return {
      ratePer100k: null,
      compatible: false,
      reason: 'Population denominator unavailable.',
    };
  }
  const gap = Math.abs(caseYear - populationYear);
  if (gap > maxYearGap) {
    return {
      ratePer100k: null,
      compatible: false,
      reason: `Blocked: ${caseYear} cases cannot be divided by ${populationYear} denominator (${gap}-year gap exceeds ${maxYearGap}-year limit).`,
    };
  }
  return {
    ratePer100k: Number(((cases / population) * 100000).toFixed(2)),
    compatible: true,
    reason: `Compatible reference years (${caseYear} / ${populationYear}).`,
  };
}

/**
 * Identifies omitted sequence numbers in ordered IDSP alert streams (e.g. 1039..1045 missing 1042).
 */
export function detectSequenceGaps(sequenceNumbers: number[]): SequenceGapReport {
  const valid = Array.from(
    new Set(sequenceNumbers.filter((n) => Number.isInteger(n) && n >= 0))
  ).sort((a, b) => a - b);

  const missingNumbers: number[] = [];
  for (let i = 1; i < valid.length; i++) {
    const prev = valid[i - 1];
    const curr = valid[i];
    if (curr - prev > 1) {
      for (let m = prev + 1; m < curr; m++) {
        missingNumbers.push(m);
      }
    }
  }

  return {
    presentNumbers: valid,
    missingNumbers,
    hasGaps: missingNumbers.length > 0,
  };
}

/**
 * Reconciles a bulletin cover headline count against the sum of its disease-wise breakdown chart.
 */
export function reconcileHeadlineSum(headlineCount: number, breakdownCounts: number[]): HeadlineReconciliation {
  const detailSum = breakdownCounts.reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0);
  const difference = detailSum - headlineCount;
  const matches = difference === 0;
  return {
    headlineCount,
    detailSum,
    difference,
    matches,
    statusLabel: matches
      ? `Reconciled (${detailSum})`
      : `Mismatch: Headline ${headlineCount} vs breakdown sum ${detailSum} (${difference > 0 ? `+${difference}` : difference})`,
  };
}

/**
 * Normalizes known official bulletin spelling variants (e.g., NCVBDC 'Telengana' -> 'Telangana').
 */
export function normalizeStateTypo(stateName: string): string {
  const cleaned = stateName.trim();
  const typoMap: Record<string, string> = {
    telengana: 'Telangana',
    orissa: 'Odisha',
    maharastra: 'Maharashtra',
    maharashtra: 'Maharashtra',
    uttaranchal: 'Uttarakhand',
  };
  return typoMap[cleaned.toLowerCase()] ?? cleaned;
}

/**
 * Resolves Maharashtra district names across official renamed titles, legacy GeoJSON names,
 * split districts (Thane/Palghar), and merged GeoJSON polygons (Mumbai City + Suburban).
 */
export function resolveMaharashtraDistrictMeta(
  queryName: string,
  catalog: MaharashtraDistrictMeta[]
): ResolvedDistrictResult {
  const normalized = queryName.trim().toLowerCase();
  if (!normalized) {
    return {
      matched: false,
      query: queryName,
      officialName: null,
      records: [],
      caveats: [],
      combinedPopulation2011: null,
      isMergedBoundary: false,
    };
  }

  const matches = catalog.filter(
    (d) =>
      d.officialName.toLowerCase() === normalized ||
      d.geojsonName.toLowerCase() === normalized ||
      d.legacyNames.some((legacy) => legacy.toLowerCase() === normalized)
  );

  if (matches.length === 0) {
    return {
      matched: false,
      query: queryName,
      officialName: null,
      records: [],
      caveats: [],
      combinedPopulation2011: null,
      isMergedBoundary: false,
    };
  }

  const isMergedBoundary = matches.length > 1;
  const caveats = Array.from(
    new Set(
      matches
        .flatMap((m) => [m.splitCaveat, m.discrepancyNote])
        .filter((c): c is string => Boolean(c))
    )
  );

  const allHavePop = matches.every((m) => m.total2011 !== null);
  const combinedPopulation2011 = allHavePop
    ? matches.reduce((sum, m) => sum + (m.total2011 ?? 0), 0)
    : null;

  return {
    matched: true,
    query: queryName,
    officialName: isMergedBoundary ? 'Mumbai (City + Suburban)' : matches[0].officialName,
    records: matches,
    caveats,
    combinedPopulation2011,
    isMergedBoundary,
  };
}

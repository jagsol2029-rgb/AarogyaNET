import {
  datasetRegistry,
  getDatasetById,
  getWeek26CountForDistrict,
  lookupMaharashtraDistrict,
  type DatasetRegistryEntry,
  type DatasetStatus,
} from './researchDataService';
import type { EnrichedOutbreakRecord } from '../types/surveillance';
import type { ReadingEdition, ReportScope } from '../utils/reportBuilder';

export type EcosystemTarget = 'atlas' | 'evidence' | 'stories';
export type EcosystemPeriod = 'w1-w8' | 'w26-pilot' | 'all';

export interface EcosystemContext {
  state?: string | null;
  district?: string | null;
  disease?: string | null;
  period?: EcosystemPeriod | null;
  edition?: ReadingEdition | null;
  question?: string | null;
  scope?: ReportScope | null;
}

export interface LayerProvenance {
  layerId: string;
  layerLabel: string;
  datasetId: string;
  datasetName: string;
  sourceOrganization: string;
  sourceUrl: string;
  geographicCoverage: string;
  referencePeriod: string;
  publicationDate: string;
  lastVerified: string;
  dataStatus: DatasetStatus;
  completenessNote: string;
  limitations: string;
  isAvailable: boolean;
}

export interface PeriodWindowSummary {
  label: string;
  weeks: string;
  alerts: number;
  cases: number;
  deaths: number;
  districts: number;
  lateReported: number;
  medianLagDays: number | null;
  topDisease: string | null;
}

export interface PeriodComparison {
  early: PeriodWindowSummary;
  late: PeriodWindowSummary;
  alertsDelta: number;
  casesDelta: number;
  deathsDelta: number;
  directionNote: string;
}

export interface RegionSummary {
  key: string;
  state: string;
  district: string;
  alerts: number;
  cases: number;
  deaths: number;
  lateReported: number;
  medianLagDays: number | null;
  topDisease: string | null;
  diseaseCount: number;
  statusBreakdown: { underControl: number; underSurveillance: number; other: number };
  census2011Population: number | null;
  censusCaveat: string | null;
  week26PilotAlerts: number | null; // null outside Maharashtra
  hasObservedData: boolean;
}

export interface DistrictIntelligenceProfile {
  state: string;
  district: string;
  summary: RegionSummary;
  periodComparison: PeriodComparison;
  provenance: LayerProvenance[];
  missingDataCaveat: string | null;
}

const ATLAS_LAYER_DEFS: Array<{
  layerId: string;
  layerLabel: string;
  datasetId: string;
  completenessNote: string;
}> = [
  {
    layerId: 'surveillance-w1-w8',
    layerLabel: 'Active Surveillance (IDSP Wk 1–13)',
    datasetId: 'IDSP-2026-W1-W8',
    completenessNote: '529/529 rows verified vs PDF cover/chart counts; 59 late-reported dates preserved as null.',
  },
  {
    layerId: 'mh-w26-pilot',
    layerLabel: 'Maharashtra Week 26 Pilot (Isolated)',
    datasetId: 'IDSP-2026-W26-MH',
    completenessNote: '6 MH alerts extracted; headline N=43 vs chart sum=58 discrepancy logged; ID 1042 absent.',
  },
  {
    layerId: 'boundaries',
    layerLabel: 'Administrative Boundaries (GeoJSON)',
    datasetId: 'SOI-NWIC-BOUNDARIES',
    completenessNote: '760 India district polygons (36 MH features incl. Palghar & legacy name crosswalk).',
  },
  {
    layerId: 'mh-population-2011',
    layerLabel: 'Maharashtra Census 2011 Baseline',
    datasetId: 'MH-CENSUS-2011-LGD',
    completenessNote: 'State total + 9 priority districts. Do not compute 2026 incidence rates from 2011 denominators.',
  },
  {
    layerId: 'wash-water',
    layerLabel: 'WASH & Groundwater Context',
    datasetId: 'CGWB-GROUNDWATER-2024-2025',
    completenessNote: 'National chemical exceedance summary only; district bacterial CSVs unavailable offline.',
  },
  {
    layerId: 'weather-nasa',
    layerLabel: 'NASA POWER Meteorology API',
    datasetId: 'NASA-POWER-DAILY',
    completenessNote: 'On-demand live fetch with sentinel -999 strictly masked to null.',
  },
  {
    layerId: 'air-quality',
    layerLabel: 'Ambient Air Quality (CPCB/MPCB)',
    datasetId: 'CPCB-MPCB-AIR-QUALITY',
    completenessNote: 'Metadata & portal URLs verified only; bulk daily PM2.5/AQI station series unavailable offline.',
  },
  {
    layerId: 'health-infra',
    layerLabel: 'Healthcare Infrastructure (ABDM/HMIS)',
    datasetId: 'MOHFW-HEALTH-DYNAMICS-NHA',
    completenessNote: 'National benchmarks only; real-time district bed/ICU occupancy unavailable.',
  },
  {
    layerId: 'ihip-live',
    layerLabel: 'IHIP Operational Live Feed',
    datasetId: 'IHIP-VBD-AUTH-GATED',
    completenessNote: 'Authentication-gated government portal; formal MoU required.',
  },
];

function entryToLayerProvenance(
  def: { layerId: string; layerLabel: string; datasetId: string; completenessNote: string },
  entry: DatasetRegistryEntry | undefined
): LayerProvenance | null {
  if (!entry) return null;
  return {
    layerId: def.layerId,
    layerLabel: def.layerLabel,
    datasetId: entry.datasetId,
    datasetName: entry.datasetName,
    sourceOrganization: entry.sourceOrganization,
    sourceUrl: entry.sourceUrl,
    geographicCoverage: entry.geographicCoverage,
    referencePeriod: entry.referencePeriod,
    publicationDate: entry.publicationDate,
    lastVerified: entry.lastVerified,
    dataStatus: entry.dataStatus,
    completenessNote: def.completenessNote,
    limitations: entry.dataQualityNotes,
    isAvailable: entry.dataStatus !== 'Data unavailable',
  };
}

export function getLayerProvenance(layerId: string): LayerProvenance | null {
  const def = ATLAS_LAYER_DEFS.find(d => d.layerId === layerId);
  if (!def) return null;
  return entryToLayerProvenance(def, getDatasetById(def.datasetId));
}

export function getAllAtlasLayerProvenance(): LayerProvenance[] {
  return ATLAS_LAYER_DEFS.map(def =>
    entryToLayerProvenance(def, getDatasetById(def.datasetId))
  ).filter((item): item is LayerProvenance => item !== null);
}

export function getProvenanceByDatasetId(datasetId: string): DatasetRegistryEntry | undefined {
  return datasetRegistry.find(d => d.datasetId === datasetId);
}

/**
 * Builds consistent URL query-string deep links connecting
 * India Digital Atlas (/atlas), Evidence Engine (/evidence), and Story Engine (/stories).
 */
export function buildEcosystemHref(target: EcosystemTarget, ctx: EcosystemContext): string {
  const basePath =
    target === 'atlas' ? '/atlas' : target === 'evidence' ? '/evidence' : '/stories';
  const params = new URLSearchParams();

  if (ctx.state && ctx.state !== 'ALL' && ctx.state !== 'all') {
    params.set('state', ctx.state);
  }
  if (ctx.district && ctx.district !== 'ALL' && ctx.district !== 'all') {
    params.set('district', ctx.district);
  }
  if (ctx.disease && ctx.disease !== 'ALL' && ctx.disease !== 'all') {
    params.set('disease', ctx.disease);
  }
  if (ctx.period) {
    params.set('period', ctx.period);
  }
  if (ctx.edition && target === 'stories') {
    params.set('edition', ctx.edition);
  }
  if (ctx.scope && target === 'stories') {
    params.set('scope', ctx.scope);
  } else if (target === 'stories') {
    if (ctx.period === 'w26-pilot') {
      params.set('scope', 'mh-w26-pilot');
    } else if (ctx.state === 'Maharashtra') {
      params.set('scope', 'mh-w1-w8');
    }
  }
  if (ctx.question && ctx.question.trim() && target === 'evidence') {
    params.set('q', ctx.question.trim());
  }

  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function parseEcosystemParams(search: string | URLSearchParams): EcosystemContext {
  const sp = typeof search === 'string' ? new URLSearchParams(search) : search;
  const rawPeriod = sp.get('period');
  const period: EcosystemPeriod | null =
    rawPeriod === 'w1-w8' || rawPeriod === 'w26-pilot' || rawPeriod === 'all' ? rawPeriod : null;

  const rawEdition = sp.get('edition');
  const edition: ReadingEdition | null =
    rawEdition === 'simple' || rawEdition === 'student' || rawEdition === 'research'
      ? rawEdition
      : null;

  const rawScope = sp.get('scope');
  const scope: ReportScope | null =
    rawScope === 'india-w1-w8' || rawScope === 'mh-w1-w8' || rawScope === 'mh-w26-pilot'
      ? rawScope
      : null;

  return {
    state: sp.get('state')?.trim() || null,
    district: sp.get('district')?.trim() || null,
    disease: sp.get('disease')?.trim() || null,
    period,
    edition,
    question: sp.get('q')?.trim() || null,
    scope,
  };
}

function medianOf(nums: number[]): number | null {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10
    : sorted[mid];
}

function topDiseaseName(rows: EnrichedOutbreakRecord[]): string | null {
  if (!rows.length) return null;
  const counts = new Map<string, number>();
  for (const r of rows) {
    counts.set(r.disease, (counts.get(r.disease) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = -1;
  for (const [d, c] of counts.entries()) {
    if (c > bestCount) {
      best = d;
      bestCount = c;
    }
  }
  return best;
}

function summarizeWindow(label: string, weeks: string, rows: EnrichedOutbreakRecord[]): PeriodWindowSummary {
  const lags = rows
    .map(r => r.reportingLagDays)
    .filter((v): v is number => v !== null && v >= 0);
  const districts = new Set(rows.map(r => `${r.state}::${r.district}`)).size;
  return {
    label,
    weeks,
    alerts: rows.length,
    cases: rows.reduce((s, r) => s + (r.cases ?? 0), 0),
    deaths: rows.reduce((s, r) => s + (r.deaths ?? 0), 0),
    districts,
    lateReported: rows.filter(r => r.isLateReported).length,
    medianLagDays: medianOf(lags),
    topDisease: topDiseaseName(rows),
  };
}

/**
 * Compares Weeks 1–4 vs Weeks 5–8 using observed IDSP records only.
 * Never infers causation or extrapolates unobserved weeks.
 */
export function computePeriodComparison(
  records: EnrichedOutbreakRecord[],
  stateFilter?: string | null,
  districtFilter?: string | null,
  diseaseFilter?: string | null
): PeriodComparison {
  const filtered = records.filter(r => {
    if (stateFilter && stateFilter !== 'ALL' && stateFilter !== 'all' && r.state !== stateFilter) {
      return false;
    }
    if (
      districtFilter &&
      districtFilter !== 'ALL' &&
      districtFilter !== 'all' &&
      r.district.toLowerCase() !== districtFilter.toLowerCase()
    ) {
      return false;
    }
    if (
      diseaseFilter &&
      diseaseFilter !== 'ALL' &&
      diseaseFilter !== 'all' &&
      r.disease.toLowerCase() !== diseaseFilter.toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  const earlyRows = filtered.filter(r => r.weekNumber >= 1 && r.weekNumber <= 8);
  const lateRows = filtered.filter(r => r.weekNumber >= 9 && r.weekNumber <= 13);

  const early = summarizeWindow('Earlier window', 'Wk 1–8', earlyRows);
  const late = summarizeWindow('Later window', 'Wk 9–13', lateRows);

  const alertsDelta = late.alerts - early.alerts;
  const casesDelta = late.cases - early.cases;
  const deathsDelta = late.deaths - early.deaths;

  let directionNote = 'No reported alerts in either window (Wk 1–13).';
  if (early.alerts > 0 || late.alerts > 0) {
    if (alertsDelta > 0) {
      directionNote = `Reported alerts increased by ${alertsDelta} in Wk 9–13 vs Wk 1–8 (note: 5-week vs 8-week span; reporting volume reflects both surveillance activity and transmission).`;
    } else if (alertsDelta < 0) {
      directionNote = `Reported alerts were ${Math.abs(alertsDelta)} lower in Wk 9–13 (5 weeks) vs Wk 1–8 (8 weeks); absence of reports does not confirm zero transmission.`;
    } else {
      directionNote = 'Alert count was identical across Wk 1–8 and Wk 9–13.';
    }
  }

  return {
    early,
    late,
    alertsDelta,
    casesDelta,
    deathsDelta,
    directionNote,
  };
}

export function buildRegionSummary(
  records: EnrichedOutbreakRecord[],
  state: string,
  district: string
): RegionSummary {
  const rows = records.filter(
    r => r.state === state && r.district.toLowerCase() === district.toLowerCase()
  );
  const lags = rows
    .map(r => r.reportingLagDays)
    .filter((v): v is number => v !== null && v >= 0);

  let underControl = 0;
  let underSurveillance = 0;
  let other = 0;
  for (const r of rows) {
    if (/under control/i.test(r.status)) underControl += 1;
    else if (/under surveillance/i.test(r.status)) underSurveillance += 1;
    else other += 1;
  }

  let census2011Population: number | null = null;
  let censusCaveat: string | null = null;
  let week26PilotAlerts: number | null = null;

  if (state === 'Maharashtra') {
    const resolved = lookupMaharashtraDistrict(district);
    if (resolved.matched) {
      census2011Population = resolved.combinedPopulation2011;
      censusCaveat =
        resolved.caveats.length > 0
          ? resolved.caveats.join(' ')
          : 'Census 2011 baseline only — do not compute 2026 incidence rates from 2011 population.';
    }
    const w26 = getWeek26CountForDistrict(district);
    week26PilotAlerts = w26.alertCount;
  }

  return {
    key: `${state}::${district}`,
    state,
    district,
    alerts: rows.length,
    cases: rows.reduce((s, r) => s + (r.cases ?? 0), 0),
    deaths: rows.reduce((s, r) => s + (r.deaths ?? 0), 0),
    lateReported: rows.filter(r => r.isLateReported).length,
    medianLagDays: medianOf(lags),
    topDisease: topDiseaseName(rows),
    diseaseCount: new Set(rows.map(r => r.disease)).size,
    statusBreakdown: { underControl, underSurveillance, other },
    census2011Population,
    censusCaveat,
    week26PilotAlerts,
    hasObservedData: rows.length > 0,
  };
}

export function compareRegions(
  records: EnrichedOutbreakRecord[],
  regionA: { state: string; district: string },
  regionB: { state: string; district: string }
) {
  const a = buildRegionSummary(records, regionA.state, regionA.district);
  const b = buildRegionSummary(records, regionB.state, regionB.district);
  return {
    a,
    b,
    alertsDiff: a.alerts - b.alerts,
    casesDiff: a.cases - b.cases,
    deathsDiff: a.deaths - b.deaths,
    note:
      !a.hasObservedData || !b.hasObservedData
        ? 'At least one selected district has zero extracted alerts in IDSP Wk 1–13. Missing or unreported alerts do not confirm zero disease risk.'
        : 'Raw alert and case counts are not population-standardized because official 2026 district denominators are unavailable.',
  };
}

export function buildDistrictIntelligenceProfile(params: {
  records: EnrichedOutbreakRecord[];
  state: string;
  district: string;
}): DistrictIntelligenceProfile {
  const summary = buildRegionSummary(params.records, params.state, params.district);
  const periodComparison = computePeriodComparison(params.records, params.state, params.district);
  const ids = ['surveillance-w1-w8', 'boundaries'];
  if (params.state === 'Maharashtra') {
    ids.push('mh-w26-pilot', 'mh-population-2011');
  }
  const provenance = ids
    .map(id => getLayerProvenance(id))
    .filter((p): p is LayerProvenance => p !== null);

  return {
    state: params.state,
    district: params.district,
    summary,
    periodComparison,
    provenance,
    missingDataCaveat: summary.hasObservedData
      ? null
      : `No outbreak alerts were extracted for ${params.district}, ${params.state} in IDSP Weeks 1–13. Zero reports in a weekly PDF bulletin do not establish that the district is disease-free.`,
  };
}

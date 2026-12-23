import datasetRegistryRaw from '../data/metadata/dataset-registry.json';
import week26PilotRaw from '../data/standardized/idsp-week26-mh-pilot.json';
import ncvbdcJeRaw from '../data/standardized/ncvbdc-je-2018-2026.json';
import dengueAuditRaw from '../data/standardized/dengue-mortality-audit.json';
import mhPopRaw from '../data/standardized/maharashtra-population-lgd.json';
import healthInfraRaw from '../data/standardized/health-infrastructure.json';
import washWaterRaw from '../data/standardized/wash-water-quality.json';
import envSourcesRaw from '../data/standardized/environmental-sources.json';
import {
  maskSentinelNull,
  resolveMaharashtraDistrictMeta,
  type MaharashtraDistrictMeta,
  type ResolvedDistrictResult,
} from '../utils/researchValidation';

export type DatasetStatus =
  | 'Verified source data'
  | 'Partially verified'
  | 'Historical data'
  | 'Derived indicator'
  | 'Forecast estimate'
  | 'Simulated demonstration data'
  | 'Data unavailable';

export interface DatasetRegistryEntry {
  datasetId: string;
  datasetName: string;
  domain: string;
  sourceOrganization: string;
  sourceUrl: string;
  publicationDate: string;
  referencePeriod: string;
  geographicCoverage: string;
  dataFormat: string;
  lastVerified: string;
  dataStatus: DatasetStatus;
  tier: string;
  localPath?: string;
  dataQualityNotes: string;
}

export interface NasaPowerDailyPoint {
  date: string;
  dateLabel: string;
  t2m: number | null;
  t2mMax: number | null;
  t2mMin: number | null;
  rh2m: number | null;
  precipMm: number | null;
  ws10m: number | null;
}

export interface NasaPowerResult {
  district: string;
  lat: number;
  lon: number;
  startDate: string;
  endDate: string;
  points: NasaPowerDailyPoint[];
  missingCellsMasked: number;
  fetchedAt: string;
}

export const datasetRegistry = datasetRegistryRaw as DatasetRegistryEntry[];
export const week26MhPilot = week26PilotRaw;
export const ncvbdcJeData = ncvbdcJeRaw;
export const dengueMortalityAudit = dengueAuditRaw;
export const maharashtraPopulationLgd = mhPopRaw;
export const healthInfrastructure = healthInfraRaw;
export const washWaterQuality = washWaterRaw;
export const environmentalSources = envSourcesRaw;

export function getDatasetRegistry(): DatasetRegistryEntry[] {
  return datasetRegistry;
}

export function getDatasetById(id: string): DatasetRegistryEntry | undefined {
  return datasetRegistry.find((d) => d.datasetId === id);
}

export function getRegistryDomains(): string[] {
  return Array.from(new Set(datasetRegistry.map((d) => d.domain))).sort();
}

export function lookupMaharashtraDistrict(name: string): ResolvedDistrictResult {
  return resolveMaharashtraDistrictMeta(name, maharashtraPopulationLgd.districts as MaharashtraDistrictMeta[]);
}

export function getWeek26CountForDistrict(districtQuery: string): {
  alertCount: number;
  totalCases: number;
  totalDeaths: number;
  records: typeof week26MhPilot.records;
} {
  const resolved = lookupMaharashtraDistrict(districtQuery);
  const targetNames = new Set(
    [
      districtQuery.toLowerCase(),
      resolved.officialName?.toLowerCase() ?? '',
      ...resolved.records.map((r) => r.officialName.toLowerCase()),
      ...resolved.records.flatMap((r) => r.legacyNames.map((n) => n.toLowerCase())),
    ].filter(Boolean)
  );

  const records = week26MhPilot.records.filter((r) => targetNames.has(r.district_name.toLowerCase()));
  return {
    alertCount: records.length,
    totalCases: records.reduce((s, r) => s + r.reported_cases, 0),
    totalDeaths: records.reduce((s, r) => s + r.reported_deaths, 0),
    records,
  };
}

/**
 * User-triggered read-only fetch to the public NASA POWER Daily API (CORS-enabled, no API key).
 * Strictly masks sentinel value -999 to null.
 */
export async function fetchNasaPowerDailyWeather(
  centroid: { district: string; lat: number; lon: number },
  startYmd: string,
  endYmd: string,
  signal?: AbortSignal
): Promise<NasaPowerResult> {
  const params = 'T2M,T2M_MAX,T2M_MIN,RH2M,PRECTOTCORR,WS10M';
  const url = `${environmentalSources.nasaPowerConfig.endpoint}?parameters=${params}&community=AG&longitude=${centroid.lon}&latitude=${centroid.lat}&start=${startYmd}&end=${endYmd}&format=JSON&time-standard=UTC`;

  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`NASA POWER returned HTTP ${response.status}. Try a slightly shorter date range or check network connectivity.`);
  }

  const json = (await response.json()) as {
    properties?: {
      parameter?: Record<string, Record<string, number>>;
    };
  };

  const p = json?.properties?.parameter;
  if (!p || !p.T2M) {
    throw new Error('Unexpected response format from NASA POWER daily endpoint.');
  }

  const dates = Object.keys(p.T2M).sort();
  let missingCellsMasked = 0;

  const maskAndCount = (raw: number | undefined): number | null => {
    if (raw === -999 || raw === -999.0) missingCellsMasked += 1;
    return maskSentinelNull(raw);
  };

  const points: NasaPowerDailyPoint[] = dates.map((d) => {
    const yyyy = d.slice(0, 4);
    const mm = d.slice(4, 6);
    const dd = d.slice(6, 8);
    return {
      date: `${yyyy}-${mm}-${dd}`,
      dateLabel: `${dd}/${mm}`,
      t2m: maskAndCount(p.T2M?.[d]),
      t2mMax: maskAndCount(p.T2M_MAX?.[d]),
      t2mMin: maskAndCount(p.T2M_MIN?.[d]),
      rh2m: maskAndCount(p.RH2M?.[d]),
      precipMm: maskAndCount(p.PRECTOTCORR?.[d]),
      ws10m: maskAndCount(p.WS10M?.[d]),
    };
  });

  return {
    district: centroid.district,
    lat: centroid.lat,
    lon: centroid.lon,
    startDate: startYmd,
    endDate: endYmd,
    points,
    missingCellsMasked,
    fetchedAt: new Date().toISOString(),
  };
}

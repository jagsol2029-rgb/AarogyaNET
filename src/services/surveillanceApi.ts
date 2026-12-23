import outbreaksRaw from '../data/processed/outbreaks.json';
import weeklySummariesRaw from '../data/processed/weekly-summaries.json';
import extractionAuditRaw from '../data/processed/extraction-audit.json';
import districtCentroidsRaw from '../data/processed/district-centroids.json';
import type {
  DistrictCentroid,
  EnrichedOutbreakRecord,
  ExtractionAudit,
  OutbreakRecord,
  WeeklySummary,
} from '../types/surveillance';
import { enrichRecords } from '../utils/analytics';

/**
 * Clean frontend service layer.
 * In a future backend-connected deployment, replace these local static JSON imports
 * with authenticated `fetch('/api/v1/...')` calls while keeping the exact same return types.
 */

const outbreaksTyped = outbreaksRaw as OutbreakRecord[];
const weeklySummariesTyped = weeklySummariesRaw as WeeklySummary[];
const extractionAuditTyped = extractionAuditRaw as ExtractionAudit;
const centroidsTyped = districtCentroidsRaw as Record<string, DistrictCentroid>;

let cachedEnriched: EnrichedOutbreakRecord[] | null = null;

export function getOutbreakRecordsSync(): EnrichedOutbreakRecord[] {
  if (!cachedEnriched) {
    cachedEnriched = enrichRecords(outbreaksTyped, centroidsTyped);
  }
  return cachedEnriched;
}

export async function fetchOutbreakRecords(): Promise<EnrichedOutbreakRecord[]> {
  return getOutbreakRecordsSync();
}

export function getOutbreakById(id: string): EnrichedOutbreakRecord | undefined {
  return getOutbreakRecordsSync().find(r => r.id === id);
}

export function getWeeklySummaries(): WeeklySummary[] {
  return weeklySummariesTyped;
}

export function getExtractionAudit(): ExtractionAudit {
  return extractionAuditTyped;
}

export function getDistrictCentroids(): Record<string, DistrictCentroid> {
  return centroidsTyped;
}

export async function fetchIndiaStatesGeoJson(): Promise<GeoJSON.FeatureCollection> {
  const res = await fetch('/maps/india-states.geojson');
  if (!res.ok) throw new Error(`Failed to load India state boundaries (HTTP ${res.status})`);
  return res.json();
}

export async function fetchIndiaDistrictsGeoJson(): Promise<GeoJSON.FeatureCollection> {
  const res = await fetch('/maps/india-districts.geojson');
  if (!res.ok) throw new Error(`Failed to load India district boundaries (HTTP ${res.status})`);
  return res.json();
}

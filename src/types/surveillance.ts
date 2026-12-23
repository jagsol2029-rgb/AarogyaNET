export type OfficialStatus = 'Under Surveillance' | 'Under Control' | string;

export type SeverityTier = 'baseline' | 'watchlist' | 'elevated' | 'critical';

export type AnalystDisposition =
  | 'unreviewed'
  | 'acknowledged'
  | 'escalated'
  | 'false_positive';

export interface OutbreakRecord {
  id: string;
  sequenceNumber: number;
  weekNumber: number;
  isLateReported: boolean;
  state: string;
  stateRaw: string;
  district: string;
  districtRaw: string;
  disease: string;
  diseaseRaw: string;
  cases: number | null;
  deaths: number | null;
  startDate: string | null;
  startDateIso: string | null;
  reportingDate: string | null;
  reportingDateIso: string | null;
  reportingLagDays: number | null;
  status: OfficialStatus;
  comments: string;
  ageGroup: string | null;
  labSummary: string;
  setting: string;
  sourcePageStart: number;
  sourcePageEnd: number;
  extractionFlags: string[];
}

export interface EnrichedOutbreakRecord extends OutbreakRecord {
  severity: SeverityTier;
  severityScore: number;
  severityReasons: string[];
  highConsequencePathogen: boolean;
  cfrPercent: number | null;
  lat: number | null;
  lng: number | null;
  geoResolution: string | null;
  geoNote?: string;
}

export interface WeeklySummary {
  weekNumber: number;
  periodLabel: string | null;
  statesSubmitted: number | null;
  nilReports: number | null;
  coverPage: number;
  startPage: number;
  endPage: number;
  chartPage: number | null;
  expectedTotalAlerts: number | null;
  extractedCount: number;
  onTimeCount: number;
  lateReportedCount: number;
  totalCases: number;
  totalDeaths: number;
  matchesChartCount: boolean | null;
}

export interface ExtractionAudit {
  sourceFileName: string;
  sourceAssetPath: string;
  pagesInspected: number;
  tablePagesParsed: number;
  weeksCovered: number[];
  recordsExtracted: number;
  expectedRecordsFromCharts: number;
  missingSequenceNumbers: number[];
  lateReportedRecords: number;
  totalCases: number;
  totalDeaths: number;
  uniqueStates: number;
  uniqueDistricts: number;
  uniqueDiseases: number;
  dateCoverage: {
    reportingPeriod: string;
    earliestOnsetDate: string | null;
    latestOnsetDate: string | null;
    earliestReportingDate: string | null;
    latestReportingDate: string | null;
  };
  missingFields: {
    casesMissing: number;
    deathsMissing: number;
    startDateMissing: number;
    reportingDateMissing: number;
    ageGroupUnextracted: number;
    commentsMissing: number;
  };
  anomalyCount: number;
  limitations: string[];
  generatedAtIso: string;
}

export interface DistrictCentroid {
  lat: number;
  lng: number;
  geoDistrict: string;
  geoState: string;
  resolution: string;
  note?: string;
}

export interface AnalystNote {
  id: string;
  outbreakId: string;
  text: string;
  authorLabel: string;
  createdAtIso: string;
}

export interface AnalystRecordState {
  disposition: AnalystDisposition;
  updatedAtIso: string;
  rationale?: string;
  notes: AnalystNote[];
}

export interface ActivityEvent {
  id: string;
  type: 'acknowledge' | 'escalate' | 'false_positive' | 'note' | 'filter_saved' | 'export';
  outbreakId?: string;
  summary: string;
  timestampIso: string;
}

export interface TriageFilters {
  search: string;
  week: string; // 'all' | '1'..'8'
  state: string;
  district: string;
  disease: string;
  status: string; // official status
  severity: string; // derived tier
  reportingMode: string; // 'all' | 'on_time' | 'late'
  disposition: string; // analyst review disposition
}

export interface SavedFilterPreset {
  id: string;
  name: string;
  filters: TriageFilters;
  createdAtIso: string;
}

export interface AnalystStoreState {
  version: number;
  records: Record<string, AnalystRecordState>;
  savedFilters: SavedFilterPreset[];
  recentlyViewed: string[];
  activityLog: ActivityEvent[];
  onboardingDismissed: boolean;
  lastReadActivityAtIso: string | null;
}

export type MapMetric =
  | 'outbreaks'
  | 'cases'
  | 'deaths'
  | 'severity_index'
  | 'incidence_100k'
  | 'admissions'
  | 'completeness';

export interface GraphNode {
  id: string;
  label: string;
  type: 'outbreak' | 'disease' | 'state' | 'district' | 'institution';
  subtitle: string;
  metrics: {
    cases?: number;
    deaths?: number;
    outbreaks?: number;
    severity?: SeverityTier;
  };
  outbreakId?: string;
  state?: string;
  district?: string;
  disease?: string;
  provenance: 'source' | 'derived';
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: 'confirmed_source' | 'derived_association' | 'hypothesized';
  label: string;
  weight: number;
  explanation: string;
}

export interface ScenarioParams {
  interventionDelayDays: number; // 0 to 14
  testingExpansionPct: number; // 0 to 60
  capacityBufferPct: number; // 0 to 50
  staffingReadinessPct: number; // 50 to 120
  advisoryAdherencePct: number; // 0 to 60
  mobilityReductionPct: number; // 0 to 40
}

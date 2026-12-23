import type {
  DistrictCentroid,
  EnrichedOutbreakRecord,
  ExtractionAudit,
  WeeklySummary,
} from '../types/surveillance';

export interface ExplainableInsight {
  id: string;
  category: 'volume' | 'priority' | 'reporting' | 'geography' | 'recurrence';
  title: string;
  observation: string;
  supportingIds: string[];
  reportingPeriod: string;
  geography: string;
  calculation: string;
  missingFields: string;
  dataQualityNote: string;
  interpretation: string;
  recommendedVerification: string;
  confidence: 'Observed (Direct PDF)' | 'Derived (Heuristic)' | 'Mixed (Observed + Derived)';
}

export interface TimelineWeekSnapshot {
  weekNumber: number;
  periodLabel: string;
  totalAlerts: number;
  onTimeAlerts: number;
  lateReportedAlerts: number;
  totalCases: number;
  totalDeaths: number;
  prevAlertsDelta: number | null;
  prevCasesDelta: number | null;
  prevCasesPctDelta: number | null;
  statesActive: number;
  districtsActive: number;
  topDiseases: { disease: string; alerts: number; cases: number }[];
  topStates: { state: string; alerts: number; cases: number }[];
  repeatCoOccurrences: {
    state: string;
    district: string;
    disease: string;
    currentWeekIds: string[];
    priorWeekNumbers: number[];
  }[];
  earliestOnset: string | null;
  latestOnset: string | null;
  expectedAlerts: number | null;
  statesSubmitted: number | null;
  nilReports: number | null;
}

export interface FieldCompletenessRow {
  field: string;
  label: string;
  present: number;
  missing: number;
  total: number;
  completenessPct: number;
  provenance: 'Observed' | 'Derived' | 'External GeoJSON';
  note: string;
}

export interface DataQualityReport {
  totalRecords: number;
  uniqueIds: number;
  duplicateIds: string[];
  fieldCompleteness: FieldCompletenessRow[];
  geoResolutionBreakdown: { resolution: string; count: number; pct: number }[];
  statusBreakdown: { status: string; count: number; pct: number }[];
  lateReportedCount: number;
  onTimeCount: number;
  medianLagDays: number | null;
  maxLagDays: number | null;
  unmappedDistricts: string[];
  repeatDistrictDiseasePairs: number;
}

export interface DataDictionaryEntry {
  field: string;
  label: string;
  type: string;
  provenance: 'Observed (IDSP PDF)' | 'Derived (Frontend)' | 'Reference GeoJSON' | 'Local Analyst State';
  nullable: boolean;
  description: string;
  example: string;
  limitation?: string;
}

export const DATA_DICTIONARY: DataDictionaryEntry[] = [
  {
    field: 'id',
    label: 'Unique Outbreak ID',
    type: 'string',
    provenance: 'Observed (IDSP PDF)',
    nullable: false,
    description: 'Official IDSP row identifier encoding state, district prefix, year, week, and sequential number.',
    example: 'WB/PAR/2026/3/76',
  },
  {
    field: 'weekNumber',
    label: 'IDSP Reporting Week',
    type: 'integer (1–13)',
    provenance: 'Observed (IDSP PDF)',
    nullable: false,
    description: 'Weekly bulletin issue number covering 29 Dec 2025 to 29 Mar 2026.',
    example: '3',
  },
  {
    field: 'isLateReported',
    label: 'Late-Reported Flag',
    type: 'boolean',
    provenance: 'Observed (IDSP PDF)',
    nullable: false,
    description: 'True for records published under the PDF section "Disease Outbreaks of Previous Weeks Reported Late".',
    example: 'true',
    limitation: 'Late-reported PDF tables structurally omit the Reporting Date column.',
  },
  {
    field: 'state',
    label: 'State / Union Territory',
    type: 'string',
    provenance: 'Observed (IDSP PDF)',
    nullable: false,
    description: 'Normalized State/UT name with PDF line-wrap artifacts cleaned (raw value preserved in stateRaw).',
    example: 'West Bengal',
  },
  {
    field: 'district',
    label: 'District',
    type: 'string',
    provenance: 'Observed (IDSP PDF)',
    nullable: false,
    description: 'Normalized District name from the source report (raw string preserved in districtRaw).',
    example: '24 Paraganas North',
  },
  {
    field: 'disease',
    label: 'Disease / Illness',
    type: 'string',
    provenance: 'Observed (IDSP PDF)',
    nullable: false,
    description: 'Reported illness or syndrome category, normalized for PDF line breaks.',
    example: 'Nipah Virus',
  },
  {
    field: 'cases',
    label: 'Reported Cases',
    type: 'integer | null',
    provenance: 'Observed (IDSP PDF)',
    nullable: true,
    description: 'Number of cases stated in the outbreak report row. Missing values are kept null rather than zeroed.',
    example: '2',
    limitation: 'Does not distinguish suspected vs lab-confirmed counts at the column level.',
  },
  {
    field: 'deaths',
    label: 'Reported Deaths',
    type: 'integer | null',
    provenance: 'Observed (IDSP PDF)',
    nullable: true,
    description: 'Number of deaths stated in the outbreak report row.',
    example: '1',
  },
  {
    field: 'startDateIso',
    label: 'Outbreak Start Date',
    type: 'ISO date (YYYY-MM-DD)',
    provenance: 'Observed (IDSP PDF)',
    nullable: true,
    description: 'Reported date of outbreak onset converted from DD-MM-YYYY format in the PDF.',
    example: '2026-01-13',
  },
  {
    field: 'reportingDateIso',
    label: 'Reporting Date',
    type: 'ISO date | null',
    provenance: 'Observed (IDSP PDF)',
    nullable: true,
    description: 'Date reported to IDSP surveillance system. Preserved as null for all 59 late-reported rows.',
    example: '2026-01-14',
    limitation: 'Absent in source PDF late-reported tables (59 of 529 rows).',
  },
  {
    field: 'reportingLagDays',
    label: 'Reporting Lag (Days)',
    type: 'integer | null',
    provenance: 'Derived (Frontend)',
    nullable: true,
    description: 'Calendar days between startDateIso and reportingDateIso when both dates exist.',
    example: '1',
  },
  {
    field: 'status',
    label: 'Official IDSP Status',
    type: 'string',
    provenance: 'Observed (IDSP PDF)',
    nullable: false,
    description: 'Exact government status from the PDF ("Under Surveillance" or "Under Control"). Never overwritten by local analyst actions.',
    example: 'Under Surveillance',
  },
  {
    field: 'comments',
    label: 'Comments & Action Taken',
    type: 'string',
    provenance: 'Observed (IDSP PDF)',
    nullable: false,
    description: 'Full field investigation narrative extracted from the PDF column.',
    example: 'District RRT investigated the outbreak...',
  },
  {
    field: 'ageGroup',
    label: 'Extracted Age Group',
    type: 'string | null',
    provenance: 'Derived (Frontend)',
    nullable: true,
    description: 'Regex-extracted age description from the narrative comments field when explicitly mentioned.',
    example: '25 years',
    limitation: '51 records do not state an extractable age range inside the comments text.',
  },
  {
    field: 'severity / severityScore',
    label: 'Triage Severity Heuristic',
    type: 'enum + integer (0–100)',
    provenance: 'Derived (Frontend)',
    nullable: false,
    description: 'Transparent decision-support score combining deaths, pathogen priority, case count, reporting lag, and status.',
    example: 'critical (88)',
    limitation: 'Heuristic triage aid only; not an official IDSP risk classification or diagnosis.',
  },
  {
    field: 'cfrPercent',
    label: 'Case Fatality Ratio (%)',
    type: 'number | null',
    provenance: 'Derived (Frontend)',
    nullable: true,
    description: 'Calculated as (deaths / cases) × 100 when cases > 0 and deaths is recorded.',
    example: '50.0%',
  },
  {
    field: 'lat / lng / geoResolution',
    label: 'District Centroid & Match Type',
    type: 'coordinates + enum',
    provenance: 'Reference GeoJSON',
    nullable: true,
    description: 'Approximate geographic centroid of the district polygon for map pin placement.',
    example: '22.69, 88.65 (exact_district_polygon)',
    limitation: 'Represents administrative district centers — never household or hospital coordinates.',
  },
  {
    field: 'disposition / notes',
    label: 'Local Analyst Review State',
    type: 'localStorage object',
    provenance: 'Local Analyst State',
    nullable: false,
    description: 'Browser-local analyst workflow state (Unreviewed / Acknowledged / Escalated / False Positive) and notes.',
    example: 'acknowledged',
    limitation: 'Stored only in the current browser; does not sync across users or modify official IDSP status.',
  },
];

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10
    : sorted[mid];
}

/**
 * Generates structured, strictly descriptive, explainable intelligence findings
 * grounded directly in real IDSP 2026 records. Never asserts causality from coincidence.
 */
export function generateExplainableInsights(
  records: EnrichedOutbreakRecord[],
  options?: { periodLabel?: string; maxItems?: number }
): ExplainableInsight[] {
  if (records.length === 0) return [];

  const periodLabel =
    options?.periodLabel ??
    (() => {
      const weeks = [...new Set(records.map(r => r.weekNumber))].sort((a, b) => a - b);
      if (weeks.length === 1) return `IDSP Week ${weeks[0]}`;
      if (weeks.length > 1) return `IDSP Weeks ${weeks[0]}–${weeks[weeks.length - 1]}`;
      return 'Selected period';
    })();

  const insights: ExplainableInsight[] = [];

  // 1. Highest-burden disease volume observation
  const byDisease = new Map<string, { alerts: number; cases: number; ids: string[] }>();
  for (const r of records) {
    const cur = byDisease.get(r.disease) ?? { alerts: 0, cases: 0, ids: [] };
    cur.alerts += 1;
    cur.cases += r.cases ?? 0;
    cur.ids.push(r.id);
    byDisease.set(r.disease, cur);
  }
  const topDiseaseByAlerts = [...byDisease.entries()].sort((a, b) => b[1].alerts - a[1].alerts)[0];
  const topDiseaseByCases = [...byDisease.entries()].sort((a, b) => b[1].cases - a[1].cases)[0];
  const totalCases = records.reduce((s, r) => s + (r.cases ?? 0), 0);

  if (topDiseaseByAlerts && topDiseaseByCases) {
    const alertShare = Math.round((topDiseaseByAlerts[1].alerts / records.length) * 1000) / 10;
    const caseShare = totalCases > 0 ? Math.round((topDiseaseByCases[1].cases / totalCases) * 1000) / 10 : 0;
    const sameTop = topDiseaseByAlerts[0] === topDiseaseByCases[0];
    insights.push({
      id: 'insight-volume',
      category: 'volume',
      title: `Leading reported condition: ${topDiseaseByCases[0]}`,
      observation: sameTop
        ? `${topDiseaseByCases[0]} accounts for both the highest alert count (${topDiseaseByAlerts[1].alerts} of ${records.length}, ${alertShare}%) and the highest reported case total (${topDiseaseByCases[1].cases.toLocaleString('en-IN')} of ${totalCases.toLocaleString('en-IN')}, ${caseShare}%).`
        : `${topDiseaseByAlerts[0]} generates the most alerts (${topDiseaseByAlerts[1].alerts}, ${alertShare}%), while ${topDiseaseByCases[0]} represents the largest reported case share (${topDiseaseByCases[1].cases.toLocaleString('en-IN')} cases, ${caseShare}%).`,
      supportingIds: topDiseaseByCases[1].ids.slice(0, 4),
      reportingPeriod: periodLabel,
      geography: `${new Set(records.map(r => r.state)).size} States/UTs, ${new Set(records.map(r => `${r.state}::${r.district}`)).size} districts`,
      calculation: 'Grouped sum of reported case counts and alert row counts across the filtered IDSP records.',
      missingFields: 'Population denominators and laboratory confirmation ratios are absent from summary columns.',
      dataQualityNote: 'Case totals sum raw PDF rows directly; suspected and confirmed cases are not split into separate columns.',
      interpretation: 'Higher alert counts reflect reporting frequency rather than relative community incidence per 100,000 residents.',
      recommendedVerification: 'Check district-level narrative comments for laboratory confirmation status before comparing severity across diseases.',
      confidence: 'Observed (Direct PDF)',
    });
  }

  // 2. Priority / mortality signal
  const fatalOrHighConseq = records
    .filter(r => (r.deaths ?? 0) > 0 || r.highConsequencePathogen)
    .sort((a, b) => (b.deaths ?? 0) - (a.deaths ?? 0) || b.severityScore - a.severityScore);

  if (fatalOrHighConseq.length > 0) {
    const totalDeaths = records.reduce((s, r) => s + (r.deaths ?? 0), 0);
    const statesHit = [...new Set(fatalOrHighConseq.map(r => r.state))];
    const topIds = fatalOrHighConseq.slice(0, 4).map(r => r.id);
    const lead = fatalOrHighConseq[0];
    insights.push({
      id: 'insight-priority',
      category: 'priority',
      title: `${fatalOrHighConseq.length} priority or fatal ${fatalOrHighConseq.length === 1 ? 'signal' : 'signals'} identified`,
      observation: `${totalDeaths} reported ${totalDeaths === 1 ? 'death' : 'deaths'} and ${fatalOrHighConseq.length} records involving fatalities or high-consequence pathogens (e.g., ${lead.disease} in ${lead.district}, ${lead.state}).`,
      supportingIds: topIds,
      reportingPeriod: periodLabel,
      geography: statesHit.slice(0, 5).join(', ') + (statesHit.length > 5 ? ` (+${statesHit.length - 5} more)` : ''),
      calculation: 'Filter where deaths > 0 OR disease matches priority pathogen list (Nipah, CCHF, Mpox, Rabies, Meningococcal, Zika, Cholera).',
      missingFields: 'Comorbidity profiles, hospitalization dates, and final mortality reconciliation are only partially noted in text comments.',
      dataQualityNote: 'Official status remains "Under Surveillance" or "Under Control" exactly as printed in the IDSP bulletin.',
      interpretation: 'Low-case high-consequence signals carry disproportionate response significance despite small shares of total case volume.',
      recommendedVerification: 'Open each cited Investigation Brief to confirm lab test facility, contact-tracing status, and follow-up updates.',
      confidence: 'Mixed (Observed + Derived)',
    });
  }

  // 3. Reporting timeliness & late-table share
  const lateRows = records.filter(r => r.isLateReported);
  const lags = records
    .map(r => r.reportingLagDays)
    .filter((d): d is number => d !== null && d >= 0);
  const medianLag = computeMedian(lags);

  if (records.length >= 1) {
    const latePct = Math.round((lateRows.length / records.length) * 1000) / 10;
    const sampleLateIds = lateRows.slice(0, 4).map(r => r.id);
    const delayedOnTime = records
      .filter(r => !r.isLateReported && r.reportingLagDays !== null && r.reportingLagDays >= 7)
      .sort((a, b) => (b.reportingLagDays ?? 0) - (a.reportingLagDays ?? 0));

    insights.push({
      id: 'insight-reporting',
      category: 'reporting',
      title: `Reporting timeliness: ${lateRows.length} late-table ${lateRows.length === 1 ? 'record' : 'records'} (${latePct}%)`,
      observation:
        medianLag !== null
          ? `Regular-table alerts show a median onset-to-reporting lag of ${medianLag} ${medianLag === 1 ? 'day' : 'days'} (n=${lags.length} paired dates); ${lateRows.length} records appear in the late-reported table without a reporting date, and ${delayedOnTime.length} regular alerts had a lag of 7+ days.`
          : `${lateRows.length} of ${records.length} records appear in the late-reported table without a reporting date; no paired dates are available to compute median lag.`,
      supportingIds: sampleLateIds.length > 0 ? sampleLateIds : delayedOnTime.slice(0, 3).map(r => r.id),
      reportingPeriod: periodLabel,
      geography:
        lateRows.length > 0
          ? [...new Set(lateRows.map(r => r.state))].slice(0, 4).join(', ')
          : 'All active reporting states in filter',
      calculation: 'Count of isLateReported rows divided by total filtered rows; median(reportingDateIso − startDateIso) for non-null pairs.',
      missingFields: `${lateRows.length} rows omit the Reporting Date column in the source PDF and are excluded from lag averages.`,
      dataQualityNote: 'Late-reported rows are never coerced to lag = 0 or assigned onset dates as reporting dates.',
      interpretation: 'Late reporting affects the apparent timing of weekly curves and can make prior weeks appear artificially lower until reconciled.',
      recommendedVerification: 'Cross-check onset dates of late-reported rows in the Timeline Explorer before drawing week-over-week trend conclusions.',
      confidence: 'Derived (Heuristic)',
    });
  }

  // 4. Geographic concentration & repeat district–disease co-occurrences
  const byState = new Map<string, { alerts: number; cases: number; ids: string[] }>();
  const byPair = new Map<string, EnrichedOutbreakRecord[]>();
  for (const r of records) {
    const st = byState.get(r.state) ?? { alerts: 0, cases: 0, ids: [] };
    st.alerts += 1;
    st.cases += r.cases ?? 0;
    st.ids.push(r.id);
    byState.set(r.state, st);

    const pk = `${r.state}::${r.district}::${r.disease}`;
    const list = byPair.get(pk) ?? [];
    list.push(r);
    byPair.set(pk, list);
  }
  const topState = [...byState.entries()].sort((a, b) => b[1].alerts - a[1].alerts)[0];
  const repeatPairs = [...byPair.entries()]
    .filter(([, list]) => list.length >= 2)
    .sort((a, b) => b[1].length - a[1].length);

  if (topState) {
    const stShare = Math.round((topState[1].alerts / records.length) * 1000) / 10;
    const leadRepeat = repeatPairs[0];
    insights.push({
      id: 'insight-geography',
      category: 'geography',
      title: `Highest reporting volume: ${topState[0]} (${topState[1].alerts} alerts)`,
      observation: `${topState[0]} submits ${stShare}% of filtered alerts (${topState[1].cases.toLocaleString('en-IN')} reported cases). Across the filtered set, ${repeatPairs.length} district–disease combinations appear 2 or more times${leadRepeat ? `, led by ${leadRepeat[1][0].district} (${leadRepeat[1][0].disease}, ${leadRepeat[1].length} alerts)` : ''}.`,
      supportingIds: leadRepeat ? leadRepeat[1].slice(0, 4).map(r => r.id) : topState[1].ids.slice(0, 4),
      reportingPeriod: periodLabel,
      geography: leadRepeat ? `${leadRepeat[1][0].district}, ${leadRepeat[1][0].state}` : topState[0],
      calculation: 'Alert share by State/UT and grouping by identical (state, district, disease) tuples.',
      missingFields: 'Non-reporting states are not named on PDF cover sheets; absence of alerts does not indicate zero disease activity.',
      dataQualityNote: 'IDSP PDFs do not carry a persistent cross-week outbreak linkage ID.',
      interpretation: 'Higher state alert totals may reflect stronger surveillance sensitivity and reporting diligence rather than higher underlying risk. Repeat district–disease rows indicate co-occurrence, not confirmed transmission linkage.',
      recommendedVerification: 'Compare sub-district village names and dates across repeated district briefs to check whether alerts are distinct events.',
      confidence: 'Mixed (Observed + Derived)',
    });
  }

  return insights.slice(0, options?.maxItems ?? 4);
}

/**
 * Computes a complete analytical snapshot for a single IDSP reporting week
 * with week-over-week deltas and explicit repeat co-occurrence detection.
 */
export function buildTimelineWeekSnapshot(
  allRecords: EnrichedOutbreakRecord[],
  summaries: WeeklySummary[],
  weekNumber: number
): TimelineWeekSnapshot {
  const current = allRecords.filter(r => r.weekNumber === weekNumber);
  const prev = weekNumber > 1 ? allRecords.filter(r => r.weekNumber === weekNumber - 1) : [];
  const summary = summaries.find(s => s.weekNumber === weekNumber);

  const totalCases = current.reduce((s, r) => s + (r.cases ?? 0), 0);
  const totalDeaths = current.reduce((s, r) => s + (r.deaths ?? 0), 0);
  const onTimeAlerts = current.filter(r => !r.isLateReported).length;
  const lateReportedAlerts = current.filter(r => r.isLateReported).length;

  const prevTotalCases = prev.reduce((s, r) => s + (r.cases ?? 0), 0);
  const hasPrev = weekNumber > 1;
  const prevCasesDelta = hasPrev ? totalCases - prevTotalCases : null;
  const prevCasesPctDelta =
    hasPrev && prevTotalCases > 0
      ? Math.round(((totalCases - prevTotalCases) / prevTotalCases) * 1000) / 10
      : null;

  const diseaseMap = new Map<string, { alerts: number; cases: number }>();
  const stateMap = new Map<string, { alerts: number; cases: number }>();
  for (const r of current) {
    const dm = diseaseMap.get(r.disease) ?? { alerts: 0, cases: 0 };
    dm.alerts += 1;
    dm.cases += r.cases ?? 0;
    diseaseMap.set(r.disease, dm);

    const sm = stateMap.get(r.state) ?? { alerts: 0, cases: 0 };
    sm.alerts += 1;
    sm.cases += r.cases ?? 0;
    stateMap.set(r.state, sm);
  }

  // Detect repeat (state, district, disease) co-occurrences with earlier weeks
  const priorLookup = new Map<string, Set<number>>();
  for (const r of allRecords) {
    if (r.weekNumber < weekNumber) {
      const k = `${r.state}::${r.district}::${r.disease}`;
      const set = priorLookup.get(k) ?? new Set<number>();
      set.add(r.weekNumber);
      priorLookup.set(k, set);
    }
  }

  const repeatMap = new Map<
    string,
    { state: string; district: string; disease: string; currentWeekIds: string[]; priorWeekNumbers: number[] }
  >();
  for (const r of current) {
    const k = `${r.state}::${r.district}::${r.disease}`;
    const priorWeeks = priorLookup.get(k);
    if (priorWeeks && priorWeeks.size > 0) {
      const existing = repeatMap.get(k);
      if (existing) {
        existing.currentWeekIds.push(r.id);
      } else {
        repeatMap.set(k, {
          state: r.state,
          district: r.district,
          disease: r.disease,
          currentWeekIds: [r.id],
          priorWeekNumbers: [...priorWeeks].sort((a, b) => a - b),
        });
      }
    }
  }

  const onsets = current
    .map(r => r.startDateIso)
    .filter((d): d is string => Boolean(d))
    .sort();

  return {
    weekNumber,
    periodLabel: summary?.periodLabel ?? `Week ${weekNumber}`,
    totalAlerts: current.length,
    onTimeAlerts,
    lateReportedAlerts,
    totalCases,
    totalDeaths,
    prevAlertsDelta: hasPrev ? current.length - prev.length : null,
    prevCasesDelta,
    prevCasesPctDelta,
    statesActive: stateMap.size,
    districtsActive: new Set(current.map(r => `${r.state}::${r.district}`)).size,
    topDiseases: [...diseaseMap.entries()]
      .map(([disease, v]) => ({ disease, alerts: v.alerts, cases: v.cases }))
      .sort((a, b) => b.alerts - a.alerts || b.cases - a.cases)
      .slice(0, 8),
    topStates: [...stateMap.entries()]
      .map(([state, v]) => ({ state, alerts: v.alerts, cases: v.cases }))
      .sort((a, b) => b.cases - a.cases || b.alerts - a.alerts)
      .slice(0, 8),
    repeatCoOccurrences: [...repeatMap.values()].sort(
      (a, b) => b.priorWeekNumbers.length - a.priorWeekNumbers.length
    ),
    earliestOnset: onsets[0] ?? null,
    latestOnset: onsets[onsets.length - 1] ?? null,
    expectedAlerts: summary?.expectedTotalAlerts ?? null,
    statesSubmitted: summary?.statesSubmitted ?? null,
    nilReports: summary?.nilReports ?? null,
  };
}

/**
 * Computes field completeness, duplicate IDs, geographic resolution coverage,
 * and status breakdowns for the Data Quality & Trust Centre.
 */
export function buildDataQualityReport(
  records: EnrichedOutbreakRecord[],
  centroids: Record<string, DistrictCentroid>,
  audit: ExtractionAudit
): DataQualityReport {
  const total = records.length;
  const seen = new Map<string, number>();
  for (const r of records) {
    seen.set(r.id, (seen.get(r.id) ?? 0) + 1);
  }
  const duplicateIds = [...seen.entries()].filter(([, c]) => c > 1).map(([id]) => id);

  const countPresent = (fn: (r: EnrichedOutbreakRecord) => boolean) => records.filter(fn).length;
  const makeRow = (
    field: string,
    label: string,
    present: number,
    provenance: FieldCompletenessRow['provenance'],
    note: string
  ): FieldCompletenessRow => ({
    field,
    label,
    present,
    missing: total - present,
    total,
    completenessPct: total > 0 ? Math.round((present / total) * 1000) / 10 : 0,
    provenance,
    note,
  });

  const fieldCompleteness: FieldCompletenessRow[] = [
    makeRow('id', 'Unique Outbreak ID', countPresent(r => Boolean(r.id)), 'Observed', 'Primary row identifier from IDSP PDF.'),
    makeRow('cases', 'Reported Cases', countPresent(r => r.cases !== null), 'Observed', 'Zero missing numeric case counts.'),
    makeRow('deaths', 'Reported Deaths', countPresent(r => r.deaths !== null), 'Observed', 'Zero missing numeric death counts.'),
    makeRow('startDateIso', 'Onset / Start Date', countPresent(r => Boolean(r.startDateIso)), 'Observed', 'Converted to ISO YYYY-MM-DD.'),
    makeRow(
      'reportingDateIso',
      'Reporting Date',
      countPresent(r => Boolean(r.reportingDateIso)),
      'Observed',
      `Structurally omitted on ${audit.lateReportedRecords} late-reported rows in source PDF.`
    ),
    makeRow('comments', 'Comments & Action Taken', countPresent(r => r.comments.trim().length > 0), 'Observed', 'Full field action text preserved.'),
    makeRow(
      'ageGroup',
      'Age Group (Extracted)',
      countPresent(r => Boolean(r.ageGroup)),
      'Derived',
      'Extracted via pattern matching from narrative comments; not a standalone PDF column.'
    ),
    makeRow(
      'lat/lng',
      'District Coordinates',
      countPresent(r => r.lat !== null && r.lng !== null),
      'External GeoJSON',
      'Resolved via district polygon centroids or documented HQ fallback.'
    ),
  ];

  // Geo resolution counts across unique districts referenced in records
  const distKeys = [...new Set(records.map(r => `${r.state}::${r.district}`))];
  const resMap = new Map<string, number>();
  const unmappedDistricts: string[] = [];
  for (const k of distKeys) {
    const c = centroids[k];
    if (!c) {
      unmappedDistricts.push(k.replace('::', ' — '));
      resMap.set('unmapped', (resMap.get('unmapped') ?? 0) + 1);
    } else {
      resMap.set(c.resolution, (resMap.get(c.resolution) ?? 0) + 1);
    }
  }
  const geoResolutionBreakdown = [...resMap.entries()]
    .map(([resolution, count]) => ({
      resolution,
      count,
      pct: distKeys.length > 0 ? Math.round((count / distKeys.length) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const statusMap = new Map<string, number>();
  for (const r of records) {
    statusMap.set(r.status, (statusMap.get(r.status) ?? 0) + 1);
  }
  const statusBreakdown = [...statusMap.entries()]
    .map(([status, count]) => ({
      status,
      count,
      pct: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const lags = records
    .map(r => r.reportingLagDays)
    .filter((d): d is number => d !== null && d >= 0);

  const pairCounts = new Map<string, number>();
  for (const r of records) {
    const pk = `${r.state}::${r.district}::${r.disease}`;
    pairCounts.set(pk, (pairCounts.get(pk) ?? 0) + 1);
  }

  return {
    totalRecords: total,
    uniqueIds: seen.size,
    duplicateIds,
    fieldCompleteness,
    geoResolutionBreakdown,
    statusBreakdown,
    lateReportedCount: records.filter(r => r.isLateReported).length,
    onTimeCount: records.filter(r => !r.isLateReported).length,
    medianLagDays: computeMedian(lags),
    maxLagDays: lags.length > 0 ? Math.max(...lags) : null,
    unmappedDistricts,
    repeatDistrictDiseasePairs: [...pairCounts.values()].filter(c => c >= 2).length,
  };
}

import type { EnrichedOutbreakRecord } from '../types/surveillance';
import type { DatasetRegistryEntry } from '../services/researchDataService';
import type { ThemeId } from '../theme/designTokens';
import {
  selectActionsForDiseases,
  selectGuidanceForDisease,
  type GovernmentGuidanceItem,
  type ResponseActionItem,
  type ReviewStatus,
} from './evidenceEngine';

export type ReadingEdition = 'simple' | 'student' | 'research';
export type ReportScope = 'india-w1-w8' | 'mh-w1-w8' | 'mh-w26-pilot';
export type ReportOrientation = 'portrait' | 'portrait-plus-landscape-tables';
export type ClaimCategory =
  | 'observed_fact'
  | 'calculated_result'
  | 'historical_comparison'
  | 'scientific_interpretation'
  | 'hypothesis'
  | 'unknown_information';

export interface ClaimItem {
  id: string;
  category: ClaimCategory;
  statement: string;
  basis: string;
  causationNote: string;
}

export const CLAIM_CATEGORY_META: Record<
  ClaimCategory,
  { label: string; color: string; bg: string; border: string; description: string }
> = {
  observed_fact: {
    label: 'Observed fact',
    color: '#2B6A5B',
    bg: '#E6F1ED',
    border: '#B8D4CA',
    description: 'Directly recorded in official IDSP/NCVBDC surveillance documents without transformation.',
  },
  calculated_result: {
    label: 'Calculated result',
    color: '#1E4D6B',
    bg: '#E6EFF4',
    border: '#B6CDD9',
    description: 'Deterministic arithmetic derived solely from verified observed records (paired dates only).',
  },
  historical_comparison: {
    label: 'Historical comparison',
    color: '#3B5B78',
    bg: '#EBF1F6',
    border: '#BDD0DF',
    description: 'Cross-period comparison against earlier official windows (e.g., Wk 1–4 vs Wk 5–8 or NCVBDC JE 2018–2026).',
  },
  scientific_interpretation: {
    label: 'Scientific interpretation',
    color: '#5B4B8A',
    bg: '#F1EEF8',
    border: '#CFC6E4',
    description: 'Domain context aligned with official guidance and peer-reviewed epidemiology; correlation does not prove causation.',
  },
  hypothesis: {
    label: 'Hypothesis',
    color: '#8A5300',
    bg: '#FBF3E4',
    border: '#DFC7A0',
    description: 'Plausible explanation requiring local laboratory, entomological, or field investigation to confirm.',
  },
  unknown_information: {
    label: 'Unknown information',
    color: '#4A5560',
    bg: '#EFECE6',
    border: '#CFC9BE',
    description: 'Data missing, blank, restricted, or not yet collected. Missing never means safe or zero.',
  },
};

export interface ReportConfig {
  title: string;
  scope: ReportScope;
  stateFilter: string; // 'ALL' or exact state
  districtFilter: string; // 'ALL' or exact district
  diseaseFilter: string; // 'ALL' or exact disease
  edition: ReadingEdition;
  themeId: ThemeId;
  orientation: ReportOrientation;
  reviewStatus: ReviewStatus;
  includeWideTable: boolean;
  includeEnvironmentalContext: boolean;
  includeHistoricalJe: boolean;
  includeEvidenceOptions: boolean;
  includeGlossary: boolean;
}

export interface WeekChartDatum {
  label: string;
  alerts: number;
  cases: number;
  deaths: number;
  lateAlerts: number;
}

export interface DiseaseChartDatum {
  disease: string;
  alerts: number;
  cases: number;
  deaths: number;
}

export interface StateBreakdownRow {
  state: string;
  alerts: number;
  districts: number;
  cases: number;
  deaths: number;
  lateAlerts: number;
}

export interface GlossaryEntry {
  term: string;
  simple: string;
  student: string;
  research: string;
}

export interface ReportRow {
  id: string;
  weekLabel: string;
  state: string;
  district: string;
  disease: string;
  cases: number | null;
  deaths: number | null;
  onsetDate: string | null;
  reportDate: string | null;
  lagDays: number | null;
  status: string;
  note: string;
}

export interface HistoricalJeInput {
  years: string[];
  states: Array<{
    state: string;
    series: Array<{
      year: string;
      cases: number | null;
      deaths: number | null;
      flag?: string;
      provisional?: boolean;
    }>;
  }>;
  referenceNote: string;
}

export interface ReportPilotInput {
  reportingWindow: string;
  bulletinHeadlineAlerts: number;
  bulletinChartSumAlerts: number;
  records: Array<{
    record_id: string;
    state_name: string;
    district_name: string;
    disease_name: string;
    reported_cases: number;
    reported_deaths: number;
    outbreak_start_date: string;
    reporting_date: string;
    reporting_delay_days: number;
    current_status: string;
    key_lab_or_cause: string;
  }>;
}

export interface CompiledReport {
  generatedAtIso: string;
  config: ReportConfig;
  scopeLabel: string;
  periodLabel: string;
  nonAggregableWarning: string | null;
  /** Strictly identical numerical figures across Simple, Student, and Research editions. */
  metrics: {
    alertCount: number;
    totalCases: number;
    totalDeaths: number;
    statesCount: number;
    districtsCount: number;
    diseasesCount: number;
    lateReportedCount: number;
    medianLagDays: number | null;
    maxLagDays: number | null;
    nullReportDateCount: number;
    topDiseaseName: string;
    topDiseaseAlerts: number;
    topStateName: string;
    topStateCases: number;
  };
  narrative: {
    editionLabel: string;
    audienceLabel: string;
    whyThisMatters: string;
    executiveSummary: string[];
    interpretation: string[];
    keyFindings: string[];
    limitations: string[];
  };
  claims: ClaimItem[];
  weeklySeries: WeekChartDatum[];
  diseaseBreakdown: DiseaseChartDatum[];
  stateBreakdown: StateBreakdownRow[];
  rows: ReportRow[];
  historicalJe: HistoricalJeInput | null;
  guidanceLinks: GovernmentGuidanceItem[];
  responseOptions: ResponseActionItem[];
  glossary: GlossaryEntry[];
  sources: Array<{
    id: string;
    title: string;
    organization: string;
    referencePeriod: string;
    url: string;
    status: string;
  }>;
}

export const EDITION_META: Record<
  ReadingEdition,
  { label: string; ages: string; subtitle: string; fontNote: string }
> = {
  simple: {
    label: 'Simple Edition',
    ages: 'Ages 10–13',
    subtitle: 'Clear everyday language with identical verified numbers',
    fontNote: 'Nunito Sans body prose for approachable youth reading',
  },
  student: {
    label: 'Student Edition',
    ages: 'Ages 14–16',
    subtitle: 'School-science depth explaining patterns, labs & data limits',
    fontNote: 'Source Sans 3 body prose with Manrope headings',
  },
  research: {
    label: 'Research Edition',
    ages: 'Ages 17–19 & Adult',
    subtitle: 'Technical surveillance audit with provenance & caveats',
    fontNote: 'Source Sans 3 body prose + IBM Plex Mono metadata',
  },
};

const CORE_GLOSSARY: GlossaryEntry[] = [
  {
    term: 'Outbreak Alert (IDSP)',
    simple: 'A report sent by health workers when more people than usual get sick in one area.',
    student: 'An official cluster or unusual disease event recorded by district health teams for investigation under IDSP.',
    research: 'A district-level surveillance event logged in IDSP Weekly Outbreak Reports with a unique identifier, case/death counts, status, and RRT action summary.',
  },
  {
    term: 'Reporting Lag',
    simple: 'How many days passed between people first getting sick and the report being filed.',
    student: 'The number of days between the outbreak start date and the official reporting date. Missing dates are left blank, not counted as zero.',
    research: 'Elapsed calendar days (reportingDate - onsetDate) for paired dates only. Late-reported tables omitting reportingDate are preserved as null to prevent survivorship/imputation bias.',
  },
  {
    term: 'NOT_REPORTED / Null',
    simple: 'Information that is missing from the official sheet. It does NOT mean zero people were sick.',
    student: 'A blank or unavailable cell kept explicitly missing so charts and averages do not mistakenly treat unknown data as zero.',
    research: 'Sentinel/blank preservation rule: missing cells (e.g., West Bengal JE 2020–2026 or NASA POWER -999) map to null and render with line gaps/hatched stone rather than zero.',
  },
  {
    term: 'Vector-Borne Disease',
    simple: 'An illness spread by insects such as mosquitoes or ticks.',
    student: 'Diseases such as dengue, chikungunya, malaria, and Japanese encephalitis transmitted to humans by mosquito or tick vectors.',
    research: 'Infectious syndromes mediated by arthropod vectors whose incidence correlates with lagged temperature, humidity, rainfall, and breeding-site indices (HI/CI/BI).',
  },
  {
    term: 'MCCD vs Programme Deaths',
    simple: 'Two different government death lists that count sickness differently, so their totals can be very different.',
    student: 'Medical Certification of Cause of Death (MCCD) hospital records often show higher dengue deaths than programme surveillance counts due to reporting scope differences.',
    research: '2023 reconciliation shows MCCD records 3,254 dengue deaths nationally vs 485 in NCVBDC surveillance (6.7× gap; 8.9× in Maharashtra). Raw surveillance CFR must never be used to rank jurisdictions.',
  },
  {
    term: 'Rapid Response Team (RRT)',
    simple: 'A local team of doctors and health helpers who visit quickly to check sickness and help families.',
    student: 'District or block teams deployed to investigate reported outbreaks, collect lab samples, chlorinate water, and guide communities.',
    research: 'Multidisciplinary field investigation unit under IDSP tasked with active case search, line-listing, specimen referral to DPHL/VRDL/NIV, and immediate containment.',
  },
];

function computeMedian(nums: number[]): number | null {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10
    : sorted[mid];
}

export function compileReport(params: {
  config: ReportConfig;
  outbreaks: EnrichedOutbreakRecord[];
  week26Pilot: ReportPilotInput;
  jeData: HistoricalJeInput;
  registry: DatasetRegistryEntry[];
}): CompiledReport {
  const { config, outbreaks, week26Pilot, jeData, registry } = params;

  const isW26Pilot = config.scope === 'mh-w26-pilot';
  const rows: ReportRow[] = [];
  let scopeLabel = 'India — IDSP 2026 (Weeks 1–13)';
  let periodLabel = '29 Dec 2025 – 29 Mar 2026 (Weeks 1–13)';
  let nonAggregableWarning: string | null = null;
  let lateReportedCount = 0;

  if (isW26Pilot) {
    scopeLabel = 'Maharashtra Pilot — IDSP Week 26, 2026 (Separate Extract)';
    periodLabel = week26Pilot.reportingWindow;
    nonAggregableWarning = `Strictly isolated from Weeks 1–13 baseline data. Cover headline lists ${week26Pilot.bulletinHeadlineAlerts} alerts while disease chart bars sum to ${week26Pilot.bulletinChartSumAlerts} (+15 discrepancy); sequence ID MH/???/2026/26/1042 is missing in the PDF.`;

    for (const r of week26Pilot.records) {
      if (config.districtFilter !== 'ALL' && r.district_name !== config.districtFilter) continue;
      if (config.diseaseFilter !== 'ALL' && r.disease_name !== config.diseaseFilter) continue;
      rows.push({
        id: r.record_id,
        weekLabel: 'Wk 26',
        state: r.state_name,
        district: r.district_name,
        disease: r.disease_name,
        cases: r.reported_cases,
        deaths: r.reported_deaths,
        onsetDate: r.outbreak_start_date,
        reportDate: r.reporting_date,
        lagDays: r.reporting_delay_days,
        status: r.current_status,
        note: r.key_lab_or_cause,
      });
    }
  } else {
    const scopeRecords = outbreaks.filter(r => {
      if (config.scope === 'mh-w1-w8' && r.state !== 'Maharashtra') return false;
      if (config.scope === 'india-w1-w8' && config.stateFilter !== 'ALL' && r.state !== config.stateFilter) return false;
      if (config.districtFilter !== 'ALL' && r.district !== config.districtFilter) return false;
      if (config.diseaseFilter !== 'ALL' && r.disease !== config.diseaseFilter) return false;
      return true;
    });

    if (config.scope === 'mh-w1-w8') {
      scopeLabel = 'Maharashtra — IDSP 2026 (Weeks 1–13)';
    } else if (config.stateFilter !== 'ALL') {
      scopeLabel = `${config.stateFilter} — IDSP 2026 (Weeks 1–13)`;
    }
    if (config.districtFilter !== 'ALL') {
      scopeLabel += ` · ${config.districtFilter}`;
    }
    if (config.diseaseFilter !== 'ALL') {
      scopeLabel += ` · ${config.diseaseFilter}`;
    }

    for (const r of scopeRecords) {
      if (r.isLateReported) lateReportedCount += 1;
      rows.push({
        id: r.id,
        weekLabel: `Wk ${r.weekNumber}`,
        state: r.state,
        district: r.district,
        disease: r.disease,
        cases: r.cases,
        deaths: r.deaths,
        onsetDate: r.startDateIso ?? r.startDate,
        reportDate: r.reportingDateIso ?? r.reportingDate,
        lagDays: r.reportingLagDays,
        status: r.status,
        note: r.comments ? r.comments.slice(0, 180) : 'No narrative note recorded',
      });
    }
  }

  // Compute strictly identical numerical KPIs used across all 3 editions
  const totalCases = rows.reduce((s, r) => s + (r.cases ?? 0), 0);
  const totalDeaths = rows.reduce((s, r) => s + (r.deaths ?? 0), 0);
  const statesSet = new Set(rows.map(r => r.state));
  const districtsSet = new Set(rows.map(r => `${r.state}::${r.district}`));
  const diseasesSet = new Set(rows.map(r => r.disease));
  const lags = rows.map(r => r.lagDays).filter((v): v is number => v !== null && v >= 0);
  const nullReportDateCount = rows.filter(r => !r.reportDate).length;

  // Weekly series
  const weekMap = new Map<string, WeekChartDatum>();
  for (const r of rows) {
    const prev = weekMap.get(r.weekLabel) ?? {
      label: r.weekLabel,
      alerts: 0,
      cases: 0,
      deaths: 0,
      lateAlerts: 0,
    };
    prev.alerts += 1;
    prev.cases += r.cases ?? 0;
    prev.deaths += r.deaths ?? 0;
    if (!r.reportDate) prev.lateAlerts += 1;
    weekMap.set(r.weekLabel, prev);
  }
  const weeklySeries = Array.from(weekMap.values()).sort((a, b) => {
    const na = Number(a.label.replace(/\D/g, '')) || 0;
    const nb = Number(b.label.replace(/\D/g, '')) || 0;
    return na - nb;
  });

  // Disease breakdown
  const diseaseMap = new Map<string, DiseaseChartDatum>();
  for (const r of rows) {
    const prev = diseaseMap.get(r.disease) ?? {
      disease: r.disease,
      alerts: 0,
      cases: 0,
      deaths: 0,
    };
    prev.alerts += 1;
    prev.cases += r.cases ?? 0;
    prev.deaths += r.deaths ?? 0;
    diseaseMap.set(r.disease, prev);
  }
  const diseaseBreakdown = Array.from(diseaseMap.values()).sort(
    (a, b) => b.alerts - a.alerts || b.cases - a.cases
  );

  // State breakdown
  const stateMap = new Map<string, { alerts: number; districts: Set<string>; cases: number; deaths: number; lateAlerts: number }>();
  for (const r of rows) {
    const prev = stateMap.get(r.state) ?? {
      alerts: 0,
      districts: new Set<string>(),
      cases: 0,
      deaths: 0,
      lateAlerts: 0,
    };
    prev.alerts += 1;
    prev.districts.add(r.district);
    prev.cases += r.cases ?? 0;
    prev.deaths += r.deaths ?? 0;
    if (!r.reportDate) prev.lateAlerts += 1;
    stateMap.set(r.state, prev);
  }
  const stateBreakdown: StateBreakdownRow[] = Array.from(stateMap.entries())
    .map(([state, v]) => ({
      state,
      alerts: v.alerts,
      districts: v.districts.size,
      cases: v.cases,
      deaths: v.deaths,
      lateAlerts: v.lateAlerts,
    }))
    .sort((a, b) => b.cases - a.cases || b.alerts - a.alerts);

  const topDisease = diseaseBreakdown[0] ?? { disease: 'None in filter', alerts: 0, cases: 0, deaths: 0 };
  const topState = stateBreakdown[0] ?? { state: 'None in filter', cases: 0, alerts: 0, districts: 0, deaths: 0, lateAlerts: 0 };
  const medianLagDays = computeMedian(lags);
  const maxLagDays = lags.length ? Math.max(...lags) : null;

  const fmt = (n: number) => new Intl.NumberFormat('en-IN').format(n);
  const pl = (n: number, singular: string, pluralForm: string) => (n === 1 ? singular : pluralForm);
  const fmtDays = (n: number) => `${n} ${pl(n, 'day', 'days')}`;

  // Build edition-specific narrative using the EXACT same numerical figures
  const narrativeByEdition: Record<ReadingEdition, CompiledReport['narrative']> = {
    simple: {
      editionLabel: EDITION_META.simple.label,
      audienceLabel: EDITION_META.simple.ages,
      whyThisMatters: `Spotting ${topDisease.disease} and other illness clusters early helps families, schools, and local clinics keep people safe. It also shows where more clean-water checks, vaccines, or reporting help may be needed.`,
      executiveSummary: [
        `During ${periodLabel}, health teams sent ${fmt(rows.length)} outbreak ${pl(rows.length, 'report', 'reports')} from ${statesSet.size} ${pl(statesSet.size, 'state/UT', 'states/UTs')} and ${districtsSet.size} ${pl(districtsSet.size, 'district', 'districts')}.`,
        `Across these reports, ${fmt(totalCases)} ${pl(totalCases, 'person', 'people')} became sick and ${fmt(totalDeaths)} ${pl(totalDeaths, 'person', 'people')} sadly died. The sickness reported most often was ${topDisease.disease} (${fmt(topDisease.alerts)} ${pl(topDisease.alerts, 'report', 'reports')}).`,
        `${topState.state} had the largest number of reported cases (${fmt(topState.cases)} ${pl(topState.cases, 'case', 'cases')}). This report helps communities and health teams spot patterns early — it does not replace doctors.`,
      ],
      interpretation: [
        `Most reports were sent quickly: the middle waiting time between sickness starting and reporting was ${medianLagDays !== null ? fmtDays(medianLagDays) : 'not recorded'}.`,
        nullReportDateCount > 0
          ? `${fmt(nullReportDateCount)} older ${pl(nullReportDateCount, 'report', 'reports')} arrived late without a report date, so ${pl(nullReportDateCount, 'it is', 'they are')} kept blank instead of guessing zero.`
          : 'All reports in this view include a printed reporting date.',
        'When a place shows no report, it does not always mean zero sickness — sometimes fewer tests or reports arrived from that place.',
      ],
      keyFindings: [
        `${fmt(rows.length)} total outbreak ${pl(rows.length, 'report', 'reports')} across ${diseasesSet.size} different ${pl(diseasesSet.size, 'illness', 'illnesses')}.`,
        `Most frequent illness: ${topDisease.disease} (${fmt(topDisease.alerts)} ${pl(topDisease.alerts, 'report', 'reports')}, ${fmt(topDisease.cases)} ${pl(topDisease.cases, 'case', 'cases')}).`,
        `Highest case total by state: ${topState.state} (${fmt(topState.cases)} ${pl(topState.cases, 'case', 'cases')}).`,
        `Reported deaths in this exact selection: ${fmt(totalDeaths)}.`,
      ],
      limitations: [
        'This summary only covers the official reports listed here — it is not a live hospital count.',
        'Blank or missing numbers are never turned into zero.',
        isW26Pilot
          ? 'Week 26 Maharashtra data is kept in its own box and is never added to Weeks 1–13.'
          : 'Because Census population numbers are from 2011, we do not divide 2026 sickness numbers by old population counts.',
      ],
    },
    student: {
      editionLabel: EDITION_META.student.label,
      audienceLabel: EDITION_META.student.ages,
      whyThisMatters: `Understanding which diseases appear most often—like ${topDisease.disease}—helps students and communities see how surveillance, safe water, vaccination, and timely lab testing work together. Distinguishing facts from guesses prevents misinformation during outbreaks.`,
      executiveSummary: [
        `This surveillance brief examines ${fmt(rows.length)} official IDSP outbreak ${pl(rows.length, 'alert', 'alerts')} reported during ${periodLabel} across ${statesSet.size} ${pl(statesSet.size, 'state/UT', 'states/UTs')} and ${districtsSet.size} ${pl(districtsSet.size, 'district', 'districts')}.`,
        `Total reported volume is ${fmt(totalCases)} ${pl(totalCases, 'case', 'cases')} and ${fmt(totalDeaths)} ${pl(totalDeaths, 'death', 'deaths')} across ${diseasesSet.size} distinct ${pl(diseasesSet.size, 'disease or syndrome', 'diseases or syndromes')}. ${topDisease.disease} led alert frequency (${fmt(topDisease.alerts)} ${pl(topDisease.alerts, 'alert', 'alerts')}; ${fmt(topDisease.cases)} ${pl(topDisease.cases, 'case', 'cases')}), while ${topState.state} recorded the highest case total (${fmt(topState.cases)}).`,
        `All charts preserve missing values honestly (never replacing blank entries with zero) and distinguish observed surveillance counts from context layers.`,
      ],
      interpretation: [
        `Timeliness analysis across paired onset and reporting dates shows a median reporting lag of ${medianLagDays !== null ? fmtDays(medianLagDays) : 'not available'} (maximum ${maxLagDays !== null ? fmtDays(maxLagDays) : 'not available'}).`,
        nullReportDateCount > 0
          ? `${fmt(nullReportDateCount)} ${pl(nullReportDateCount, 'row', 'rows')} appeared in late-reported tables without a printed reporting date. Keeping ${pl(nullReportDateCount, 'this', 'these')} as null prevents distorting the median lag.`
          : 'Every record in this selection contains both onset and reporting dates.',
        'Many water- and food-borne alerts highlight the link between sanitation, pipeline leaks, and cluster size, while rash illnesses reflect school and community transmission.',
      ],
      keyFindings: [
        `Observed totals: ${fmt(rows.length)} ${pl(rows.length, 'alert', 'alerts')} · ${fmt(totalCases)} ${pl(totalCases, 'case', 'cases')} · ${fmt(totalDeaths)} ${pl(totalDeaths, 'death', 'deaths')}.`,
        `Leading syndrome by alert count: ${topDisease.disease} (${fmt(topDisease.alerts)} ${pl(topDisease.alerts, 'alert', 'alerts')}, ${fmt(topDisease.cases)} ${pl(topDisease.cases, 'case', 'cases')}).`,
        `Leading state by case volume: ${topState.state} (${fmt(topState.cases)} ${pl(topState.cases, 'case', 'cases')} across ${topState.districts} ${pl(topState.districts, 'district', 'districts')}).`,
        `Reporting timeliness: median ${medianLagDays !== null ? `${medianLagDays}d` : 'N/A'}, late/null report dates ${fmt(nullReportDateCount)}.`,
      ],
      limitations: [
        'Short reporting windows (Weeks 1–13) do not reflect full-year monsoon seasonality (Aug–Oct vector peaks).',
        '2011 Census baselines are out of date for 2026 incidence rates per 100,000 population.',
        'Chemical groundwater contaminants (nitrate, fluoride, arsenic) must not be confused with bacterial diarrhoeal outbreaks.',
        'District map markers show approximate centroids — never individual patient homes.',
      ],
    },
    research: {
      editionLabel: EDITION_META.research.label,
      audienceLabel: EDITION_META.research.ages,
      whyThisMatters: `Translating weekly IDSP surveillance extracts into auditable, epistemically labeled briefs strengthens district RRT prioritization while guarding against common epidemiological errors (denominator drift, surveillance-vs-MCCD mortality gaps, and confusing correlation with causation).`,
      executiveSummary: [
        `Scope: ${scopeLabel} (${periodLabel}). Total extracted alerts N=${fmt(rows.length)}, cumulative reported cases=${fmt(totalCases)}, cumulative reported deaths=${fmt(totalDeaths)}, covering ${statesSet.size} ${pl(statesSet.size, 'state/UT', 'states/UTs')}, ${districtsSet.size} ${pl(districtsSet.size, 'district', 'districts')}, and ${diseasesSet.size} disease ${pl(diseasesSet.size, 'category', 'categories')}.`,
        `Leading alert category: ${topDisease.disease} (n=${fmt(topDisease.alerts)} ${pl(topDisease.alerts, 'alert', 'alerts')}; ${fmt(topDisease.cases)} ${pl(topDisease.cases, 'case', 'cases')}; ${fmt(topDisease.deaths)} ${pl(topDisease.deaths, 'death', 'deaths')}). Highest cumulative case burden by jurisdiction: ${topState.state} (${fmt(topState.cases)} ${pl(topState.cases, 'case', 'cases')} across ${topState.districts} reporting ${pl(topState.districts, 'district', 'districts')}).`,
        `Analytical governance: Observed IDSP surveillance figures remain strictly decoupled from derived heuristics, secondary compilations, and historical baselines. This document is a decision-support brief pending authorized epidemiologist review.`,
      ],
      interpretation: [
        `Paired onset-to-report lag distribution (n=${fmt(lags.length)} paired ${pl(lags.length, 'record', 'records')}): median=${medianLagDays !== null ? fmtDays(medianLagDays) : 'null'}, max=${maxLagDays !== null ? fmtDays(maxLagDays) : 'null'}. Late-reported / null reporting-date records: ${fmt(nullReportDateCount)}.`,
        'Raw surveillance case-fatality ratios (CFR = deaths / reported cases) are intentionally suppressed for cross-state ranking due to ascertainment heterogeneity and the documented 2023 NCVBDC vs MCCD mortality divergence (6.7× nationally; 8.9× in Maharashtra).',
        isW26Pilot
          ? 'Week 26 Maharashtra pilot records carry explicit ETL flags: national cover headline (43) differs from chart bar sum (58), ID 1042 is absent between 1041 and 1043, and row 1045 contains partial narrative text.'
          : 'No persistent cross-week outbreak key exists in the weekly IDSP PDFs; repeat district–disease entries indicate co-occurrence rather than laboratory-confirmed transmission linkage.',
      ],
      keyFindings: [
        `Primary dataset volume: N=${fmt(rows.length)} ${pl(rows.length, 'alert', 'alerts')} · ${fmt(totalCases)} ${pl(totalCases, 'case', 'cases')} · ${fmt(totalDeaths)} ${pl(totalDeaths, 'death', 'deaths')}.`,
        `Concentration: ${topDisease.disease} accounts for ${rows.length ? ((topDisease.alerts / rows.length) * 100).toFixed(1) : '0.0'}% of alerts; ${topState.state} accounts for ${totalCases ? ((topState.cases / totalCases) * 100).toFixed(1) : '0.0'}% of reported cases.`,
        `Completeness & lag: ${fmt(nullReportDateCount)} ${pl(nullReportDateCount, 'row', 'rows')} missing reportingDate (preserved as null); paired median lag ${medianLagDays !== null ? `${medianLagDays}d` : 'N/A'}.`,
        'Denominator constraint: 2026 incidence per 100k is blocked until official post-2011 district population projections are connected.',
      ],
      limitations: [
        'Static historical PDF extracts; live IHIP feeds (ihip.mohfw.gov.in/vbd/) remain authentication-gated and require formal MoU.',
        'West Bengal NCVBDC JE blank cells (2020–2026) preserved as NOT_REPORTED/null — never imputed as zero.',
        'ABDM Health Facility Registry counts (634,831) represent digital registry listings, not operational hospital bed or ICU capacity.',
        'CGWB groundwater chemical exceedances (nitrate/fluoride/arsenic/uranium) reflect chronic geochemistry — never conflate with acute bacterial outbreaks.',
        'No external AI/LLM outbreak determinations are made; human-in-the-loop verification status is tracked explicitly on every report.',
      ],
    },
  };

  // Build 6-category Claim-Type Explanation Engine items (identical verified counts across all editions)
  const earlyHalfAlerts = weeklySeries
    .filter(w => {
      const n = Number(w.label.replace(/\D/g, '')) || 0;
      return n >= 1 && n <= 8;
    })
    .reduce((s, w) => s + w.alerts, 0);
  const lateHalfAlerts = weeklySeries
    .filter(w => {
      const n = Number(w.label.replace(/\D/g, '')) || 0;
      return n >= 9 && n <= 13;
    })
    .reduce((s, w) => s + w.alerts, 0);

  const claims: ClaimItem[] = [
    {
      id: 'CLM-OBS-01',
      category: 'observed_fact',
      statement: `${fmt(rows.length)} outbreak ${pl(rows.length, 'alert', 'alerts')}, ${fmt(totalCases)} reported ${pl(totalCases, 'case', 'cases')}, and ${fmt(totalDeaths)} reported ${pl(totalDeaths, 'death', 'deaths')} were extracted for ${scopeLabel}.`,
      basis: isW26Pilot
        ? 'IDSP Week 26, 2026 Maharashtra pilot JSON extract (kept isolated from Wk 1–13).'
        : 'IDSP 2026 Weeks 1–13 official weekly PDFs (100% matched against cover/chart N counts).',
      causationNote: 'Counts reflect reported events only and do not establish unmeasured community incidence.',
    },
    {
      id: 'CLM-CALC-01',
      category: 'calculated_result',
      statement: `${topDisease.disease} represents ${rows.length ? ((topDisease.alerts / rows.length) * 100).toFixed(1) : '0.0'}% of alerts in this filter; paired onset-to-report median lag is ${medianLagDays !== null ? fmtDays(medianLagDays) : 'not available'} (n=${fmt(lags.length)} paired records).`,
      basis: 'Deterministic share and median calculation excluding records with null reporting dates.',
      causationNote: 'Summary statistics describe reporting patterns, not individual clinical outcomes.',
    },
    {
      id: 'CLM-HIST-01',
      category: 'historical_comparison',
      statement: isW26Pilot
        ? 'Week 26 Maharashtra pilot (6 extracted alerts) is shown separately from Weeks 1–13 to prevent seasonal distortion and headline-vs-chart mismatch (43 vs 58).'
        : `Alert reporting totaled ${fmt(earlyHalfAlerts)} in Weeks 1–8 and ${fmt(lateHalfAlerts)} in Weeks 9–13 (${fmt(earlyHalfAlerts + lateHalfAlerts)} across all 13 weeks).`,
      basis: isW26Pilot
        ? 'IDSP Week 26 bulletin metadata audit.'
        : 'Internal split of observed IDSP 2026 Wk 1–13 rows (initial 8-week vs newly ingested 5-week window).',
      causationNote: 'Week-over-week shifts can reflect improved reporting completeness or seasonal activity — not confirmed trend acceleration.',
    },
    {
      id: 'CLM-SCI-01',
      category: 'scientific_interpretation',
      statement: 'Waterborne and food-poisoning clusters frequently co-occur with pipeline leaks, non-potable wells, or mass-gathering meals; rash clusters occur frequently in schools and hostels.',
      basis: 'IDSP RRT field action narratives paired with MoHFW/NCDC/WHO surveillance guidance.',
      causationNote: 'Correlation does not imply causation: environmental or social co-occurrence requires lab confirmation (culture, ELISA, PCR) to establish etiology.',
    },
    {
      id: 'CLM-HYP-01',
      category: 'hypothesis',
      statement: `Local hotspots involving ${topDisease.disease} may involve gaps in preventive infrastructure (e.g., chlorination, cold chain, immunization coverage, or vector source reduction) worth targeted RRT verification.`,
      basis: 'Deterministic hypothesis generated strictly to guide human field investigation.',
      causationNote: 'Hypothesis only — must NOT be cited as proven cause until verified by district health authorities and laboratory testing.',
    },
    {
      id: 'CLM-UNK-01',
      category: 'unknown_information',
      statement: `${fmt(nullReportDateCount)} ${pl(nullReportDateCount, 'record', 'records')} lack a printed reporting date (kept null); 2026 district population denominators, live IHIP feeds, real-time ICU beds, and district bacteriological CSVs remain unavailable.`,
      basis: 'AarogyNet dataset registry & missing-value preservation audit.',
      causationNote: 'Unknown or unreported data never implies zero risk or zero disease burden.',
    },
  ];

  const activeDiseases = Array.from(diseasesSet);
  const guidanceLinks = selectGuidanceForDisease(
    config.diseaseFilter !== 'ALL' ? config.diseaseFilter : undefined
  );
  const responseOptions = selectActionsForDiseases(activeDiseases);

  const selectedDatasetIds = new Set<string>([
    isW26Pilot ? 'IDSP-2026-W26-MH' : 'IDSP-2026-W1-W8',
    'SOI-NWIC-BOUNDARIES',
  ]);
  if (config.includeHistoricalJe) selectedDatasetIds.add('NCVBDC-JE-2018-2026');
  if (config.includeEnvironmentalContext) {
    selectedDatasetIds.add('NASA-POWER-DAILY');
    selectedDatasetIds.add('JJM-WQMIS-2026');
    selectedDatasetIds.add('CGWB-GROUNDWATER-2024-2025');
  }
  selectedDatasetIds.add('NCVBDC-DENGUE-MCCD-AUDIT');

  const sources = registry
    .filter(d => selectedDatasetIds.has(d.datasetId))
    .map(d => ({
      id: d.datasetId,
      title: d.datasetName,
      organization: d.sourceOrganization,
      referencePeriod: d.referencePeriod,
      url: d.sourceUrl,
      status: d.dataStatus,
    }));

  return {
    generatedAtIso: new Date().toISOString(),
    config,
    scopeLabel,
    periodLabel,
    nonAggregableWarning,
    metrics: {
      alertCount: rows.length,
      totalCases,
      totalDeaths,
      statesCount: statesSet.size,
      districtsCount: districtsSet.size,
      diseasesCount: diseasesSet.size,
      lateReportedCount: isW26Pilot ? 0 : lateReportedCount,
      medianLagDays,
      maxLagDays,
      nullReportDateCount,
      topDiseaseName: topDisease.disease,
      topDiseaseAlerts: topDisease.alerts,
      topStateName: topState.state,
      topStateCases: topState.cases,
    },
    narrative: narrativeByEdition[config.edition],
    claims,
    weeklySeries,
    diseaseBreakdown,
    stateBreakdown,
    rows,
    historicalJe: config.includeHistoricalJe ? jeData : null,
    guidanceLinks,
    responseOptions,
    glossary: config.includeGlossary ? CORE_GLOSSARY : [],
    sources,
  };
}

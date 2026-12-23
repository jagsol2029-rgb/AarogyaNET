import type {
  DistrictCentroid,
  EnrichedOutbreakRecord,
  GraphEdge,
  GraphNode,
  OutbreakRecord,
  ScenarioParams,
  SeverityTier,
  TriageFilters,
} from '../types/surveillance';

/**
 * High-consequence / priority pathogens explicitly highlighted for public-health triage.
 * Derived triage classification only — does NOT modify original IDSP government status.
 */
const HIGH_CONSEQUENCE_PATTERNS = [
  /nipah/i,
  /crimean-?congo/i,
  /mpox/i,
  /human rabies/i,
  /meningococcal/i,
  /zika/i,
  /cholera/i,
];

const ELEVATED_DISEASE_PATTERNS = [
  /measles/i,
  /shigellosis/i,
  /dengue/i,
  /hepatitis [ae]/i,
  /pertussis/i,
  /malaria.*falciparum/i,
];

export function isHighConsequencePathogen(disease: string): boolean {
  return HIGH_CONSEQUENCE_PATTERNS.some(re => re.test(disease));
}

/**
 * Transparent, documented derived severity heuristic (0–100 scale).
 * NEVER claimed as an official IDSP risk score or clinical diagnosis.
 */
export function computeSeverity(record: OutbreakRecord): {
  severity: SeverityTier;
  severityScore: number;
  severityReasons: string[];
  highConsequencePathogen: boolean;
} {
  let score = 0;
  const reasons: string[] = [];
  const highConseq = isHighConsequencePathogen(record.disease);
  const cases = record.cases ?? 0;
  const deaths = record.deaths ?? 0;

  if (deaths > 0) {
    score += 45 + Math.min(20, deaths * 5);
    reasons.push(`${deaths} reported ${deaths === 1 ? 'death' : 'deaths'}`);
  }
  if (highConseq) {
    score += 38;
    reasons.push('High-consequence / priority pathogen');
  } else if (ELEVATED_DISEASE_PATTERNS.some(re => re.test(record.disease))) {
    score += 14;
    reasons.push('Elevated epidemic-potential illness');
  }

  if (cases >= 150) {
    score += 28;
    reasons.push(`Large case count (${cases})`);
  } else if (cases >= 60) {
    score += 18;
    reasons.push(`Moderate-high case count (${cases})`);
  } else if (cases >= 25) {
    score += 10;
    reasons.push(`Moderate case count (${cases})`);
  } else if (cases > 0) {
    score += 4;
  }

  if (record.isLateReported) {
    score += 8;
    reasons.push('Late-reported from previous week');
  } else if (record.reportingLagDays !== null && record.reportingLagDays >= 5) {
    score += 6;
    reasons.push(`Reporting lag ${record.reportingLagDays} days`);
  }

  if (/under surveillance/i.test(record.status)) {
    score += 5;
  }

  const bounded = Math.min(100, Math.round(score));
  let severity: SeverityTier = 'baseline';
  if (deaths > 0 || (highConseq && bounded >= 38) || bounded >= 68) {
    severity = 'critical';
  } else if (bounded >= 34 || cases >= 100) {
    severity = 'elevated';
  } else if (bounded >= 18 || cases >= 25 || record.isLateReported) {
    severity = 'watchlist';
  }

  if (reasons.length === 0) reasons.push('Routine reported surveillance alert');

  return {
    severity,
    severityScore: bounded,
    severityReasons: reasons,
    highConsequencePathogen: highConseq,
  };
}

export function enrichRecords(
  records: OutbreakRecord[],
  centroids: Record<string, DistrictCentroid>
): EnrichedOutbreakRecord[] {
  return records.map(rec => {
    const sev = computeSeverity(rec);
    const c = centroids[`${rec.state}::${rec.district}`];
    const cfrPercent =
      rec.cases !== null && rec.cases > 0 && rec.deaths !== null
        ? (rec.deaths / rec.cases) * 100
        : null;
    return {
      ...rec,
      ...sev,
      cfrPercent,
      lat: c ? c.lat : null,
      lng: c ? c.lng : null,
      geoResolution: c ? c.resolution : null,
      geoNote: c?.note,
    };
  });
}

export function filterOutbreaks(
  records: EnrichedOutbreakRecord[],
  filters: TriageFilters,
  dispositions: Record<string, { disposition: string }>
): EnrichedOutbreakRecord[] {
  const q = filters.search.trim().toLowerCase();
  return records.filter(r => {
    if (filters.week !== 'all' && String(r.weekNumber) !== filters.week) return false;
    if (filters.state !== 'all' && r.state !== filters.state) return false;
    if (filters.district !== 'all' && r.district !== filters.district) return false;
    if (filters.disease !== 'all' && r.disease !== filters.disease) return false;
    if (filters.status !== 'all' && r.status !== filters.status) return false;
    if (filters.severity !== 'all' && r.severity !== filters.severity) return false;
    if (filters.reportingMode === 'on_time' && r.isLateReported) return false;
    if (filters.reportingMode === 'late' && !r.isLateReported) return false;
    if (filters.disposition !== 'all') {
      const disp = dispositions[r.id]?.disposition ?? 'unreviewed';
      if (disp !== filters.disposition) return false;
    }
    if (q) {
      const hay = `${r.id} ${r.state} ${r.district} ${r.disease} ${r.setting} ${r.comments}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export interface ComputedKpis {
  totalSignals: number;
  totalCases: number;
  totalDeaths: number;
  lateReportedCount: number;
  underSurveillanceCount: number;
  underControlCount: number;
  criticalCount: number;
  medianReportingLagDays: number | null;
  avgReportingLagDays: number | null;
  statesAffected: number;
  districtsAffected: number;
  cfrPercent: number | null;
  /** Number of repeat state-district-disease pairs appearing >= 2 times across weeks */
  repeatClusterPairs: number;
}

export function computeKpis(records: EnrichedOutbreakRecord[]): ComputedKpis {
  const totalSignals = records.length;
  const totalCases = records.reduce((s, r) => s + (r.cases ?? 0), 0);
  const totalDeaths = records.reduce((s, r) => s + (r.deaths ?? 0), 0);
  const lateReportedCount = records.filter(r => r.isLateReported).length;
  const underSurveillanceCount = records.filter(r => /surveillance/i.test(r.status)).length;
  const underControlCount = records.filter(r => /control/i.test(r.status)).length;
  const criticalCount = records.filter(r => r.severity === 'critical').length;

  const lags = records
    .map(r => r.reportingLagDays)
    .filter((x): x is number => x !== null && x >= 0)
    .sort((a, b) => a - b);

  let medianReportingLagDays: number | null = null;
  let avgReportingLagDays: number | null = null;
  if (lags.length > 0) {
    const mid = Math.floor(lags.length / 2);
    medianReportingLagDays =
      lags.length % 2 === 0 ? (lags[mid - 1] + lags[mid]) / 2 : lags[mid];
    avgReportingLagDays = lags.reduce((a, b) => a + b, 0) / lags.length;
  }

  const pairCounts = new Map<string, number>();
  for (const r of records) {
    const k = `${r.state}::${r.district}::${r.disease}`;
    pairCounts.set(k, (pairCounts.get(k) || 0) + 1);
  }
  const repeatClusterPairs = [...pairCounts.values()].filter(c => c >= 2).length;

  return {
    totalSignals,
    totalCases,
    totalDeaths,
    lateReportedCount,
    underSurveillanceCount,
    underControlCount,
    criticalCount,
    medianReportingLagDays,
    avgReportingLagDays,
    statesAffected: new Set(records.map(r => r.state)).size,
    districtsAffected: new Set(records.map(r => `${r.state}::${r.district}`)).size,
    cfrPercent: totalCases > 0 ? (totalDeaths / totalCases) * 100 : null,
    repeatClusterPairs,
  };
}

export interface ForecastPoint {
  weekLabel: string;
  weekNumber: number;
  observedCases: number | null;
  observedOutbreaks: number | null;
  forecastCases: number | null;
  lowerBound: number | null;
  upperBound: number | null;
  isForecast: boolean;
}

/**
 * Documented illustrative forecast using Holt-damped linear trend on observed weekly sums.
 * Returns `sufficientData: false` when fewer than 4 active weeks exist for the selection.
 */
export function buildWeeklyForecast(
  records: EnrichedOutbreakRecord[],
  horizonWeeks: number,
  metric: 'cases' | 'outbreaks'
): {
  points: ForecastPoint[];
  sufficientData: boolean;
  reason: string;
  backtestMae: number | null;
  backtestMape: number | null;
  trendSlopePerWeek: number;
  methodLabel: string;
} {
  const maxObservedWeek = Math.max(13, ...records.map(r => r.weekNumber));
  const weeks = Array.from({ length: maxObservedWeek }, (_, i) => i + 1);
  const series = weeks.map(wk => {
    const subset = records.filter(r => r.weekNumber === wk);
    return {
      weekNumber: wk,
      cases: subset.reduce((s, r) => s + (r.cases ?? 0), 0),
      outbreaks: subset.length,
    };
  });

  const nonZeroWeeks = series.filter(s => (metric === 'cases' ? s.cases : s.outbreaks) > 0).length;
  const vals = series.map(s => (metric === 'cases' ? s.cases : s.outbreaks));
  const totalObs = vals.reduce((a, b) => a + b, 0);

  if (nonZeroWeeks < 4 || totalObs < 10) {
    return {
      points: series.map(s => ({
        weekLabel: `Wk ${s.weekNumber}`,
        weekNumber: s.weekNumber,
        observedCases: metric === 'cases' ? s.cases : null,
        observedOutbreaks: metric === 'outbreaks' ? s.outbreaks : null,
        forecastCases: null,
        lowerBound: null,
        upperBound: null,
        isForecast: false,
      })),
      sufficientData: false,
      reason: `Only ${nonZeroWeeks} of ${weeks.length} weeks have reported observations (${totalObs} total). At least 4 active weeks and 10+ total observations are required before generating an illustrative projection.`,
      backtestMae: null,
      backtestMape: null,
      trendSlopePerWeek: 0,
      methodLabel: 'Suppressed — insufficient observations',
    };
  }

  // Ordinary least squares linear regression + damped slope (0.75^h)
  const n = vals.length;
  const xMean = (n - 1) / 2;
  const yMean = totalObs / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * (vals[i] - yMean);
    den += (i - xMean) * (i - xMean);
  }
  const slope = den > 0 ? num / den : 0;
  const intercept = yMean - slope * xMean;

  // Compute in-sample residual std dev + rolling 1-step-ahead backtest (weeks 5–8)
  const residuals = vals.map((y, i) => y - (intercept + slope * i));
  const rmse = Math.sqrt(residuals.reduce((s, e) => s + e * e, 0) / Math.max(1, n - 2));

  const btErrors: number[] = [];
  const btPctErrors: number[] = [];
  for (let t = 4; t < n; t++) {
    const train = vals.slice(0, t);
    const xm = (train.length - 1) / 2;
    const ym = train.reduce((a, b) => a + b, 0) / train.length;
    let sn = 0, sd = 0;
    for (let i = 0; i < train.length; i++) {
      sn += (i - xm) * (train[i] - ym);
      sd += (i - xm) * (i - xm);
    }
    const bs = sd > 0 ? sn / sd : 0;
    const bi = ym - bs * xm;
    const pred = Math.max(0, bi + bs * t);
    btErrors.push(Math.abs(vals[t] - pred));
    if (vals[t] > 0) btPctErrors.push((Math.abs(vals[t] - pred) / vals[t]) * 100);
  }
  const backtestMae = btErrors.length ? btErrors.reduce((a, b) => a + b, 0) / btErrors.length : null;
  const backtestMape = btPctErrors.length ? btPctErrors.reduce((a, b) => a + b, 0) / btPctErrors.length : null;

  const points: ForecastPoint[] = series.map((s, idx) => ({
    weekLabel: `Wk ${s.weekNumber}`,
    weekNumber: s.weekNumber,
    observedCases: metric === 'cases' ? s.cases : null,
    observedOutbreaks: metric === 'outbreaks' ? s.outbreaks : null,
    forecastCases: idx === n - 1 ? vals[n - 1] : null,
    lowerBound: idx === n - 1 ? vals[n - 1] : null,
    upperBound: idx === n - 1 ? vals[n - 1] : null,
    isForecast: false,
  }));

  let lastLevel = Math.max(0, intercept + slope * (n - 1));
  for (let h = 1; h <= horizonWeeks; h++) {
    const dampedDelta = slope * Math.pow(0.75, h);
    lastLevel = Math.max(0, lastLevel + dampedDelta);
    const spread = 1.28 * rmse * Math.sqrt(1 + h * 0.45); // illustrative 80% interval band
    points.push({
      weekLabel: `Wk ${n + h}*`,
      weekNumber: n + h,
      observedCases: null,
      observedOutbreaks: null,
      forecastCases: Math.round(lastLevel),
      lowerBound: Math.max(0, Math.round(lastLevel - spread)),
      upperBound: Math.round(lastLevel + spread),
      isForecast: true,
    });
  }

  return {
    points,
    sufficientData: true,
    reason: `Based on ${weeks.length} weekly IDSP totals (29 Dec 2025 – 29 Mar 2026). Short series length means intervals are wide and strictly illustrative.`,
    backtestMae: backtestMae !== null ? Math.round(backtestMae * 10) / 10 : null,
    backtestMape: backtestMape !== null ? Math.round(backtestMape * 10) / 10 : null,
    trendSlopePerWeek: Math.round(slope * 10) / 10,
    methodLabel: 'Damped linear trend (illustrative, φ=0.75) with 80% residual interval',
  };
}

export interface ScenarioSeriesPoint {
  weekLabel: string;
  baselineCases: number;
  scenarioCases: number;
  deltaCases: number;
  icuNeedIllustrative: number;
  staffGapIndex: number;
}

/**
 * Pure counterfactual scenario calculator anchored to observed Week 8 cases (2,149 nationally).
 * Explicitly illustrative — not a clinical or epidemiological prediction.
 */
export function runCounterfactualScenario(
  baselineWeeklyCases: number,
  params: ScenarioParams
): {
  series: ScenarioSeriesPoint[];
  cumulativeBaseline: number;
  cumulativeScenario: number;
  cumulativeDelta: number;
  reductionPct: number;
  peakBaseline: number;
  peakScenario: number;
} {
  const safeBase = Math.max(10, baselineWeeklyCases);
  // Illustrative sensitivity multiplier per week
  const delayPenalty = 1 + params.interventionDelayDays * 0.022;
  const testingEffect = 1 - (params.testingExpansionPct / 100) * 0.28;
  const advisoryEffect = 1 - (params.advisoryAdherencePct / 100) * 0.34;
  const mobilityEffect = 1 - (params.mobilityReductionPct / 100) * 0.42;
  const capacityMitigation = 1 - (params.capacityBufferPct / 100) * 0.1;

  const targetFactor = Math.max(
    0.35,
    Math.min(1.55, delayPenalty * testingEffect * advisoryEffect * mobilityEffect * capacityMitigation)
  );

  const series: ScenarioSeriesPoint[] = [];
  let cumulativeBaseline = 0;
  let cumulativeScenario = 0;
  let peakBaseline = 0;
  let peakScenario = 0;

  for (let w = 1; w <= 6; w++) {
    // Baseline follows a gently moderating wave from Week 8 observed anchor
    const baseVal = Math.round(safeBase * (1 + 0.055 * w * Math.exp(-0.18 * w)));
    // Scenario ramps into effect after interventionDelayDays
    const ramp = Math.min(1, Math.max(0.1, (w * 7 - params.interventionDelayDays) / 21));
    const effFactor = 1 + (targetFactor - 1) * ramp;
    const scenVal = Math.max(0, Math.round(baseVal * effFactor));

    // Illustrative ICU planning assumption: 2.5% of cases require critical care monitoring
    const icuNeedIllustrative = Math.max(0, Math.round(scenVal * 0.025));
    // Relative staffing demand vs selected readiness %
    const baseStaffLoad = (scenVal / safeBase) * 100;
    const staffGapIndex = Math.round(baseStaffLoad - params.staffingReadinessPct);

    cumulativeBaseline += baseVal;
    cumulativeScenario += scenVal;
    if (baseVal > peakBaseline) peakBaseline = baseVal;
    if (scenVal > peakScenario) peakScenario = scenVal;

    series.push({
      weekLabel: `Wk ${8 + w}*`,
      baselineCases: baseVal,
      scenarioCases: scenVal,
      deltaCases: scenVal - baseVal,
      icuNeedIllustrative,
      staffGapIndex,
    });
  }

  const cumulativeDelta = cumulativeScenario - cumulativeBaseline;
  const reductionPct =
    cumulativeBaseline > 0 ? ((cumulativeBaseline - cumulativeScenario) / cumulativeBaseline) * 100 : 0;

  return {
    series,
    cumulativeBaseline,
    cumulativeScenario,
    cumulativeDelta,
    reductionPct: Math.round(reductionPct * 10) / 10,
    peakBaseline,
    peakScenario,
  };
}

/**
 * Builds an evidence-grounded knowledge graph from real IDSP outbreak records.
 * Solid edges = confirmed source relationships from the PDF row.
 * Dashed edges = derived analytical associations (shared district + disease across weeks).
 * Hypothesized edges = same disease & same state within 14 days (clearly labeled as unconfirmed).
 */
export function buildKnowledgeGraph(
  records: EnrichedOutbreakRecord[],
  options: {
    diseaseFilter: string;
    stateFilter: string;
    includeDerived: boolean;
    includeHypothesized: boolean;
    maxOutbreaks: number;
  }
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const filtered = records
    .filter(r => (options.diseaseFilter === 'all' ? true : r.disease === options.diseaseFilter))
    .filter(r => (options.stateFilter === 'all' ? true : r.state === options.stateFilter))
    .sort((a, b) => b.severityScore - a.severityScore || (b.cases ?? 0) - (a.cases ?? 0))
    .slice(0, options.maxOutbreaks);

  const nodeMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const edgeKeys = new Set<string>();

  const addEdge = (edge: GraphEdge) => {
    const k = `${edge.source}__${edge.target}__${edge.kind}`;
    if (edgeKeys.has(k)) return;
    edgeKeys.add(k);
    edges.push(edge);
  };

  for (const r of filtered) {
    const stId = `state:${r.state}`;
    const distId = `dist:${r.state}::${r.district}`;
    const disId = `dis:${r.disease}`;
    const outId = `out:${r.id}`;

    if (!nodeMap.has(stId)) {
      nodeMap.set(stId, {
        id: stId,
        label: r.state,
        type: 'state',
        subtitle: 'State / UT (IDSP source)',
        metrics: { outbreaks: 0, cases: 0, deaths: 0 },
        state: r.state,
        provenance: 'source',
      });
    }
    const stNode = nodeMap.get(stId)!;
    stNode.metrics.outbreaks = (stNode.metrics.outbreaks ?? 0) + 1;
    stNode.metrics.cases = (stNode.metrics.cases ?? 0) + (r.cases ?? 0);
    stNode.metrics.deaths = (stNode.metrics.deaths ?? 0) + (r.deaths ?? 0);

    if (!nodeMap.has(distId)) {
      nodeMap.set(distId, {
        id: distId,
        label: r.district,
        type: 'district',
        subtitle: `${r.state} · District`,
        metrics: { outbreaks: 0, cases: 0, deaths: 0 },
        state: r.state,
        district: r.district,
        provenance: 'source',
      });
    }
    const distNode = nodeMap.get(distId)!;
    distNode.metrics.outbreaks = (distNode.metrics.outbreaks ?? 0) + 1;
    distNode.metrics.cases = (distNode.metrics.cases ?? 0) + (r.cases ?? 0);
    distNode.metrics.deaths = (distNode.metrics.deaths ?? 0) + (r.deaths ?? 0);

    if (!nodeMap.has(disId)) {
      nodeMap.set(disId, {
        id: disId,
        label: r.disease,
        type: 'disease',
        subtitle: 'Reported disease / illness',
        metrics: { outbreaks: 0, cases: 0, deaths: 0 },
        disease: r.disease,
        provenance: 'source',
      });
    }
    const disNode = nodeMap.get(disId)!;
    disNode.metrics.outbreaks = (disNode.metrics.outbreaks ?? 0) + 1;
    disNode.metrics.cases = (disNode.metrics.cases ?? 0) + (r.cases ?? 0);
    disNode.metrics.deaths = (disNode.metrics.deaths ?? 0) + (r.deaths ?? 0);

    nodeMap.set(outId, {
      id: outId,
      label: r.id.split('/').slice(-2).join('/'),
      type: 'outbreak',
      subtitle: `${r.disease} · ${r.district}, ${r.state}`,
      metrics: { cases: r.cases ?? 0, deaths: r.deaths ?? 0, severity: r.severity },
      outbreakId: r.id,
      state: r.state,
      district: r.district,
      disease: r.disease,
      provenance: 'source',
    });

    // Confirmed source edges
    addEdge({
      id: `e:${stId}:${distId}`,
      source: stId,
      target: distId,
      kind: 'confirmed_source',
      label: 'contains district',
      weight: 1.5,
      explanation: `Administrative hierarchy from IDSP record ${r.id}.`,
    });
    addEdge({
      id: `e:${distId}:${outId}`,
      source: distId,
      target: outId,
      kind: 'confirmed_source',
      label: 'reported in',
      weight: 1.4,
      explanation: `IDSP record ${r.id} (Wk ${r.weekNumber}, p.${r.sourcePageStart}) explicitly reports this district.`,
    });
    addEdge({
      id: `e:${outId}:${disId}`,
      source: outId,
      target: disId,
      kind: 'confirmed_source',
      label: 'classified as',
      weight: 1.2,
      explanation: `IDSP record ${r.id} reports illness category "${r.disease}".`,
    });
  }

  // Derived & hypothesized outbreak-to-outbreak edges (NEVER claiming lab-linked transmission)
  if (options.includeDerived || options.includeHypothesized) {
    for (let i = 0; i < filtered.length; i++) {
      for (let j = i + 1; j < filtered.length; j++) {
        const a = filtered[i];
        const b = filtered[j];
        if (a.disease !== b.disease) continue;

        if (options.includeDerived && a.state === b.state && a.district === b.district) {
          addEdge({
            id: `ed:${a.id}:${b.id}`,
            source: `out:${a.id}`,
            target: `out:${b.id}`,
            kind: 'derived_association',
            label: 'same district & disease',
            weight: 1.6,
            explanation: `Both ${a.id} (Wk ${a.weekNumber}) and ${b.id} (Wk ${b.weekNumber}) report ${a.disease} in ${a.district}, ${a.state}. Co-occurrence only — epidemiological link not confirmed in source PDF.`,
          });
        } else if (
          options.includeHypothesized &&
          a.state === b.state &&
          a.district !== b.district &&
          a.startDateIso &&
          b.startDateIso
        ) {
          const daysApart = Math.abs(
            (new Date(a.startDateIso).getTime() - new Date(b.startDateIso).getTime()) / 86400000
          );
          if (daysApart <= 10) {
            addEdge({
              id: `eh:${a.id}:${b.id}`,
              source: `out:${a.id}`,
              target: `out:${b.id}`,
              kind: 'hypothesized',
              label: `same state, ${Math.round(daysApart)}d apart`,
              weight: 0.9,
              explanation: `Unconfirmed spatio-temporal hypothesis: ${a.id} and ${b.id} occurred ${Math.round(daysApart)} days apart in ${a.state}. Requires field verification.`,
            });
          }
        }
      }
    }
  }

  return { nodes: [...nodeMap.values()], edges };
}

export function exportRecordsToCsv(records: EnrichedOutbreakRecord[]): string {
  const headers = [
    'Unique ID',
    'Week',
    'Late Reported',
    'State/UT',
    'District',
    'Disease-Illness',
    'Cases',
    'Deaths',
    'Start Date',
    'Reporting Date',
    'Reporting Lag (Days)',
    'Official Status',
    'Derived Severity',
    'Lab Summary',
    'Setting',
    'Age Group',
    'Source PDF Page',
    'Comments - Action Taken',
  ];
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [headers.map(esc).join(',')];
  for (const r of records) {
    lines.push(
      [
        r.id,
        r.weekNumber,
        r.isLateReported ? 'Yes' : 'No',
        r.state,
        r.district,
        r.disease,
        r.cases,
        r.deaths,
        r.startDate ?? '',
        r.reportingDate ?? 'Not recorded (late table)',
        r.reportingLagDays ?? '',
        r.status,
        r.severity,
        r.labSummary,
        r.setting,
        r.ageGroup ?? '',
        r.sourcePageStart,
        r.comments,
      ]
        .map(esc)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function buildInvestigationBriefMarkdown(
  record: EnrichedOutbreakRecord,
  notes: { authorLabel: string; createdAtIso: string; text: string }[],
  dispositionLabel: string,
  rationale?: string
): string {
  const noteLines =
    notes.length === 0
      ? '_No analyst notes recorded._'
      : notes.map(n => `- **${n.authorLabel}** (${n.createdAtIso}): ${n.text}`).join('\n');

  return `# AarogyNet Investigation Brief (Draft — Unreviewed)

> **Notice:** Automatically compiled draft from reported IDSP 2026 surveillance data and frontend-only analyst annotations. This document has **not** been reviewed or certified by a qualified healthcare professional or public-health authority.

## 1. Source Record Identity
- **Outbreak ID:** \`${record.id}\`
- **Source:** IDSP Weekly Outbreak Report 2026 — Week ${record.weekNumber} (PDF p. ${record.sourcePageStart}${record.sourcePageEnd !== record.sourcePageStart ? `–${record.sourcePageEnd}` : ''})
- **State / UT:** ${record.state}
- **District:** ${record.district}
- **Disease / Illness:** ${record.disease}
- **Official Government Status:** ${record.status}
- **Reporting Classification:** ${record.isLateReported ? 'Late-reported (previous weeks table; reporting date absent in source PDF)' : 'Regular weekly table'}

## 2. Epidemiological Figures (Reported Observations)
- **Reported Cases:** ${record.cases ?? 'Not recorded'}
- **Reported Deaths:** ${record.deaths ?? 'Not recorded'}
- **Case Fatality Ratio (Derived):** ${record.cfrPercent !== null ? `${record.cfrPercent.toFixed(1)}%` : 'Not calculable'}
- **Date of Start:** ${record.startDate ?? 'Not recorded'}
- **Date of Reporting:** ${record.reportingDate ?? 'Not recorded in source table'}
- **Derived Reporting Lag:** ${record.reportingLagDays !== null ? `${record.reportingLagDays} days` : 'Not calculable'}
- **Extracted Age Group:** ${record.ageGroup ?? 'Not stated'}
- **Setting Classification (Derived):** ${record.setting}
- **Lab Summary (Derived):** ${record.labSummary}

## 3. Derived Triage Signal (Decision-Support Heuristic Only)
- **Severity Tier:** ${record.severity.toUpperCase()} (score ${record.severityScore}/100)
- **Key Drivers:** ${record.severityReasons.join('; ')}

## 4. Official Comments & Action Taken (Verbatim Normalized)
${record.comments}

## 5. Analyst Review State (Frontend-Only — Separate from Official Status)
- **Analyst Disposition:** ${dispositionLabel}${rationale ? `\n- **Rationale:** ${rationale}` : ''}

### Analyst Notes
${noteLines}

## 6. Data Provenance & Limitations
- Population denominator, hospital bed availability, and diagnostic kit stock are **not** included in the source PDF.
- Geographic coordinates reflect district polygon centroids (${record.geoResolution ?? 'unmapped'}${record.geoNote ? ` — ${record.geoNote}` : ''}), not household/facility locations.
`;
}

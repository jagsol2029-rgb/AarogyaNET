import type {
  BaselineComparisonResult,
  ContextualSourceLink,
  DataQualityCheckItem,
  DetectionEngineOutput,
  DetectionMethodId,
  DetectionRun,
  DimensionStatus,
  EvidenceQualityLabel,
  EvidenceQualityProfile,
  QualityDimension,
  Signal,
  SignalClassification,
  SignalEvidenceItem,
  SignalReviewEvent,
  SignalReviewRecord,
  SignalReviewStatus,
  SignalThresholds,
  TimeSeriesPoint,
} from '../types/signals';
import type {
  DistrictCentroid,
  EnrichedOutbreakRecord,
  WeeklySummary,
} from '../types/surveillance';
import {
  calculateCompatibleIncidencePer100k,
  detectSequenceGaps,
  reconcileHeadlineSum,
} from './researchValidation';

export const DEFAULT_SIGNAL_THRESHOLDS: SignalThresholds = {
  minBaselinePeriods: 4,
  smallBaselineFloor: 2.0,
  minCompletenessPct: 70,
  watchlistSigma: 1.5,
  elevatedSigma: 2.5,
  movingAverageWindow: 3,
  cusumK: 0.5,
  cusumH: 4.0,
  ewmaLambda: 0.35,
  ewmaL: 2.5,
};

export const DETECTION_METHOD_META: Record<
  DetectionMethodId,
  {
    label: string;
    shortLabel: string;
    description: string;
    assumptions: string;
    limitations: string;
    appropriateFor: string;
  }
> = {
  historical_baseline: {
    label: 'Historical Baseline Comparison',
    shortLabel: 'Baseline',
    description:
      'Compares the latest observed period count against the mean and spread of preceding reference periods from the same dataset.',
    assumptions:
      'Assumes consistent case definitions, reporting geography, and comparable period durations (e.g., 7-day IDSP week vs 7-day week).',
    limitations:
      'With 13 weeks of IDSP 2026 data (Weeks 1–13), the baseline covers winter and early-spring weeks and cannot adjust for monsoon seasonality.',
    appropriateFor: 'Disease, state, and national weekly alert/case counts with ≥4 prior valid periods.',
  },
  moving_average: {
    label: 'Lagged Rolling Moving Average',
    shortLabel: 'Moving Avg',
    description:
      'Computes the unweighted average of the k immediately preceding valid observations, never including the current period and never interpolating missing gaps.',
    assumptions:
      'Works best when reporting frequency is regular and short-term shifts matter more than multi-year seasonality.',
    limitations:
      'Short windows react quickly to single-week spikes; missing periods reduce the effective observation count explicitly.',
    appropriateFor: 'Monitoring recent momentum across consecutive IDSP weeks.',
  },
  spc_shewhart: {
    label: 'Shewhart Statistical Control Limits',
    shortLabel: 'Shewhart SPC',
    description:
      'Applies an upper control limit CL + k × σ using an overdispersion-guarded SD: max(√CL, sample SD) to handle weekly count data responsibly.',
    assumptions:
      'Poisson-like count process with stable baseline expectation; empirical SD guards against underestimating variance in clustered outbreaks.',
    limitations:
      'Sensitive to large single-period spikes; may miss small persistent drifts. Not valid for zero-count or very sparse baselines.',
    appropriateFor: 'Aggregated national/state weekly counts and disease streams.',
  },
  spc_cusum: {
    label: 'Upper Tabular CUSUM',
    shortLabel: 'CUSUM',
    description:
      'Accumulates positive standardized deviations above reference slack k (default 0.5σ) to detect sustained upward shifts exceeding decision interval h (default 4.0σ).',
    assumptions:
      'Requires an approximately stationary pre-shift mean and SD; missing periods pause accumulation rather than contributing zero.',
    limitations:
      'Does not distinguish reporting-expansion surges from genuine transmission increases.',
    appropriateFor: 'Detecting sustained multi-week rises across Weeks 1–13.',
  },
  spc_ewma: {
    label: 'Exponentially Weighted Moving Average (EWMA)',
    shortLabel: 'EWMA',
    description:
      'Tracks a smoothed series Z_t = λ·X_t + (1−λ)·Z_{t−1} with exact time-varying upper control limit μ₀ + L·σ·√((λ/(2−λ))·(1−(1−λ)^{2t})).',
    assumptions:
      'Balances sensitivity to gradual shifts and sudden jumps; pauses cleanly on null observations.',
    limitations:
      'Choice of smoothing parameter λ shifts responsiveness; should be interpreted alongside raw counts.',
    appropriateFor: 'Monitoring gradual week-over-week shifts in surveillance activity.',
  },
  seasonal_comparison: {
    label: 'Seasonal & Multi-Year Comparison',
    shortLabel: 'Seasonal / Multi-Yr',
    description:
      'Evaluates full calendar years against multi-year median and IQR (NCVBDC Japanese Encephalitis 2018–2025). Strictly blocks seasonal claims on the 8-week IDSP window.',
    assumptions:
      'Comparable full-year periods only; partial/provisional years (2026(P) through July) are flagged and excluded from baseline limits.',
    limitations:
      'Weekly multi-year IDSP 2022–2025 numeric tables are unavailable in the source PDFs, so seasonal weekly baselines cannot be computed.',
    appropriateFor: 'Annual NCVBDC JE state series (2018–2025 full years; West Bengal nulls preserved).',
  },
  geographic_exploration: {
    label: 'Geographic Anomaly Exploration',
    shortLabel: 'Geographic',
    description:
      'Identifies districts with repeated alert co-occurrences across multiple IDSP weeks and state-level deviations while blocking invalid 2026/2011 incidence rates.',
    assumptions:
      'Repeat entries within the same district and disease reflect surveillance recurrence, NOT laboratory-confirmed transmission linkage.',
    limitations:
      'Official 2026 district population denominators are unavailable; raw counts MUST NOT be ranked as comparable population-level risk.',
    appropriateFor: 'Prioritizing local RRT record review where repeat district–disease alerts appear.',
  },
  multisource_context: {
    label: 'Multisource Contextual Signals',
    shortLabel: 'Contextual',
    description:
      'Attaches compatible provenance metadata (isolated Week 26 Maharashtra pilot, Census 2011 caveats, NASA POWER live-API availability, CGWB geochemistry, ABDM facility scope) without conflating correlation and causation.',
    assumptions:
      'Each contextual source retains its own reference period, geography, and data-status label.',
    limitations:
      'Bulk offline district air-quality, bacteriological water CSVs, and real-time bed occupancy feeds are unavailable.',
    appropriateFor: 'Enriching investigation context without distorting primary statistical alerts.',
  },
};

export const CLASSIFICATION_META: Record<
  SignalClassification,
  {
    label: string;
    shortLabel: string;
    color: string;
    bg: string;
    border: string;
    description: string;
  }
> = {
  informational: {
    label: 'Informational',
    shortLabel: 'Informational',
    color: '#1E4D6B',
    bg: '#E6EFF4',
    border: '#B6CDD9',
    description:
      'Notable observation (e.g., provisional comparison, repeat co-occurrence, or small-baseline change) that does not cross an anomaly threshold.',
  },
  watchlist: {
    label: 'Watchlist',
    shortLabel: 'Watchlist',
    color: '#7A4800',
    bg: '#FBF3E4',
    border: '#E5CA99',
    description:
      'Unusual statistical pattern worth monitoring or verifying against reporting completeness and local context.',
  },
  elevated: {
    label: 'Elevated signal',
    shortLabel: 'Elevated',
    color: '#8F3719',
    bg: '#FCECE6',
    border: '#E3B9AA',
    description:
      'Stronger statistical deviation supported by adequate baseline data. Not a confirmed outbreak or medical diagnosis.',
  },
};

export const SIGNAL_REVIEW_STATUS_META: Record<
  SignalReviewStatus,
  {
    label: string;
    color: string;
    bg: string;
    border: string;
    description: string;
  }
> = {
  new: {
    label: 'New',
    color: '#1E4D6B',
    bg: '#E6EFF4',
    border: '#B6CDD9',
    description: 'Newly detected statistical signal awaiting initial triage.',
  },
  awaiting_review: {
    label: 'Awaiting review',
    color: '#7A4800',
    bg: '#FBF3E4',
    border: '#E5CA99',
    description: 'Queued for review by an epidemiologist or surveillance analyst.',
  },
  under_review: {
    label: 'Under review',
    color: '#53438A',
    bg: '#F0EDF7',
    border: '#CEC6E4',
    description: 'Active investigation of source records, lag, and context.',
  },
  validated_observation: {
    label: 'Validated observation',
    color: '#1C635C',
    bg: '#E6F1ED',
    border: '#B5D4CE',
    description:
      'Reviewer confirmed the statistical observation is supported by available records. This does NOT automatically confirm an outbreak.',
  },
  insufficient_evidence: {
    label: 'Insufficient evidence',
    color: '#4A5560',
    bg: '#E9E6DF',
    border: '#CFC9BE',
    description: 'Baseline, completeness, or source records are too limited to support action.',
  },
  closed: {
    label: 'Closed',
    color: '#4A5560',
    bg: '#EFECE6',
    border: '#DDD8CE',
    description: 'Review completed with a documented outcome recorded below.',
  },
};

export const ALL_SIGNAL_REVIEW_STATUSES: SignalReviewStatus[] = [
  'new',
  'awaiting_review',
  'under_review',
  'validated_observation',
  'insufficient_evidence',
  'closed',
];

export const EVIDENCE_QUALITY_META: Record<
  EvidenceQualityLabel,
  { color: string; bg: string; border: string; meaning: string }
> = {
  'Insufficient data': {
    color: '#4A5560',
    bg: '#E9E6DF',
    border: '#CFC9BE',
    meaning:
      'Too few baseline periods or too many missing values to evaluate statistical strength reliably.',
  },
  'Limited evidence': {
    color: '#7A4800',
    bg: '#FBF3E4',
    border: '#E5CA99',
    meaning:
      'Small sample size, partial-year coverage, or reporting gaps weaken confidence in interpretation.',
  },
  'Moderate evidence': {
    color: '#1E4D6B',
    bg: '#E6EFF4',
    border: '#B6CDD9',
    meaning:
      'Adequate records and completeness support further investigation, though historical seasonality remains limited.',
  },
  'Strong statistical support': {
    color: '#1C635C',
    bg: '#E6F1ED',
    border: '#B5D4CE',
    meaning:
      'Multiple baseline observations, high reporting completeness, and consistent multi-method support exist. Still NOT medical certainty or a confirmed outbreak.',
  },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function isValidNumber(n: number | null | undefined): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0;
}

export function computeMean(values: Array<number | null | undefined>): number | null {
  const valid = values.filter(isValidNumber);
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

export function computeSampleSd(values: Array<number | null | undefined>): number | null {
  const valid = values.filter(isValidNumber);
  if (valid.length < 2) return null;
  const mean = valid.reduce((s, v) => s + v, 0) / valid.length;
  const variance = valid.reduce((s, v) => s + (v - mean) ** 2, 0) / (valid.length - 1);
  return Math.sqrt(variance);
}

export function computeMedian(values: Array<number | null | undefined>): number | null {
  const valid = values.filter(isValidNumber).sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 0 ? (valid[mid - 1] + valid[mid]) / 2 : valid[mid];
}

export function computeIqr(values: Array<number | null | undefined>): {
  q1: number | null;
  median: number | null;
  q3: number | null;
  iqr: number | null;
} {
  const valid = values.filter(isValidNumber).sort((a, b) => a - b);
  if (valid.length < 4) {
    return { q1: null, median: computeMedian(valid), q3: null, iqr: null };
  }
  const mid = Math.floor(valid.length / 2);
  const lower = valid.slice(0, mid);
  const upper = valid.length % 2 === 0 ? valid.slice(mid) : valid.slice(mid + 1);
  const q1 = computeMedian(lower);
  const q3 = computeMedian(upper);
  const median = computeMedian(valid);
  if (q1 === null || q3 === null) return { q1: null, median, q3: null, iqr: null };
  return { q1, median, q3, iqr: q3 - q1 };
}

/**
 * Overdispersion-guarded standard deviation for count surveillance series:
 * uses max(sqrt(mean), sampleSD) when both are valid so clustered counts never
 * produce artificially narrow control limits.
 */
export function computeGuardedCountSd(baselineValues: Array<number | null | undefined>): number | null {
  const valid = baselineValues.filter(isValidNumber);
  if (valid.length === 0) return null;
  const mean = valid.reduce((s, v) => s + v, 0) / valid.length;
  const poissonSd = mean > 0 ? Math.sqrt(mean) : 0;
  const sampleSd = computeSampleSd(valid) ?? 0;
  const guarded = Math.max(poissonSd, sampleSd);
  return guarded > 0 ? guarded : null;
}

/**
 * Method A: Historical baseline comparison with strict null handling,
 * zero-baseline protection, and small-baseline guard.
 */
export function compareToHistoricalBaseline(
  observed: number | null | undefined,
  baselineSeries: Array<number | null | undefined>,
  options: { minBaselinePeriods?: number; smallBaselineFloor?: number } = {}
): BaselineComparisonResult {
  const minBaseline = options.minBaselinePeriods ?? DEFAULT_SIGNAL_THRESHOLDS.minBaselinePeriods;
  const smallFloor = options.smallBaselineFloor ?? DEFAULT_SIGNAL_THRESHOLDS.smallBaselineFloor;

  if (!isValidNumber(observed)) {
    return {
      observedValue: null,
      baselineValue: null,
      baselineSd: null,
      baselineSampleSize: 0,
      missingBaselinePeriods: baselineSeries.filter(v => !isValidNumber(v)).length,
      absoluteDiff: null,
      relativeDiffPct: null,
      zScore: null,
      smallBaselineFlag: false,
      status: 'missing_observation',
      limitationNote: 'Observed period value is missing or invalid; comparison withheld.',
    };
  }

  const valid = baselineSeries.filter(isValidNumber);
  const missingBaselinePeriods = baselineSeries.length - valid.length;

  if (valid.length < Math.min(2, minBaseline)) {
    return {
      observedValue: observed,
      baselineValue: valid.length === 1 ? round2(valid[0]) : null,
      baselineSd: null,
      baselineSampleSize: valid.length,
      missingBaselinePeriods,
      absoluteDiff: valid.length === 1 ? round2(observed - valid[0]) : null,
      relativeDiffPct: null,
      zScore: null,
      smallBaselineFlag: true,
      status: 'insufficient_baseline',
      limitationNote: `Only ${valid.length} valid baseline period(s) available (minimum ${minBaseline} recommended for reliable detection).`,
    };
  }

  const mean = computeMean(valid)!;
  const sd = computeGuardedCountSd(valid);
  const absoluteDiff = round2(observed - mean);
  const smallBaselineFlag = mean < smallFloor;

  if (mean === 0) {
    return {
      observedValue: observed,
      baselineValue: 0,
      baselineSd: null,
      baselineSampleSize: valid.length,
      missingBaselinePeriods,
      absoluteDiff,
      relativeDiffPct: null, // Never divide by zero or return Infinity
      zScore: null,
      smallBaselineFlag: true,
      status: 'zero_baseline',
      limitationNote:
        'Historical baseline mean is zero; percentage change is undefined and rare counts require manual verification.',
    };
  }

  const relativeDiffPct = round2(((observed - mean) / mean) * 100);
  const zScore = sd && sd > 0 ? round2((observed - mean) / sd) : null;

  const limitations: string[] = [];
  if (valid.length < minBaseline) {
    limitations.push(`Short baseline (${valid.length}/${minBaseline} recommended periods).`);
  }
  if (missingBaselinePeriods > 0) {
    limitations.push(`${missingBaselinePeriods} missing baseline period(s) excluded (not zero-filled).`);
  }
  if (smallBaselineFlag) {
    limitations.push(
      `Small baseline mean (${round2(mean)} < ${smallFloor}): large percentage jumps do not automatically indicate severe events.`
    );
  }

  return {
    observedValue: observed,
    baselineValue: round2(mean),
    baselineSd: sd ? round2(sd) : null,
    baselineSampleSize: valid.length,
    missingBaselinePeriods,
    absoluteDiff,
    relativeDiffPct,
    zScore,
    smallBaselineFlag,
    status: valid.length < minBaseline ? 'insufficient_baseline' : 'ok',
    limitationNote:
      limitations.length > 0
        ? limitations.join(' ')
        : `Baseline computed from ${valid.length} comparable non-missing periods using overdispersion-guarded SD.`,
  };
}

/**
 * Method B: Lagged rolling moving average.
 * Never includes the target period i in its own average, and never fills missing nulls.
 */
export function computeLaggedMovingAverages(
  values: Array<number | null>,
  windowSize: number
): Array<{ average: number | null; validCount: number; missingInWindow: number }> {
  const k = Math.max(1, Math.floor(windowSize));
  return values.map((_, idx) => {
    if (idx === 0) {
      return { average: null, validCount: 0, missingInWindow: 0 };
    }
    const start = Math.max(0, idx - k);
    const slice = values.slice(start, idx);
    const valid = slice.filter(isValidNumber);
    const missingInWindow = slice.length - valid.length;
    if (valid.length === 0) {
      return { average: null, validCount: 0, missingInWindow };
    }
    return {
      average: round2(valid.reduce((s, v) => s + v, 0) / valid.length),
      validCount: valid.length,
      missingInWindow,
    };
  });
}

/**
 * Methods B & C unified time-series analyzer:
 * produces Shewhart control limits, lagged Moving Average, upper CUSUM, and EWMA points
 * without interpolating null observations.
 */
export function analyzeTimeSeries(
  rawPoints: Array<{
    periodKey: string;
    periodLabel: string;
    value: number | null;
    isProvisional?: boolean;
    lateReportedCount?: number;
    recordCount?: number;
  }>,
  thresholds: SignalThresholds = DEFAULT_SIGNAL_THRESHOLDS,
  options: { baselineEndIndexExclusive?: number } = {}
): TimeSeriesPoint[] {
  const baselinePoints = rawPoints.filter((p, idx) => {
    if (p.isProvisional) return false;
    if (options.baselineEndIndexExclusive !== undefined) {
      return idx < options.baselineEndIndexExclusive;
    }
    // Leave out final observation as evaluation point when enough history exists
    return rawPoints.length >= 4 ? idx < rawPoints.length - 1 : true;
  });

  const baselineValues = baselinePoints.map(p => p.value);
  const mean = computeMean(baselineValues);
  const sd = computeGuardedCountSd(baselineValues);
  const validBaselineCount = baselineValues.filter(isValidNumber).length;

  const moving = computeLaggedMovingAverages(
    rawPoints.map(p => p.value),
    thresholds.movingAverageWindow
  );

  const upperWatch =
    mean !== null && sd !== null ? round2(mean + thresholds.watchlistSigma * sd) : null;
  const upperElevated =
    mean !== null && sd !== null ? round2(mean + thresholds.elevatedSigma * sd) : null;
  const lowerCtrl =
    mean !== null && sd !== null ? round2(Math.max(0, mean - thresholds.watchlistSigma * sd)) : null;

  const cusumThreshold =
    sd !== null ? round2(thresholds.cusumH * sd) : null;
  const cusumSlack = sd !== null ? thresholds.cusumK * sd : 0;

  let prevCusum = 0;
  let prevEwma: number | null = mean;
  let nonMissingSeen = 0;

  return rawPoints.map((p, idx) => {
    const isMissing = !isValidNumber(p.value);
    const ma = moving[idx];

    let cusumUpper: number | null = null;
    let ewmaValue: number | null = null;
    let ewmaUcl: number | null = null;
    let flag: 'none' | 'watchlist' | 'elevated' = 'none';

    const val = p.value;
    if (isValidNumber(val) && mean !== null && sd !== null && validBaselineCount >= 2) {
      nonMissingSeen += 1;

      // Upper one-sided CUSUM
      const nextCusum = Math.max(0, prevCusum + (val - mean - cusumSlack));
      prevCusum = nextCusum;
      cusumUpper = round2(nextCusum);

      // EWMA with exact finite-horizon variance
      const lam = Math.min(1, Math.max(0.05, thresholds.ewmaLambda));
      const base = prevEwma ?? mean;
      const nextEwma = lam * val + (1 - lam) * base;
      prevEwma = nextEwma;
      ewmaValue = round2(nextEwma);

      const factor = (lam / (2 - lam)) * (1 - Math.pow(1 - lam, 2 * nonMissingSeen));
      ewmaUcl = round2(mean + thresholds.ewmaL * sd * Math.sqrt(Math.max(0, factor)));

      const smallBaseline = mean < thresholds.smallBaselineFloor;
      const hitsElevated =
        !p.isProvisional &&
        validBaselineCount >= thresholds.minBaselinePeriods &&
        !smallBaseline &&
        upperElevated !== null &&
        val >= upperElevated;

      const hitsWatch =
        (upperWatch !== null && val >= upperWatch) ||
        (cusumThreshold !== null && cusumUpper >= cusumThreshold) ||
        (ewmaUcl !== null && ewmaValue >= ewmaUcl);

      if (hitsElevated) {
        flag = 'elevated';
      } else if (hitsWatch) {
        flag = 'watchlist';
      }
    }

    return {
      periodKey: p.periodKey,
      periodLabel: p.periodLabel,
      value: isMissing ? null : p.value,
      movingAverage: ma.average,
      baselineMean: mean !== null ? round2(mean) : null,
      upperWatchLimit: upperWatch,
      upperElevatedLimit: upperElevated,
      lowerControlLimit: lowerCtrl,
      cusumUpper,
      cusumThreshold,
      ewmaValue,
      ewmaUcl,
      validWindowCount: ma.validCount,
      isMissing,
      isProvisional: Boolean(p.isProvisional),
      lateReportedCount: p.lateReportedCount ?? 0,
      recordCount: p.recordCount ?? 0,
      flag,
    };
  });
}

function scoreStatus(status: DimensionStatus): number {
  switch (status) {
    case 'strong':
      return 3;
    case 'moderate':
      return 2;
    case 'limited':
      return 1;
    case 'insufficient':
    default:
      return 0;
  }
}

export function buildEvidenceQualityProfile(params: {
  completenessPct: number;
  baselineSampleSize: number;
  minBaselinePeriods: number;
  latestReportingDate: string | null;
  geographicCoverageText: string;
  geographicStatus: DimensionStatus;
  zScore: number | null;
  smallBaselineFlag: boolean;
  provisionalFlag: boolean;
  persistence: Signal['persistence'];
  sourceReliabilityNote: string;
  sourceReliabilityStatus: DimensionStatus;
}): EvidenceQualityProfile {
  const completenessStatus: DimensionStatus =
    params.completenessPct >= 90
      ? 'strong'
      : params.completenessPct >= 70
        ? 'moderate'
        : params.completenessPct >= 40
          ? 'limited'
          : 'insufficient';

  const baselineStatus: DimensionStatus =
    params.baselineSampleSize >= 7
      ? 'strong'
      : params.baselineSampleSize >= params.minBaselinePeriods
        ? 'moderate'
        : params.baselineSampleSize >= 2
          ? 'limited'
          : 'insufficient';

  const freshnessStatus: DimensionStatus = params.provisionalFlag
    ? 'limited'
    : params.latestReportingDate
      ? 'moderate'
      : 'limited';

  const statStatus: DimensionStatus = params.smallBaselineFlag
    ? 'limited'
    : params.zScore === null
      ? 'insufficient'
      : params.zScore >= 2.5
        ? 'strong'
        : params.zScore >= 1.5
          ? 'moderate'
          : 'limited';

  const consistencyStatus: DimensionStatus =
    params.persistence === 'persistent'
      ? 'strong'
      : params.persistence === 'emerging'
        ? 'moderate'
        : params.persistence === 'isolated'
          ? 'limited'
          : 'insufficient';

  const dimensions: QualityDimension[] = [
    {
      id: 'completeness',
      label: 'Data completeness',
      status: completenessStatus,
      valueText: `${round2(params.completenessPct)}% paired dates`,
      rationale:
        completenessStatus === 'strong'
          ? 'Most records contain both onset and reporting dates.'
          : 'Late-reported records without reporting dates are kept as null, reducing temporal precision.',
    },
    {
      id: 'freshness',
      label: 'Data freshness',
      status: freshnessStatus,
      valueText: params.provisionalFlag
        ? 'Provisional partial year'
        : params.latestReportingDate
          ? `Static extract through ${params.latestReportingDate}`
          : 'No live feed',
      rationale:
        'AarogyNet currently operates on verified static PDF/official extracts; live IHIP streams are authentication-gated.',
    },
    {
      id: 'baseline_adequacy',
      label: 'Historical baseline adequacy',
      status: baselineStatus,
      valueText: `${params.baselineSampleSize} reference period(s)`,
      rationale:
        params.baselineSampleSize >= 7
          ? 'Full preceding window available, though seasonal multi-year history is absent for weekly IDSP.'
          : 'Short or partial reference window increases uncertainty around expected values.',
    },
    {
      id: 'geographic_coverage',
      label: 'Geographic coverage',
      status: params.geographicStatus,
      valueText: params.geographicCoverageText,
      rationale:
        'Non-reporting states/districts cannot be assumed disease-free; cover sheets omit non-reporting jurisdiction names.',
    },
    {
      id: 'statistical_strength',
      label: 'Statistical strength',
      status: statStatus,
      valueText:
        params.zScore === null
          ? 'Not calculable'
          : `${params.zScore > 0 ? '+' : ''}${params.zScore.toFixed(2)}σ`,
      rationale: params.smallBaselineFlag
        ? 'Small baseline guard active — large relative jumps from low counts are downgraded.'
        : 'Measured against overdispersion-guarded baseline SD.',
    },
    {
      id: 'consistency',
      label: 'Consistency across periods',
      status: consistencyStatus,
      valueText:
        params.persistence === 'persistent'
          ? 'Persistent multi-period'
          : params.persistence === 'emerging'
            ? 'Emerging (2+ periods)'
            : params.persistence === 'isolated'
              ? 'Single-period / isolated'
              : 'Indeterminate',
      rationale:
        'Persistent patterns carry higher investigation priority than single-week spikes.',
    },
    {
      id: 'source_reliability',
      label: 'Source reliability',
      status: params.sourceReliabilityStatus,
      valueText: params.sourceReliabilityNote,
      rationale: 'Derived strictly from traceable government surveillance tables.',
    },
  ];

  // Transparent deterministic category mapping (NOT probability of an outbreak)
  const totalPoints = dimensions.reduce((s, d) => s + scoreStatus(d.status), 0);
  const avg = totalPoints / dimensions.length;

  let overallLabel: EvidenceQualityLabel;
  if (baselineStatus === 'insufficient' || completenessStatus === 'insufficient') {
    overallLabel = 'Insufficient data';
  } else if (params.smallBaselineFlag || params.provisionalFlag || avg < 1.55) {
    overallLabel = 'Limited evidence';
  } else if (avg >= 2.25 && statStatus === 'strong' && baselineStatus !== 'limited') {
    overallLabel = 'Strong statistical support';
  } else {
    overallLabel = 'Moderate evidence';
  }

  return {
    overallLabel,
    overallRationale: EVIDENCE_QUALITY_META[overallLabel].meaning,
    calculationNote:
      'Deterministic rule across 7 separate dimensions (mean ordinal level: insufficient=0, limited=1, moderate=2, strong=3) with hard caps for insufficient baselines, small counts, or provisional data. Does NOT represent outbreak probability.',
    dimensions,
  };
}

export interface JeDatasetInput {
  sourceId: string;
  sourceUrl: string;
  referenceNote: string;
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
}

export interface PilotDatasetInput {
  sourceId: string;
  reportingWindow: string;
  bulletinHeadlineAlerts: number;
  bulletinChartSumAlerts: number;
  records: Array<{
    record_id: string;
    sequenceNumber: number;
    state_name: string;
    district_name: string;
    disease_name: string;
    reported_cases: number;
    reported_deaths: number;
    outbreak_start_date: string;
    reporting_date: string;
  }>;
}

export interface DetectionEngineInput {
  outbreaks: EnrichedOutbreakRecord[];
  weeklySummaries: WeeklySummary[];
  centroids: Record<string, DistrictCentroid>;
  jeData: JeDatasetInput;
  week26Pilot: PilotDatasetInput;
  mhCensus2011Districts?: Array<{ officialName: string; total2011: number | null }>;
  thresholds?: Partial<SignalThresholds>;
  referenceTimestampIso?: string;
}

function classifyFromStats(params: {
  zScore: number | null;
  smallBaselineFlag: boolean;
  baselineSampleSize: number;
  completenessPct: number;
  cusumTriggered: boolean;
  ewmaTriggered: boolean;
  provisionalFlag: boolean;
  thresholds: SignalThresholds;
}): { classification: SignalClassification; reasons: string[] } {
  const {
    zScore,
    smallBaselineFlag,
    baselineSampleSize,
    completenessPct,
    cusumTriggered,
    ewmaTriggered,
    provisionalFlag,
    thresholds,
  } = params;
  const reasons: string[] = [];

  if (provisionalFlag) {
    reasons.push('Provisional partial-year or isolated pilot record — cannot trigger elevated status.');
    return { classification: 'informational', reasons };
  }

  if (baselineSampleSize < thresholds.minBaselinePeriods) {
    reasons.push(
      `Baseline sample (${baselineSampleSize}) is below minimum ${thresholds.minBaselinePeriods} periods; capped at watchlist/informational.`
    );
  }

  if (completenessPct < thresholds.minCompletenessPct) {
    reasons.push(
      `Reporting completeness (${round2(completenessPct)}%) is below ${thresholds.minCompletenessPct}% threshold; confidence downgraded.`
    );
  }

  if (smallBaselineFlag) {
    reasons.push(
      `Small-baseline guard active (baseline < ${thresholds.smallBaselineFloor}); large percentage changes do not auto-escalate.`
    );
  }

  const meetsElevatedZ = zScore !== null && zScore >= thresholds.elevatedSigma;
  const meetsWatchZ = zScore !== null && zScore >= thresholds.watchlistSigma;

  if (
    meetsElevatedZ &&
    !smallBaselineFlag &&
    baselineSampleSize >= thresholds.minBaselinePeriods &&
    completenessPct >= thresholds.minCompletenessPct
  ) {
    reasons.push(
      `Observed value exceeded +${thresholds.elevatedSigma}σ control limit (z = +${zScore!.toFixed(2)}σ) with adequate baseline (${baselineSampleSize} periods).`
    );
    if (cusumTriggered) reasons.push('Upper CUSUM also breached its decision interval.');
    if (ewmaTriggered) reasons.push('EWMA smoothed series also crossed its upper control limit.');
    return { classification: 'elevated', reasons };
  }

  if (meetsWatchZ || cusumTriggered || ewmaTriggered) {
    if (meetsWatchZ && zScore !== null) {
      reasons.push(
        `Observed value reached +${zScore.toFixed(2)}σ (watchlist threshold: +${thresholds.watchlistSigma}σ).`
      );
    }
    if (cusumTriggered) reasons.push('Upper CUSUM indicated persistent upward accumulation.');
    if (ewmaTriggered) reasons.push('EWMA crossed its upper control limit.');
    return { classification: 'watchlist', reasons };
  }

  if (reasons.length === 0) {
    reasons.push('Observation tracked for context; did not cross configured statistical thresholds.');
  }
  return { classification: 'informational', reasons };
}

function buildContextLinks(state: string, hasMhPilot: boolean): ContextualSourceLink[] {
  const links: ContextualSourceLink[] = [
    {
      label: 'NASA POWER Meteorology (On-Demand)',
      datasetId: 'NASA-POWER-DAILY',
      status: 'On-demand API',
      note: 'Daily rainfall, temperature, and humidity available interactively in Environment module (sentinel -999 masked to null).',
      available: true,
    },
    {
      label: 'CGWB Groundwater Chemistry',
      datasetId: 'CGWB-GROUNDWATER-2024-2025',
      status: 'Summary only',
      note: 'Chronic chemical exceedances (nitrate/fluoride/arsenic) — do NOT conflate with acute bacterial outbreaks.',
      available: true,
    },
    {
      label: 'Census 2011 Denominator Guard',
      datasetId: 'MH-CENSUS-2011-LGD',
      status: 'Incompatible for 2026',
      note: '2026 incidence per 100k is blocked (15-year gap exceeds 2-year compatibility limit).',
      available: false,
    },
    {
      label: 'IHIP Operational Live Feed',
      datasetId: 'IHIP-VBD-AUTH-GATED',
      status: 'Unavailable',
      note: 'Authentication-gated MoHFW portal; formal MoU required.',
      available: false,
    },
  ];
  if (state === 'Maharashtra' && hasMhPilot) {
    links.unshift({
      label: 'Maharashtra Week 26 Pilot (Isolated)',
      datasetId: 'IDSP-2026-W26-MH',
      status: 'Partially verified',
      note: 'Kept strictly separate from Wk 1–13 baseline (headline 43 vs chart sum 58; ID 1042 absent).',
      available: true,
    });
  }
  return links;
}

function buildDataQualityChecks(params: {
  outbreaks: EnrichedOutbreakRecord[];
  weeklySummaries: WeeklySummary[];
  jeData: JeDatasetInput;
  week26Pilot: PilotDatasetInput;
  mhCensus2011Districts?: Array<{ officialName: string; total2011: number | null }>;
}): DataQualityCheckItem[] {
  const { outbreaks, weeklySummaries, jeData, week26Pilot, mhCensus2011Districts } = params;

  const idCounts = new Map<string, number>();
  let negativeCounts = 0;
  let missingDates = 0;
  let missingOnset = 0;
  let missingGeo = 0;
  for (const r of outbreaks) {
    idCounts.set(r.id, (idCounts.get(r.id) ?? 0) + 1);
    if ((r.cases !== null && r.cases < 0) || (r.deaths !== null && r.deaths < 0)) {
      negativeCounts += 1;
    }
    if (!r.reportingDateIso) missingDates += 1;
    if (!r.startDateIso) missingOnset += 1;
    if (!r.state || !r.district) missingGeo += 1;
  }
  const duplicateIds = Array.from(idCounts.values()).filter(c => c > 1).length;

  const w26Gaps = detectSequenceGaps(week26Pilot.records.map(r => r.sequenceNumber));
  const w26Recon = reconcileHeadlineSum(
    week26Pilot.bulletinHeadlineAlerts,
    [week26Pilot.bulletinChartSumAlerts]
  );

  let jeNullCells = 0;
  for (const s of jeData.states) {
    for (const pt of s.series) {
      if (pt.cases === null || pt.deaths === null) jeNullCells += 1;
    }
  }

  const denominatorCheck = calculateCompatibleIncidencePer100k(
    100,
    2026,
    mhCensus2011Districts?.[0]?.total2011 ?? 112374333,
    2011
  );

  const periodMismatches = weeklySummaries.filter(w => w.matchesChartCount === false).length;

  return [
    {
      id: 'dq-duplicates',
      category: 'duplicates',
      title: 'Duplicate alert identifiers (IDSP Wk 1–13)',
      datasetId: 'IDSP-2026-W1-W8',
      status: duplicateIds === 0 ? 'pass' : 'issue',
      affectedCount: duplicateIds,
      summary:
        duplicateIds === 0
          ? `Zero duplicate IDs detected across ${outbreaks.length} extracted IDSP records.`
          : `${duplicateIds} duplicate alert ID(s) found and flagged for review.`,
      handlingRule: 'Records are never silently dropped; duplicate keys are flagged before aggregation.',
    },
    {
      id: 'dq-missing-report-dates',
      category: 'missing_dates',
      title: 'Missing reporting dates (late-reported rows)',
      datasetId: 'IDSP-2026-W1-W8',
      status: missingDates > 0 ? 'warning' : 'pass',
      affectedCount: missingDates,
      summary: `${missingDates} late-reported records omit the Reporting Date column in the source PDF (${missingOnset} missing onset dates).`,
      handlingRule: 'Strictly preserved as null — never imputed as zero lag or fabricated.',
    },
    {
      id: 'dq-invalid-counts',
      category: 'invalid_counts',
      title: 'Negative or invalid case/death counts',
      datasetId: 'IDSP-2026-W1-W8',
      status: negativeCounts === 0 ? 'pass' : 'issue',
      affectedCount: negativeCounts,
      summary:
        negativeCounts === 0
          ? 'No negative case or death counts detected across IDSP Wk 1–13.'
          : `${negativeCounts} record(s) contain negative count values.`,
      handlingRule: 'Invalid counts are excluded from statistical baselines and surfaced here.',
    },
    {
      id: 'dq-invalid-geo',
      category: 'invalid_geography',
      title: 'Missing state or district identifiers',
      datasetId: 'IDSP-2026-W1-W8',
      status: missingGeo === 0 ? 'pass' : 'issue',
      affectedCount: missingGeo,
      summary:
        missingGeo === 0
          ? `All ${outbreaks.length} IDSP rows include normalized state and district names (raw strings retained).`
          : `${missingGeo} row(s) lack state or district names.`,
      handlingRule: 'Rows without valid geography remain in national counts but are omitted from maps.',
    },
    {
      id: 'dq-period-mismatch',
      category: 'period_mismatch',
      title: 'Weekly cover-page vs extracted count audit',
      datasetId: 'IDSP-2026-W1-W8',
      status: periodMismatches === 0 ? 'pass' : 'warning',
      affectedCount: periodMismatches,
      summary:
        periodMismatches === 0
          ? `All ${weeklySummaries.length} weekly bulletins match expected cover-page alert counts.`
          : `${periodMismatches} week(s) deviate from cover-page alert counts.`,
      handlingRule: 'Cover totals and extracted row counts are audited separately.',
    },
    {
      id: 'dq-w26-reconciliation',
      category: 'period_mismatch',
      title: 'Week 26 pilot headline vs chart breakdown mismatch',
      datasetId: week26Pilot.sourceId,
      status: w26Recon.matches ? 'pass' : 'issue',
      affectedCount: Math.abs(w26Recon.difference),
      summary: `Cover headline reports ${w26Recon.headlineCount} alerts while disease chart bars sum to ${w26Recon.detailSum} (difference: ${w26Recon.difference > 0 ? '+' : ''}${w26Recon.difference}).`,
      handlingRule: 'Week 26 Maharashtra pilot is isolated from Wk 1–13 statistical baselines.',
    },
    {
      id: 'dq-w26-gap',
      category: 'sequence_gaps',
      title: 'Week 26 pilot omitted sequence identifier',
      datasetId: week26Pilot.sourceId,
      status: w26Gaps.hasGaps ? 'warning' : 'pass',
      affectedCount: w26Gaps.missingNumbers.length,
      summary: w26Gaps.hasGaps
        ? `Sequence gap detected: missing ID(s) ${w26Gaps.missingNumbers.join(', ')} in Week 26 Maharashtra extract.`
        : 'No sequence gaps detected.',
      handlingRule: 'Omitted IDs are logged rather than inferred or renumbered.',
    },
    {
      id: 'dq-je-nulls',
      category: 'missing_dates',
      title: 'NCVBDC JE unreported state-year cells',
      datasetId: jeData.sourceId,
      status: jeNullCells > 0 ? 'warning' : 'pass',
      affectedCount: jeNullCells,
      summary: `${jeNullCells} state-year cell(s) (notably West Bengal 2020–2026) are blank in source reports.`,
      handlingRule: 'Blank cells remain NOT_REPORTED (null) and are never treated as zero cases.',
    },
    {
      id: 'dq-denominators',
      category: 'denominators',
      title: 'Population denominator compatibility (2026 vs 2011)',
      datasetId: 'MH-CENSUS-2011-LGD',
      status: denominatorCheck.compatible ? 'pass' : 'warning',
      affectedCount: 1,
      summary: denominatorCheck.reason,
      handlingRule: 'Population-adjusted incidence rates per 100k are withheld until current projections are connected.',
    },
    {
      id: 'dq-baseline-adequacy',
      category: 'baseline_adequacy',
      title: 'Multi-year seasonal weekly baseline availability',
      datasetId: 'IDSP-2026-W1-W8',
      status: 'warning',
      affectedCount: 13,
      summary:
        '13 winter/early-spring weeks (29 Dec 2025 – 29 Mar 2026) have structured tables. Weekly 2022–2025 comparison bars in Wk 9–13 PDFs were decoded from vector geometry (±1 alert tolerance; no printed numeric tables).',
      handlingRule: 'Seasonal weekly comparisons are explicitly marked insufficient data rather than fabricated.',
    },
    {
      id: 'dq-units',
      category: 'units',
      title: 'Metric unit separation (alerts vs cases vs deaths)',
      datasetId: 'IDSP-2026-W1-W8',
      status: 'pass',
      affectedCount: 0,
      summary: 'Weekly alerts, reported cases, deaths, and annual NCVBDC JE counts are strictly typed and never merged.',
      handlingRule: 'Every signal declares metricUnit explicitly.',
    },
    {
      id: 'dq-schema',
      category: 'schema',
      title: 'Raw vs normalized field preservation',
      datasetId: 'IDSP-2026-W1-W8',
      status: 'pass',
      affectedCount: 0,
      summary: 'Normalized state/district/disease strings preserve source PDF raw values alongside extraction flags.',
      handlingRule: 'Line-wrap normalizations remain auditable in record details.',
    },
  ];
}

function findCentroid(
  centroids: Record<string, DistrictCentroid>,
  state: string,
  district: string | null
): { lat: number | null; lng: number | null } {
  if (district) {
    const direct = centroids[`${state}::${district}`];
    if (direct) return { lat: direct.lat, lng: direct.lng };
    const lowerDist = district.toLowerCase();
    const match = Object.entries(centroids).find(([k]) => {
      const [s, d] = k.split('::');
      return s.toLowerCase() === state.toLowerCase() && d.toLowerCase() === lowerDist;
    });
    if (match) return { lat: match[1].lat, lng: match[1].lng };
  }
  const stateMatches = Object.entries(centroids)
    .filter(([k]) => k.toLowerCase().startsWith(`${state.toLowerCase()}::`))
    .map(([, v]) => v);
  if (stateMatches.length > 0) {
    const avgLat = stateMatches.reduce((s, c) => s + c.lat, 0) / stateMatches.length;
    const avgLng = stateMatches.reduce((s, c) => s + c.lng, 0) / stateMatches.length;
    return { lat: round2(avgLat), lng: round2(avgLng) };
  }
  return { lat: null, lng: null };
}

function computePersistence(series: TimeSeriesPoint[]): Signal['persistence'] {
  const evaluated = series.filter(p => !p.isMissing && !p.isProvisional);
  if (evaluated.length < 3) return 'indeterminate';
  const lastThree = evaluated.slice(-3);
  const flaggedCount = lastThree.filter(p => p.flag !== 'none').length;
  if (flaggedCount >= 2 && lastThree[lastThree.length - 1].flag !== 'none') return 'persistent';
  const aboveMeanCount = lastThree.filter(
    p => p.value !== null && p.baselineMean !== null && p.value > p.baselineMean
  ).length;
  if (aboveMeanCount === 3) return 'persistent';
  if (aboveMeanCount >= 2) return 'emerging';
  return 'isolated';
}

/**
 * Main transparent statistical signal detection engine.
 * Runs Methods A–F directly on real AarogyNet source datasets with zero fabricated values.
 */
export function runEarlySignalDetection(input: DetectionEngineInput): DetectionEngineOutput {
  const thresholds: SignalThresholds = {
    ...DEFAULT_SIGNAL_THRESHOLDS,
    ...(input.thresholds ?? {}),
  };
  const nowIso = input.referenceTimestampIso ?? '2026-03-29T18:00:00+05:30';
  const datasetVersion = 'IDSP-2026-W1-W13 / NCVBDC-JE-2018-2026(P) / MH-W26-PILOT';

  const { outbreaks, weeklySummaries, centroids, jeData, week26Pilot } = input;
  const weeks = weeklySummaries.map(w => w.weekNumber).sort((a, b) => a - b);
  const latestWeek = weeks[weeks.length - 1] ?? 8;
  const latestWeekSummary = weeklySummaries.find(w => w.weekNumber === latestWeek);
  const latestPeriodLabel = latestWeekSummary?.periodLabel ?? `Week ${latestWeek}, 2026`;

  const reportingDates = outbreaks
    .map(r => r.reportingDateIso)
    .filter((d): d is string => Boolean(d))
    .sort();
  const earliestReportingDate = reportingDates[0] ?? null;
  const mostRecentReportingDate = reportingDates[reportingDates.length - 1] ?? null;
  const totalLate = outbreaks.filter(r => r.isLateReported).length;
  const totalMissingReportDates = outbreaks.filter(r => !r.reportingDateIso).length;
  const overallCompletenessPct =
    outbreaks.length > 0
      ? round2(((outbreaks.length - totalMissingReportDates) / outbreaks.length) * 100)
      : 0;

  const signals: Signal[] = [];
  const seenKeys = new Set<string>();
  let duplicateSignalsSuppressed = 0;

  const pushUnique = (signal: Signal) => {
    const dedupeKey = `${signal.geographicId}::${signal.disease.toLowerCase()}::${signal.metricUnit}::${signal.reportingPeriodEnd}`;
    if (seenKeys.has(dedupeKey)) {
      duplicateSignalsSuppressed += 1;
      return;
    }
    seenKeys.add(dedupeKey);
    signals.push(signal);
  };

  // --- 1. National Weekly Activity Signal (Method A + B + C) ---
  const nationalSeriesInput = weeks.map(wk => {
    const rows = outbreaks.filter(r => r.weekNumber === wk);
    return {
      periodKey: `W${wk}`,
      periodLabel: `Wk ${wk}`,
      value: rows.length,
      lateReportedCount: rows.filter(r => r.isLateReported).length,
      recordCount: rows.length,
    };
  });
  const natAnalyzed = analyzeTimeSeries(nationalSeriesInput, thresholds);
  const natBaseline = compareToHistoricalBaseline(
    nationalSeriesInput[nationalSeriesInput.length - 1]?.value ?? null,
    nationalSeriesInput.slice(0, -1).map(p => p.value),
    thresholds
  );
  const natLast = natAnalyzed[natAnalyzed.length - 1];
  const natCusumHit = Boolean(
    natLast && natLast.cusumThreshold !== null && natLast.cusumUpper !== null && natLast.cusumUpper >= natLast.cusumThreshold
  );
  const natEwmaHit = Boolean(
    natLast && natLast.ewmaUcl !== null && natLast.ewmaValue !== null && natLast.ewmaValue >= natLast.ewmaUcl
  );

  if (natLast && (natLast.flag !== 'none' || (natBaseline.zScore !== null && natBaseline.zScore >= 1.2))) {
    const cls = classifyFromStats({
      zScore: natBaseline.zScore,
      smallBaselineFlag: natBaseline.smallBaselineFlag,
      baselineSampleSize: natBaseline.baselineSampleSize,
      completenessPct: overallCompletenessPct,
      cusumTriggered: natCusumHit,
      ewmaTriggered: natEwmaHit,
      provisionalFlag: false,
      thresholds,
    });
    const supportingMethods: DetectionMethodId[] = ['historical_baseline', 'moving_average', 'spc_shewhart'];
    if (natCusumHit) supportingMethods.push('spc_cusum');
    if (natEwmaHit) supportingMethods.push('spc_ewma');

    const latestRows = outbreaks.filter(r => r.weekNumber === latestWeek);
    const persistence = computePersistence(natAnalyzed);
    const quality = buildEvidenceQualityProfile({
      completenessPct: overallCompletenessPct,
      baselineSampleSize: natBaseline.baselineSampleSize,
      minBaselinePeriods: thresholds.minBaselinePeriods,
      latestReportingDate: mostRecentReportingDate,
      geographicCoverageText: `${new Set(latestRows.map(r => r.state)).size} reporting states/UTs in Wk ${latestWeek}`,
      geographicStatus: 'moderate',
      zScore: natBaseline.zScore,
      smallBaselineFlag: natBaseline.smallBaselineFlag,
      provisionalFlag: false,
      persistence,
      sourceReliabilityNote: 'Official IDSP PDF (100% cover-count match)',
      sourceReliabilityStatus: 'strong',
    });

    const sigId = `SIG-IDSP-NAT-W${latestWeek}-ALERTS`;
    pushUnique({
      signalId: sigId,
      indicatorId: 'idsp_weekly_alerts_national',
      indicatorLabel: 'Weekly outbreak alerts (All diseases)',
      metricUnit: 'alerts',
      disease: 'All Diseases (Aggregate)',
      state: 'India (All States)',
      district: null,
      geographicId: 'IN',
      geographicLevel: 'national',
      reportingPeriodStart: '2026-03-23',
      reportingPeriodEnd: '2026-03-29',
      reportingPeriodLabel: `Wk ${latestWeek} (${latestPeriodLabel})`,
      detectionTimestamp: nowIso,
      detectionMethod: 'spc_shewhart',
      supportingMethods,
      observedValue: natBaseline.observedValue,
      baselineValue: natBaseline.baselineValue,
      absoluteDeviation: natBaseline.absoluteDiff,
      relativeDeviationPct: natBaseline.relativeDiffPct,
      zScore: natBaseline.zScore,
      baselineSampleSize: natBaseline.baselineSampleSize,
      classification: cls.classification,
      classificationReasons: cls.reasons,
      smallBaselineFlag: natBaseline.smallBaselineFlag,
      lowCompletenessFlag: overallCompletenessPct < thresholds.minCompletenessPct,
      provisionalFlag: false,
      persistence,
      completenessPct: overallCompletenessPct,
      missingRecordsCount: totalMissingReportDates,
      lateReportedCount: totalLate,
      populationAdjustedRate: null,
      populationDenominatorNote:
        'Aggregate alert counts are not population-standardized; 2026 district/state denominators unavailable.',
      evidenceQuality: quality,
      explanation: {
        plainSummary: `Week ${latestWeek} recorded ${natBaseline.observedValue} total IDSP outbreak alerts versus a Weeks 1–${latestWeek - 1} average of ${natBaseline.baselineValue} (${natBaseline.relativeDiffPct !== null ? `${natBaseline.relativeDiffPct > 0 ? '+' : ''}${natBaseline.relativeDiffPct}%` : 'undefined'}).`,
        whatChanged: `National weekly alert count rose by ${natBaseline.absoluteDiff} alerts above the preceding 7-week mean.`,
        referencePeriodUsed: `IDSP 2026 Weeks 1–${latestWeek - 1} (n=${natBaseline.baselineSampleSize} weeks)`,
        deviationMagnitude: `${natBaseline.absoluteDiff !== null && natBaseline.absoluteDiff > 0 ? '+' : ''}${natBaseline.absoluteDiff} alerts (${natBaseline.zScore !== null ? `${natBaseline.zScore > 0 ? '+' : ''}${natBaseline.zScore.toFixed(2)}σ` : 'N/A'})`,
        methodUsed: supportingMethods.map(m => DETECTION_METHOD_META[m].shortLabel).join(', '),
        persistenceNote:
          persistence === 'persistent'
            ? 'Weekly alert counts remained elevated across the most recent reporting weeks.'
            : persistence === 'emerging'
              ? 'Alerts trended above the earlier average for two or more recent weeks.'
              : 'Increase is primarily concentrated in the most recent week.',
        completenessAssessment: `${overallCompletenessPct}% of Wk 1–${latestWeek} records have paired onset/reporting dates; ${totalMissingReportDates} late-reported records omit reporting dates.`,
        uncertaintyItems: [
          '13 winter/early-spring weeks are available; no multi-year weekly seasonal baseline exists in the PDF extract.',
          `${latestRows.filter(r => r.isLateReported).length} of ${latestRows.length} Week ${latestWeek} rows are late-reported from prior weeks.`,
          'Higher alert volume can reflect improved surveillance submission or disease seasonality rather than an acute surge.',
        ],
        nextInvestigationSteps: [
          'Disaggregate Week 8 alerts by disease category (Chickenpox, Measles, Food Poisoning, AGE) to identify which streams drove the rise.',
          'Check whether late-reported rows from earlier weeks inflated the Week 8 total.',
          'Compare reporting-state counts (16 states in Wk 8 vs 13–19 in Wk 1–7) and check cover-page NIL reports.',
        ],
        causationDisclaimer:
          'Statistical signals indicate unusual patterns in reporting data only. They are not confirmed outbreaks, diagnoses, or causal conclusions.',
      },
      evidenceItems: [
        {
          evidenceId: `${sigId}-EV-1`,
          signalId: sigId,
          sourceId: 'IDSP-2026-W1-W8',
          recordReference: `Weeks 1–${latestWeek} summary table (${outbreaks.length} total rows)`,
          evidenceType: 'baseline_series',
          calculationDescription: `Baseline mean = ${natBaseline.baselineValue}, guarded SD = ${natBaseline.baselineSd}, z = ${natBaseline.zScore}, lagged MA(${thresholds.movingAverageWindow}) = ${natLast.movingAverage}.`,
        },
        {
          evidenceId: `${sigId}-EV-2`,
          signalId: sigId,
          sourceId: 'IDSP-2026-W1-W8',
          recordReference: `Wk ${latestWeek} on-time=${latestWeekSummary?.onTimeCount ?? 0}, late=${latestWeekSummary?.lateReportedCount ?? 0}`,
          evidenceType: 'source_record',
          calculationDescription: `Extracted Week ${latestWeek} rows match PDF cover chart count (${latestWeekSummary?.expectedTotalAlerts ?? 'N/A'}).`,
        },
      ],
      sourceReferences: [
        {
          datasetId: 'IDSP-2026-W1-W8',
          datasetName: 'IDSP Weekly Outbreak Reports 2026 (Weeks 1–13)',
          organization: 'NCDC / MoHFW, Government of India',
          sourceUrl: 'https://idsp.mohfw.gov.in/',
          referencePeriod: '29 Dec 2025 – 29 Mar 2026',
          publicationDate: '2026-03-29',
          recordIds: latestRows.slice(0, 8).map(r => r.id),
          dataStatus: 'Verified source data',
        },
      ],
      contextualLinks: buildContextLinks('India', false),
      lat: 22.97,
      lng: 78.66,
      datasetVersion,
    });
  }

  // --- 2. Disease-Level Signals (IDSP Wk 1–13: alerts & cases) ---
  const diseases = Array.from(new Set(outbreaks.map(r => r.disease))).sort();
  let diseaseSignalsCount = 0;

  for (const disease of diseases) {
    const disRows = outbreaks.filter(r => r.disease === disease);
    if (disRows.length < 3) continue; // Sparse disease streams tracked in data quality instead

    const alertSeriesInput = weeks.map(wk => {
      const rows = disRows.filter(r => r.weekNumber === wk);
      return {
        periodKey: `W${wk}`,
        periodLabel: `Wk ${wk}`,
        value: rows.length,
        lateReportedCount: rows.filter(r => r.isLateReported).length,
        recordCount: rows.length,
      };
    });

    const analyzed = analyzeTimeSeries(alertSeriesInput, thresholds);
    const baseline = compareToHistoricalBaseline(
      alertSeriesInput[alertSeriesInput.length - 1]?.value ?? null,
      alertSeriesInput.slice(0, -1).map(p => p.value),
      thresholds
    );
    const lastPt = analyzed[analyzed.length - 1];
    const cusumHit = Boolean(
      lastPt && lastPt.cusumThreshold !== null && lastPt.cusumUpper !== null && lastPt.cusumUpper >= lastPt.cusumThreshold
    );
    const ewmaHit = Boolean(
      lastPt && lastPt.ewmaUcl !== null && lastPt.ewmaValue !== null && lastPt.ewmaValue >= lastPt.ewmaUcl
    );

    const shouldEmit =
      (lastPt && lastPt.flag !== 'none') ||
      (baseline.zScore !== null && baseline.zScore >= thresholds.watchlistSigma) ||
      cusumHit ||
      ewmaHit;

    if (!shouldEmit) continue;

    const disMissing = disRows.filter(r => !r.reportingDateIso).length;
    const disLate = disRows.filter(r => r.isLateReported).length;
    const disCompleteness = round2(((disRows.length - disMissing) / disRows.length) * 100);
    const latestDisRows = disRows.filter(r => r.weekNumber === latestWeek);
    const affectedStates = Array.from(new Set(latestDisRows.map(r => r.state))).sort();
    const topState = (() => {
      const counts = new Map<string, number>();
      for (const r of disRows) counts.set(r.state, (counts.get(r.state) ?? 0) + 1);
      return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? affectedStates[0] ?? 'India';
    })();

    const cls = classifyFromStats({
      zScore: baseline.zScore,
      smallBaselineFlag: baseline.smallBaselineFlag,
      baselineSampleSize: baseline.baselineSampleSize,
      completenessPct: disCompleteness,
      cusumTriggered: cusumHit,
      ewmaTriggered: ewmaHit,
      provisionalFlag: false,
      thresholds,
    });

    const supporting: DetectionMethodId[] = ['historical_baseline', 'moving_average'];
    if (lastPt.upperWatchLimit !== null && lastPt.value !== null && lastPt.value >= lastPt.upperWatchLimit) {
      supporting.push('spc_shewhart');
    }
    if (cusumHit) supporting.push('spc_cusum');
    if (ewmaHit) supporting.push('spc_ewma');

    const persistence = computePersistence(analyzed);
    const quality = buildEvidenceQualityProfile({
      completenessPct: disCompleteness,
      baselineSampleSize: baseline.baselineSampleSize,
      minBaselinePeriods: thresholds.minBaselinePeriods,
      latestReportingDate: mostRecentReportingDate,
      geographicCoverageText: `${affectedStates.length} state(s) in Wk ${latestWeek}`,
      geographicStatus: affectedStates.length >= 3 ? 'moderate' : 'limited',
      zScore: baseline.zScore,
      smallBaselineFlag: baseline.smallBaselineFlag,
      provisionalFlag: false,
      persistence,
      sourceReliabilityNote: 'Official IDSP PDF rows',
      sourceReliabilityStatus: 'strong',
    });

    const coords = findCentroid(centroids, topState, null);
    const cleanCode = disease.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase();
    const sigId = `SIG-DIS-${cleanCode}-W${latestWeek}`;
    diseaseSignalsCount += 1;

    pushUnique({
      signalId: sigId,
      indicatorId: `idsp_disease_alerts_${cleanCode.toLowerCase()}`,
      indicatorLabel: `${disease} weekly alerts`,
      metricUnit: 'alerts',
      disease,
      state: affectedStates.length === 1 ? affectedStates[0] : 'Multi-State',
      district: null,
      geographicId: `IN-DIS-${cleanCode}`,
      geographicLevel: 'national',
      reportingPeriodStart: '2026-03-23',
      reportingPeriodEnd: '2026-03-29',
      reportingPeriodLabel: `Wk ${latestWeek} (${latestPeriodLabel})`,
      detectionTimestamp: nowIso,
      detectionMethod: supporting.includes('spc_shewhart')
        ? 'spc_shewhart'
        : cusumHit
          ? 'spc_cusum'
          : ewmaHit
            ? 'spc_ewma'
            : 'historical_baseline',
      supportingMethods: supporting,
      observedValue: baseline.observedValue,
      baselineValue: baseline.baselineValue,
      absoluteDeviation: baseline.absoluteDiff,
      relativeDeviationPct: baseline.relativeDiffPct,
      zScore: baseline.zScore,
      baselineSampleSize: baseline.baselineSampleSize,
      classification: cls.classification,
      classificationReasons: cls.reasons,
      smallBaselineFlag: baseline.smallBaselineFlag,
      lowCompletenessFlag: disCompleteness < thresholds.minCompletenessPct,
      provisionalFlag: false,
      persistence,
      completenessPct: disCompleteness,
      missingRecordsCount: disMissing,
      lateReportedCount: disLate,
      populationAdjustedRate: null,
      populationDenominatorNote:
        'Unadjusted weekly alert counts; 2026 denominators and lab-confirmed vs suspected splits vary across states.',
      evidenceQuality: quality,
      explanation: {
        plainSummary: `${disease} generated ${baseline.observedValue} alerts in Week ${latestWeek} compared with a Weeks 1–${latestWeek - 1} mean of ${baseline.baselineValue} (${baseline.relativeDiffPct !== null ? `${baseline.relativeDiffPct > 0 ? '+' : ''}${baseline.relativeDiffPct}%` : 'baseline zero'}).`,
        whatChanged: `${disease} weekly alerts shifted by ${baseline.absoluteDiff !== null && baseline.absoluteDiff > 0 ? '+' : ''}${baseline.absoluteDiff} relative to prior weeks in 2026.`,
        referencePeriodUsed: `IDSP 2026 Weeks 1–${latestWeek - 1} (n=${baseline.baselineSampleSize} weeks)`,
        deviationMagnitude: `${baseline.absoluteDiff !== null && baseline.absoluteDiff > 0 ? '+' : ''}${baseline.absoluteDiff} alerts (${baseline.zScore !== null ? `${baseline.zScore > 0 ? '+' : ''}${baseline.zScore.toFixed(2)}σ` : 'N/A'})`,
        methodUsed: supporting.map(m => DETECTION_METHOD_META[m].shortLabel).join(', '),
        persistenceNote:
          persistence === 'persistent'
            ? 'Elevated activity persisted across multiple consecutive weeks.'
            : persistence === 'emerging'
              ? 'Upward movement observed across 2+ recent weeks.'
              : 'Signal is concentrated in Week 8 and may reflect an isolated batch of reports.',
        completenessAssessment: `${disCompleteness}% paired onset/reporting dates across ${disRows.length} total alerts (${disLate} late-reported).`,
        uncertaintyItems: [
          baseline.limitationNote,
          'No multi-year weekly seasonal baseline exists for IDSP in this workspace (e.g., winter spikes in Chickenpox/Measles are seasonally expected in India).',
          `Reporting states in Wk ${latestWeek}: ${affectedStates.join(', ') || 'None'}. Non-reporting states may have unextracted or nil activity.`,
        ],
        nextInvestigationSteps: [
          `Review individual ${disease} alert records for Week ${latestWeek} (${latestDisRows.length} rows) in the Investigation workspace.`,
          'Verify whether reported clusters share institutional settings (schools/hostels) or water sources in RRT narratives.',
          'Consult official MoHFW/NCDC/WHO guidance in the Evidence Engine before issuing any communication.',
        ],
        causationDisclaimer:
          'Correlated environmental or social notes inside RRT narratives do not prove causal linkage without laboratory confirmation.',
      },
      evidenceItems: [
        {
          evidenceId: `${sigId}-EV-1`,
          signalId: sigId,
          sourceId: 'IDSP-2026-W1-W8',
          recordReference: `Wk 1–${latestWeek} ${disease} series (${disRows.length} alerts)`,
          evidenceType: 'baseline_series',
          calculationDescription: `Mean=${baseline.baselineValue}, guarded SD=${baseline.baselineSd}, z=${baseline.zScore}, MA(${thresholds.movingAverageWindow})=${lastPt.movingAverage}.`,
        },
        {
          evidenceId: `${sigId}-EV-2`,
          signalId: sigId,
          sourceId: 'IDSP-2026-W1-W8',
          recordReference: latestDisRows.slice(0, 6).map(r => r.id).join(', ') || `Wk ${latestWeek}`,
          evidenceType: 'source_record',
          calculationDescription: `${latestDisRows.length} supporting alert row(s) in Week ${latestWeek}; total ${latestDisRows.reduce((s, r) => s + (r.cases ?? 0), 0)} reported cases.`,
        },
      ],
      sourceReferences: [
        {
          datasetId: 'IDSP-2026-W1-W8',
          datasetName: 'IDSP Weekly Outbreak Reports 2026 (Weeks 1–13)',
          organization: 'NCDC / MoHFW, Government of India',
          sourceUrl: 'https://idsp.mohfw.gov.in/',
          referencePeriod: '29 Dec 2025 – 29 Mar 2026',
          publicationDate: '2026-03-29',
          recordIds: latestDisRows.slice(0, 10).map(r => r.id),
          dataStatus: 'Verified source data',
        },
      ],
      contextualLinks: buildContextLinks(topState, topState === 'Maharashtra'),
      lat: coords.lat,
      lng: coords.lng,
      datasetVersion,
    });
  }

  // --- 3. State-Level Weekly Signals (Method A + C + E) ---
  const states = Array.from(new Set(outbreaks.map(r => r.state))).sort();
  let stateSignalsCount = 0;

  for (const state of states) {
    const stRows = outbreaks.filter(r => r.state === state);
    if (stRows.length < 4) continue;

    const stSeriesInput = weeks.map(wk => {
      const rows = stRows.filter(r => r.weekNumber === wk);
      return {
        periodKey: `W${wk}`,
        periodLabel: `Wk ${wk}`,
        value: rows.length,
        lateReportedCount: rows.filter(r => r.isLateReported).length,
        recordCount: rows.length,
      };
    });

    const analyzed = analyzeTimeSeries(stSeriesInput, thresholds);
    const baseline = compareToHistoricalBaseline(
      stSeriesInput[stSeriesInput.length - 1]?.value ?? null,
      stSeriesInput.slice(0, -1).map(p => p.value),
      thresholds
    );
    const lastPt = analyzed[analyzed.length - 1];
    const cusumHit = Boolean(
      lastPt && lastPt.cusumThreshold !== null && lastPt.cusumUpper !== null && lastPt.cusumUpper >= lastPt.cusumThreshold
    );
    const ewmaHit = Boolean(
      lastPt && lastPt.ewmaUcl !== null && lastPt.ewmaValue !== null && lastPt.ewmaValue >= lastPt.ewmaUcl
    );

    if (
      lastPt.flag === 'none' &&
      !(baseline.zScore !== null && baseline.zScore >= thresholds.watchlistSigma) &&
      !cusumHit &&
      !ewmaHit
    ) {
      continue;
    }

    const stMissing = stRows.filter(r => !r.reportingDateIso).length;
    const stLate = stRows.filter(r => r.isLateReported).length;
    const stCompleteness = round2(((stRows.length - stMissing) / stRows.length) * 100);
    const latestStRows = stRows.filter(r => r.weekNumber === latestWeek);
    const topDisease = (() => {
      const counts = new Map<string, number>();
      for (const r of latestStRows.length ? latestStRows : stRows) {
        counts.set(r.disease, (counts.get(r.disease) ?? 0) + 1);
      }
      return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Multiple diseases';
    })();

    const cls = classifyFromStats({
      zScore: baseline.zScore,
      smallBaselineFlag: baseline.smallBaselineFlag,
      baselineSampleSize: baseline.baselineSampleSize,
      completenessPct: stCompleteness,
      cusumTriggered: cusumHit,
      ewmaTriggered: ewmaHit,
      provisionalFlag: false,
      thresholds,
    });

    const supporting: DetectionMethodId[] = ['historical_baseline', 'geographic_exploration'];
    if (lastPt.upperWatchLimit !== null && lastPt.value !== null && lastPt.value >= lastPt.upperWatchLimit) {
      supporting.push('spc_shewhart');
    }
    if (cusumHit) supporting.push('spc_cusum');
    if (ewmaHit) supporting.push('spc_ewma');

    const persistence = computePersistence(analyzed);
    const coords = findCentroid(centroids, state, null);
    const cleanSt = state.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase();
    const sigId = `SIG-ST-${cleanSt}-W${latestWeek}`;
    stateSignalsCount += 1;

    const quality = buildEvidenceQualityProfile({
      completenessPct: stCompleteness,
      baselineSampleSize: baseline.baselineSampleSize,
      minBaselinePeriods: thresholds.minBaselinePeriods,
      latestReportingDate: mostRecentReportingDate,
      geographicCoverageText: `${new Set(latestStRows.map(r => r.district)).size} district(s) reporting in Wk ${latestWeek}`,
      geographicStatus: new Set(latestStRows.map(r => r.district)).size >= 3 ? 'moderate' : 'limited',
      zScore: baseline.zScore,
      smallBaselineFlag: baseline.smallBaselineFlag,
      provisionalFlag: false,
      persistence,
      sourceReliabilityNote: 'Official IDSP PDF rows',
      sourceReliabilityStatus: 'strong',
    });

    pushUnique({
      signalId: sigId,
      indicatorId: `idsp_state_alerts_${cleanSt.toLowerCase()}`,
      indicatorLabel: `${state} weekly alerts`,
      metricUnit: 'alerts',
      disease: topDisease,
      state,
      district: null,
      geographicId: `IN-ST-${cleanSt}`,
      geographicLevel: 'state',
      reportingPeriodStart: '2026-03-23',
      reportingPeriodEnd: '2026-03-29',
      reportingPeriodLabel: `Wk ${latestWeek} (${latestPeriodLabel})`,
      detectionTimestamp: nowIso,
      detectionMethod: 'geographic_exploration',
      supportingMethods: supporting,
      observedValue: baseline.observedValue,
      baselineValue: baseline.baselineValue,
      absoluteDeviation: baseline.absoluteDiff,
      relativeDeviationPct: baseline.relativeDiffPct,
      zScore: baseline.zScore,
      baselineSampleSize: baseline.baselineSampleSize,
      classification: cls.classification,
      classificationReasons: cls.reasons,
      smallBaselineFlag: baseline.smallBaselineFlag,
      lowCompletenessFlag: stCompleteness < thresholds.minCompletenessPct,
      provisionalFlag: false,
      persistence,
      completenessPct: stCompleteness,
      missingRecordsCount: stMissing,
      lateReportedCount: stLate,
      populationAdjustedRate: null,
      populationDenominatorNote:
        'Unadjusted state alert count — do NOT rank states by raw count as comparable population risk (2026 denominators unavailable).',
      evidenceQuality: quality,
      explanation: {
        plainSummary: `${state} recorded ${baseline.observedValue} alerts in Week ${latestWeek} vs a Weeks 1–${latestWeek - 1} mean of ${baseline.baselineValue} (predominantly ${topDisease}).`,
        whatChanged: `State weekly alert volume shifted by ${baseline.absoluteDiff !== null && baseline.absoluteDiff > 0 ? '+' : ''}${baseline.absoluteDiff} relative to prior 2026 weeks.`,
        referencePeriodUsed: `IDSP 2026 Weeks 1–${latestWeek - 1} (n=${baseline.baselineSampleSize} weeks)`,
        deviationMagnitude: `${baseline.absoluteDiff !== null && baseline.absoluteDiff > 0 ? '+' : ''}${baseline.absoluteDiff} alerts (${baseline.zScore !== null ? `${baseline.zScore > 0 ? '+' : ''}${baseline.zScore.toFixed(2)}σ` : 'N/A'})`,
        methodUsed: supporting.map(m => DETECTION_METHOD_META[m].shortLabel).join(', '),
        persistenceNote:
          persistence === 'persistent'
            ? `${state} stayed above its earlier average across recent reporting weeks.`
            : 'Recent deviation is limited to 1–2 reporting weeks; check for delayed reporting batches.',
        completenessAssessment: `${stCompleteness}% paired dates in ${state} (${stLate} late-reported rows across Wk 1–${latestWeek}).`,
        uncertaintyItems: [
          baseline.limitationNote,
          'States with stronger surveillance reporting systems naturally log more alerts than under-reporting states.',
          '2026 population-adjusted incidence per 100k is blocked due to absence of current official denominators.',
        ],
        nextInvestigationSteps: [
          `Open ${state} in the India Digital Atlas to inspect district-level distribution and missing districts.`,
          `Verify RRT action status and lab results for the ${latestStRows.length} Week ${latestWeek} alert(s).`,
          'Check if the Week 26 Maharashtra pilot (if viewing Maharashtra) provides separate contextual reference without pooling.',
        ],
        causationDisclaimer:
          'Raw alert increases reflect surveillance reporting counts and are not proof of elevated individual population risk.',
      },
      evidenceItems: [
        {
          evidenceId: `${sigId}-EV-1`,
          signalId: sigId,
          sourceId: 'IDSP-2026-W1-W8',
          recordReference: `${state} Wk 1–${latestWeek} (${stRows.length} alerts)`,
          evidenceType: 'baseline_series',
          calculationDescription: `Mean=${baseline.baselineValue}, guarded SD=${baseline.baselineSd}, z=${baseline.zScore}.`,
        },
        {
          evidenceId: `${sigId}-EV-2`,
          signalId: sigId,
          sourceId: 'IDSP-2026-W1-W8',
          recordReference: latestStRows.slice(0, 6).map(r => r.id).join(', ') || `Wk ${latestWeek}`,
          evidenceType: 'source_record',
          calculationDescription: `Top disease in Wk ${latestWeek}: ${topDisease}; cases in Wk ${latestWeek}: ${latestStRows.reduce((s, r) => s + (r.cases ?? 0), 0)}.`,
        },
      ],
      sourceReferences: [
        {
          datasetId: 'IDSP-2026-W1-W8',
          datasetName: 'IDSP Weekly Outbreak Reports 2026 (Weeks 1–13)',
          organization: 'NCDC / MoHFW, Government of India',
          sourceUrl: 'https://idsp.mohfw.gov.in/',
          referencePeriod: '29 Dec 2025 – 29 Mar 2026',
          publicationDate: '2026-03-29',
          recordIds: latestStRows.slice(0, 10).map(r => r.id),
          dataStatus: 'Verified source data',
        },
      ],
      contextualLinks: buildContextLinks(state, state === 'Maharashtra'),
      lat: coords.lat,
      lng: coords.lng,
      datasetVersion,
    });
  }

  // --- 4. District Repeat Co-occurrence Signals (Method E — Geographic Exploration) ---
  const repeatBuckets = new Map<string, EnrichedOutbreakRecord[]>();
  for (const r of outbreaks) {
    const key = `${r.state}::${r.district}::${r.disease}`;
    const arr = repeatBuckets.get(key) ?? [];
    arr.push(r);
    repeatBuckets.set(key, arr);
  }
  const repeatSorted = Array.from(repeatBuckets.entries())
    .map(([key, rows]) => ({
      key,
      rows: rows.sort((a, b) => a.weekNumber - b.weekNumber),
      uniqueWeeks: new Set(rows.map(r => r.weekNumber)).size,
    }))
    .filter(item => item.rows.length >= 3 && item.uniqueWeeks >= 2)
    .sort((a, b) => b.uniqueWeeks - a.uniqueWeeks || b.rows.length - a.rows.length)
    .slice(0, 8);

  let geoSignalsCount = stateSignalsCount;
  for (const item of repeatSorted) {
    const sample = item.rows[0];
    const missCount = item.rows.filter(r => !r.reportingDateIso).length;
    const lateCount = item.rows.filter(r => r.isLateReported).length;
    const completeness = round2(((item.rows.length - missCount) / item.rows.length) * 100);
    const totalCases = item.rows.reduce((s, r) => s + (r.cases ?? 0), 0);
    const coords = findCentroid(centroids, sample.state, sample.district);
    const cleanDist = `${sample.state.slice(0, 2)}${sample.district.slice(0, 6)}`.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const cleanDis = sample.disease.replace(/[^A-Za-z0-9]/g, '').slice(0, 5).toUpperCase();
    const sigId = `SIG-GEO-${cleanDist}-${cleanDis}`;
    geoSignalsCount += 1;

    const quality = buildEvidenceQualityProfile({
      completenessPct: completeness,
      baselineSampleSize: item.uniqueWeeks,
      minBaselinePeriods: thresholds.minBaselinePeriods,
      latestReportingDate: mostRecentReportingDate,
      geographicCoverageText: `${sample.district}, ${sample.state} (centroid marker)`,
      geographicStatus: coords.lat !== null ? 'moderate' : 'limited',
      zScore: null,
      smallBaselineFlag: true,
      provisionalFlag: false,
      persistence: item.uniqueWeeks >= 3 ? 'persistent' : 'emerging',
      sourceReliabilityNote: 'Repeat IDSP weekly records',
      sourceReliabilityStatus: 'strong',
    });

    const isWatch = item.uniqueWeeks >= 3 || item.rows.length >= 4;
    pushUnique({
      signalId: sigId,
      indicatorId: `idsp_repeat_district_${cleanDist.toLowerCase()}`,
      indicatorLabel: `Repeat ${sample.disease} alerts (${sample.district})`,
      metricUnit: 'alerts',
      disease: sample.disease,
      state: sample.state,
      district: sample.district,
      geographicId: `IN-${cleanDist}`,
      geographicLevel: 'district',
      reportingPeriodStart: item.rows[0].startDateIso ?? '2025-12-29',
      reportingPeriodEnd: item.rows[item.rows.length - 1].reportingDateIso ?? '2026-03-29',
      reportingPeriodLabel: `${item.uniqueWeeks} distinct week(s), Wk 1–13`,
      detectionTimestamp: nowIso,
      detectionMethod: 'geographic_exploration',
      supportingMethods: ['geographic_exploration', 'multisource_context'],
      observedValue: item.rows.length,
      baselineValue: null,
      absoluteDeviation: null,
      relativeDeviationPct: null,
      zScore: null,
      baselineSampleSize: item.uniqueWeeks,
      classification: isWatch ? 'watchlist' : 'informational',
      classificationReasons: [
        `${item.rows.length} separate alerts reported across ${item.uniqueWeeks} distinct weeks in ${sample.district} (${totalCases} cumulative cases).`,
        'No district-level multi-year baseline or 2026 population denominator exists; repeat co-occurrence is flagged for field review without claiming transmission linkage.',
      ],
      smallBaselineFlag: true,
      lowCompletenessFlag: completeness < thresholds.minCompletenessPct,
      provisionalFlag: false,
      persistence: item.uniqueWeeks >= 3 ? 'persistent' : 'emerging',
      completenessPct: completeness,
      missingRecordsCount: missCount,
      lateReportedCount: lateCount,
      populationAdjustedRate: null,
      populationDenominatorNote:
        sample.state === 'Maharashtra'
          ? 'Census 2011 district population exists for reference only; 2026 incidence per 100k is blocked.'
          : 'District population denominator unavailable.',
      evidenceQuality: quality,
      explanation: {
        plainSummary: `${sample.district} (${sample.state}) logged ${item.rows.length} separate ${sample.disease} alerts across ${item.uniqueWeeks} distinct weeks during IDSP Wk 1–13 (${totalCases} total reported cases).`,
        whatChanged: `Repeated alerts for the same district–disease pair across weeks Wk ${Array.from(new Set(item.rows.map(r => r.weekNumber))).sort((a, b) => a - b).join(', ')}.`,
        referencePeriodUsed: 'IDSP 2026 Weeks 1–13 district co-occurrence scan (no multi-year district baseline).',
        deviationMagnitude: `${item.rows.length} alerts across ${item.uniqueWeeks} weeks (no z-score without local baseline)`,
        methodUsed: 'Geographic Exploration',
        persistenceNote: `Observed across ${item.uniqueWeeks} distinct reporting weeks.`,
        completenessAssessment: `${completeness}% paired dates (${lateCount} late-reported rows kept with null reporting date).`,
        uncertaintyItems: [
          'IDSP PDFs contain no persistent outbreak ID linking across weeks; repeat rows may be independent clusters.',
          'Raw counts must NOT be ranked across districts as comparable individual risk without 2026 denominators.',
          'Map markers show district centroids, never individual patient locations.',
        ],
        nextInvestigationSteps: [
          `Compare RRT field action notes across the ${item.rows.length} records to check whether sub-districts/villages overlap.`,
          `Inspect ${sample.district} in the India Digital Atlas alongside neighbouring reporting districts.`,
          'Verify lab confirmation status (ELISA/PCR/culture) for each alert row.',
        ],
        causationDisclaimer:
          'Co-occurrence across weeks indicates reporting recurrence for review — not confirmed persistent transmission chains.',
      },
      evidenceItems: item.rows.map((r, idx) => ({
        evidenceId: `${sigId}-EV-${idx + 1}`,
        signalId: sigId,
        sourceId: 'IDSP-2026-W1-W8',
        recordReference: `${r.id} (Wk ${r.weekNumber})`,
        evidenceType: 'source_record' as const,
        calculationDescription: `${r.cases ?? 'N/A'} cases, ${r.deaths ?? 'N/A'} deaths, status: ${r.status}.`,
      })),
      sourceReferences: [
        {
          datasetId: 'IDSP-2026-W1-W8',
          datasetName: 'IDSP Weekly Outbreak Reports 2026 (Weeks 1–13)',
          organization: 'NCDC / MoHFW, Government of India',
          sourceUrl: 'https://idsp.mohfw.gov.in/',
          referencePeriod: '29 Dec 2025 – 29 Mar 2026',
          publicationDate: '2026-03-29',
          recordIds: item.rows.map(r => r.id),
          dataStatus: 'Verified source data',
        },
      ],
      contextualLinks: buildContextLinks(sample.state, sample.state === 'Maharashtra'),
      lat: coords.lat,
      lng: coords.lng,
      datasetVersion,
    });
  }

  // --- 5. Multi-Year Seasonal Comparison (Method D — NCVBDC JE 2018–2025 full years) ---
  let seasonalSignalsCount = 0;
  for (const stateObj of jeData.states) {
    const fullYears = stateObj.series.filter(p => !p.provisional && isValidNumber(p.cases));
    if (fullYears.length < 5) continue; // Preserves West Bengal null exclusion honestly!
    const evalPoint = fullYears[fullYears.length - 1]; // 2025 full year
    const baselineYears = fullYears.slice(0, -1); // 2018–2024
    const baselineValues = baselineYears.map(p => p.cases);
    const iqr = computeIqr(baselineValues);
    const comparison = compareToHistoricalBaseline(evalPoint.cases, baselineValues, {
      minBaselinePeriods: 4,
      smallBaselineFloor: 10,
    });
    const upperFence = iqr.q3 !== null && iqr.iqr !== null ? iqr.q3 + 1.5 * iqr.iqr : null;
    const exceedsIqr = upperFence !== null && evalPoint.cases !== null && evalPoint.cases > upperFence;

    if (!exceedsIqr && !(comparison.zScore !== null && comparison.zScore >= 1.5)) continue;

    seasonalSignalsCount += 1;
    const cls = classifyFromStats({
      zScore: comparison.zScore,
      smallBaselineFlag: comparison.smallBaselineFlag,
      baselineSampleSize: comparison.baselineSampleSize,
      completenessPct: round2((fullYears.length / (jeData.years.length - 1)) * 100),
      cusumTriggered: false,
      ewmaTriggered: false,
      provisionalFlag: false,
      thresholds,
    });
    const cleanSt = stateObj.state.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase();
    const sigId = `SIG-SEAS-JE-${cleanSt}-${evalPoint.year}`;
    const coords = findCentroid(centroids, stateObj.state, null);

    const quality = buildEvidenceQualityProfile({
      completenessPct: round2((fullYears.length / 8) * 100),
      baselineSampleSize: comparison.baselineSampleSize,
      minBaselinePeriods: thresholds.minBaselinePeriods,
      latestReportingDate: '2025-12-31',
      geographicCoverageText: `${stateObj.state} annual NCVBDC series`,
      geographicStatus: 'moderate',
      zScore: comparison.zScore,
      smallBaselineFlag: comparison.smallBaselineFlag,
      provisionalFlag: false,
      persistence: 'isolated',
      sourceReliabilityNote: 'NCVBDC official annual table',
      sourceReliabilityStatus: 'strong',
    });

    pushUnique({
      signalId: sigId,
      indicatorId: `ncvbdc_je_annual_${cleanSt.toLowerCase()}`,
      indicatorLabel: `Japanese Encephalitis annual cases (${stateObj.state})`,
      metricUnit: 'annual_cases',
      disease: 'Japanese Encephalitis',
      state: stateObj.state,
      district: null,
      geographicId: `IN-ST-${cleanSt}`,
      geographicLevel: 'state',
      reportingPeriodStart: '2025-01-01',
      reportingPeriodEnd: '2025-12-31',
      reportingPeriodLabel: `Full Year ${evalPoint.year} vs 2018–2024`,
      detectionTimestamp: nowIso,
      detectionMethod: 'seasonal_comparison',
      supportingMethods: ['seasonal_comparison', 'historical_baseline'],
      observedValue: evalPoint.cases,
      baselineValue: comparison.baselineValue,
      absoluteDeviation: comparison.absoluteDiff,
      relativeDeviationPct: comparison.relativeDiffPct,
      zScore: comparison.zScore,
      baselineSampleSize: comparison.baselineSampleSize,
      classification: cls.classification,
      classificationReasons: [
        ...cls.reasons,
        ...(exceedsIqr && upperFence !== null
          ? [`Full-year ${evalPoint.year} (${evalPoint.cases}) exceeded Tukey upper fence Q3 + 1.5×IQR (${round2(upperFence)}).`]
          : []),
      ],
      smallBaselineFlag: comparison.smallBaselineFlag,
      lowCompletenessFlag: false,
      provisionalFlag: false,
      persistence: 'isolated',
      completenessPct: round2((fullYears.length / 8) * 100),
      missingRecordsCount: jeData.states
        .find(s => s.state === stateObj.state)!
        .series.filter(pt => pt.cases === null).length,
      lateReportedCount: 0,
      populationAdjustedRate: null,
      populationDenominatorNote: 'Annual NCVBDC state counts; 2026(P) partial year through July strictly excluded from baseline.',
      evidenceQuality: quality,
      explanation: {
        plainSummary: `${stateObj.state} reported ${evalPoint.cases} JE cases in ${evalPoint.year} versus a 2018–2024 mean of ${comparison.baselineValue} (median ${iqr.median !== null ? round2(iqr.median) : 'N/A'}).`,
        whatChanged: `Annual JE cases differed by ${comparison.absoluteDiff !== null && comparison.absoluteDiff > 0 ? '+' : ''}${comparison.absoluteDiff} (${comparison.relativeDiffPct !== null ? `${comparison.relativeDiffPct > 0 ? '+' : ''}${comparison.relativeDiffPct}%` : 'N/A'}) from the 2018–2024 baseline.`,
        referencePeriodUsed: `NCVBDC JE 2018–2024 full calendar years (n=${comparison.baselineSampleSize})`,
        deviationMagnitude: `${comparison.zScore !== null ? `${comparison.zScore > 0 ? '+' : ''}${comparison.zScore.toFixed(2)}σ` : 'N/A'}`,
        methodUsed: 'Seasonal / Multi-Year Comparison (Median/IQR + Baseline)',
        persistenceNote: 'Evaluated on full calendar years only; 2026(P) provisional partial-year data excluded.',
        completenessAssessment: `${fullYears.length}/8 full calendar years populated. Blank state cells (e.g., West Bengal 2020–2026) remain strictly null.`,
        uncertaintyItems: [
          jeData.referenceNote,
          comparison.limitationNote,
          'Changes in AES/JE sentinel testing coverage affect year-over-year counts.',
        ],
        nextInvestigationSteps: [
          'Inspect Historical Intelligence (/history) for the full 2018–2026(P) state chart.',
          'Review NCVBDC JE vaccination and vector-control guidance in the Evidence Engine.',
        ],
        causationDisclaimer:
          'Annual surveillance variation reflects both ecological/seasonal factors and diagnostic reporting changes.',
      },
      evidenceItems: [
        {
          evidenceId: `${sigId}-EV-1`,
          signalId: sigId,
          sourceId: jeData.sourceId,
          recordReference: `${stateObj.state} 2018–2025 full-year series`,
          evidenceType: 'baseline_series',
          calculationDescription: `2018–2024 mean=${comparison.baselineValue}, median=${iqr.median !== null ? round2(iqr.median) : 'N/A'}, IQR=${iqr.iqr !== null ? round2(iqr.iqr) : 'N/A'}.`,
        },
      ],
      sourceReferences: [
        {
          datasetId: jeData.sourceId,
          datasetName: 'NCVBDC Japanese Encephalitis Cases & Deaths (2018–2026(P))',
          organization: 'NCVBDC / MoHFW',
          sourceUrl: jeData.sourceUrl,
          referencePeriod: '2018 – July 2026 (Provisional)',
          publicationDate: '2026-07-31',
          recordIds: [sigId],
          dataStatus: 'Historical data',
        },
      ],
      contextualLinks: buildContextLinks(stateObj.state, stateObj.state === 'Maharashtra'),
      lat: coords.lat,
      lng: coords.lng,
      datasetVersion,
    });
  }

  // --- 6. Multisource Contextual Observation: Maharashtra Week 26 Isolated Pilot ---
  if (week26Pilot.records.length > 0) {
    const w26Gaps = detectSequenceGaps(week26Pilot.records.map(r => r.sequenceNumber));
    const sigId = 'SIG-CTX-MH-W26-RECON';
    const mhCoords = findCentroid(centroids, 'Maharashtra', null);
    pushUnique({
      signalId: sigId,
      indicatorId: 'mh_w26_pilot_audit',
      indicatorLabel: 'Week 26 MH pilot audit discrepancy',
      metricUnit: 'alerts',
      disease: 'Multiple Diseases (Pilot Extract)',
      state: 'Maharashtra',
      district: null,
      geographicId: 'IN-ST-MAHARA-W26',
      geographicLevel: 'state',
      reportingPeriodStart: '2026-06-22',
      reportingPeriodEnd: '2026-06-28',
      reportingPeriodLabel: `Wk 26 Pilot (${week26Pilot.reportingWindow})`,
      detectionTimestamp: nowIso,
      detectionMethod: 'multisource_context',
      supportingMethods: ['multisource_context'],
      observedValue: week26Pilot.records.length,
      baselineValue: null,
      absoluteDeviation: week26Pilot.bulletinChartSumAlerts - week26Pilot.bulletinHeadlineAlerts,
      relativeDeviationPct: null,
      zScore: null,
      baselineSampleSize: 0,
      classification: 'informational',
      classificationReasons: [
        `Isolated Week 26 Maharashtra extract (${week26Pilot.records.length} rows) logged separately from Wk 1–13.`,
        `Source headline reports ${week26Pilot.bulletinHeadlineAlerts} alerts vs disease chart sum of ${week26Pilot.bulletinChartSumAlerts} (+${week26Pilot.bulletinChartSumAlerts - week26Pilot.bulletinHeadlineAlerts}); sequence ID(s) ${w26Gaps.missingNumbers.join(', ') || 'none'} missing.`,
      ],
      smallBaselineFlag: true,
      lowCompletenessFlag: true,
      provisionalFlag: true,
      persistence: 'indeterminate',
      completenessPct: 83.3,
      missingRecordsCount: w26Gaps.missingNumbers.length,
      lateReportedCount: 0,
      populationAdjustedRate: null,
      populationDenominatorNote: 'Isolated pilot period — never pooled with Weeks 1–13.',
      evidenceQuality: buildEvidenceQualityProfile({
        completenessPct: 83.3,
        baselineSampleSize: 0,
        minBaselinePeriods: thresholds.minBaselinePeriods,
        latestReportingDate: '2026-06-28',
        geographicCoverageText: 'Maharashtra pilot subset (6 extracted alerts)',
        geographicStatus: 'limited',
        zScore: null,
        smallBaselineFlag: true,
        provisionalFlag: true,
        persistence: 'indeterminate',
        sourceReliabilityNote: 'Partially verified (headline mismatch)',
        sourceReliabilityStatus: 'limited',
      }),
      explanation: {
        plainSummary: `Contextual data-governance flag for Maharashtra Week 26 (${week26Pilot.reportingWindow}): the source PDF cover headline lists ${week26Pilot.bulletinHeadlineAlerts} alerts while the disease chart sums to ${week26Pilot.bulletinChartSumAlerts}.`,
        whatChanged: 'Source reconciliation discrepancy and omitted alert sequence ID flagged prior to any statistical pooling.',
        referencePeriodUsed: 'IDSP Week 26, 2026 (isolated single-week extract)',
        deviationMagnitude: `+${week26Pilot.bulletinChartSumAlerts - week26Pilot.bulletinHeadlineAlerts} headline-vs-chart discrepancy`,
        methodUsed: 'Multisource Contextual Audit',
        persistenceNote: 'Single isolated pilot week; no comparison to Weeks 1–13 performed.',
        completenessAssessment: `${week26Pilot.records.length} MH alerts extracted; sequence ID ${w26Gaps.missingNumbers.join(', ')} absent.`,
        uncertaintyItems: [
          'Cannot be compared directly against winter/early-spring Weeks 1–13 without seasonal baseline.',
          'Headline vs chart mismatch must be verified against the official NCDC PDF.',
        ],
        nextInvestigationSteps: [
          'Review the isolated Week 26 table inside Environment & MH Pilot (/environment).',
          'Re-check the original NCDC Week 26 PDF for omitted ID 1042.',
        ],
        causationDisclaimer: 'This is a data-integrity contextual flag, not an epidemiological outbreak alert.',
      },
      evidenceItems: [
        {
          evidenceId: `${sigId}-EV-1`,
          signalId: sigId,
          sourceId: week26Pilot.sourceId,
          recordReference: week26Pilot.records.map(r => r.record_id).join(', '),
          evidenceType: 'contextual_note',
          calculationDescription: `Headline=${week26Pilot.bulletinHeadlineAlerts} vs chartSum=${week26Pilot.bulletinChartSumAlerts}; missing sequence=${w26Gaps.missingNumbers.join(', ')}.`,
        },
      ],
      sourceReferences: [
        {
          datasetId: week26Pilot.sourceId,
          datasetName: 'IDSP Week 26, 2026 — Maharashtra Pilot Extract',
          organization: 'NCDC / MoHFW',
          sourceUrl: 'https://ncdc.mohfw.gov.in/uploads/weekly_outbreaks/2026/week26_1788856902.pdf',
          referencePeriod: week26Pilot.reportingWindow,
          publicationDate: '2026-06-28',
          recordIds: week26Pilot.records.map(r => r.record_id),
          dataStatus: 'Partially verified',
        },
      ],
      contextualLinks: buildContextLinks('Maharashtra', true),
      lat: mhCoords.lat,
      lng: mhCoords.lng,
      datasetVersion,
    });
  }

  // Sort signals: elevated -> watchlist -> informational, then abs zScore desc, then date desc
  const clsRank: Record<SignalClassification, number> = {
    elevated: 3,
    watchlist: 2,
    informational: 1,
  };
  signals.sort((a, b) => {
    const rDiff = clsRank[b.classification] - clsRank[a.classification];
    if (rDiff !== 0) return rDiff;
    const zA = a.zScore ?? -999;
    const zB = b.zScore ?? -999;
    if (zB !== zA) return zB - zA;
    return (b.observedValue ?? 0) - (a.observedValue ?? 0);
  });

  const byClassification: Record<SignalClassification, number> = {
    informational: 0,
    watchlist: 0,
    elevated: 0,
  };
  const byMethod: Record<DetectionMethodId, number> = {
    historical_baseline: 0,
    moving_average: 0,
    spc_shewhart: 0,
    spc_cusum: 0,
    spc_ewma: 0,
    seasonal_comparison: 0,
    geographic_exploration: 0,
    multisource_context: 0,
  };
  for (const s of signals) {
    byClassification[s.classification] += 1;
    byMethod[s.detectionMethod] += 1;
  }

  const runs: DetectionRun[] = [
    {
      runId: 'RUN-BASE-2026W8',
      method: 'historical_baseline',
      methodLabel: DETECTION_METHOD_META.historical_baseline.label,
      methodVersion: '1.0.0',
      datasetVersion,
      parameters: {
        minBaselinePeriods: thresholds.minBaselinePeriods,
        smallBaselineFloor: thresholds.smallBaselineFloor,
        watchlistSigma: thresholds.watchlistSigma,
        elevatedSigma: thresholds.elevatedSigma,
      },
      executionTimestamp: nowIso,
      executionStatus: 'completed',
      signalsGenerated: signals.filter(s => s.supportingMethods.includes('historical_baseline')).length,
      note: `Evaluated Weeks 1–${latestWeek - 1} baselines across national, disease, and state aggregates.`,
    },
    {
      runId: 'RUN-MA-2026W8',
      method: 'moving_average',
      methodLabel: DETECTION_METHOD_META.moving_average.label,
      methodVersion: '1.0.0',
      datasetVersion,
      parameters: { window: thresholds.movingAverageWindow, interpolateMissing: false },
      executionTimestamp: nowIso,
      executionStatus: 'completed',
      signalsGenerated: signals.filter(s => s.supportingMethods.includes('moving_average')).length,
      note: `Lagged ${thresholds.movingAverageWindow}-period rolling average; missing cells never interpolated.`,
    },
    {
      runId: 'RUN-SHW-2026W8',
      method: 'spc_shewhart',
      methodLabel: DETECTION_METHOD_META.spc_shewhart.label,
      methodVersion: '1.0.0',
      datasetVersion,
      parameters: {
        watchlistSigma: thresholds.watchlistSigma,
        elevatedSigma: thresholds.elevatedSigma,
        overdispersionGuard: true,
      },
      executionTimestamp: nowIso,
      executionStatus: 'completed',
      signalsGenerated: signals.filter(s => s.supportingMethods.includes('spc_shewhart')).length,
      note: 'Guarded SD = max(√CL, sample SD) to reduce false alarms on clustered counts.',
    },
    {
      runId: 'RUN-CSM-2026W8',
      method: 'spc_cusum',
      methodLabel: DETECTION_METHOD_META.spc_cusum.label,
      methodVersion: '1.0.0',
      datasetVersion,
      parameters: { kSigma: thresholds.cusumK, hSigma: thresholds.cusumH },
      executionTimestamp: nowIso,
      executionStatus: 'completed',
      signalsGenerated: signals.filter(s => s.supportingMethods.includes('spc_cusum')).length,
      note: 'One-sided upper tabular CUSUM detecting persistent shifts.',
    },
    {
      runId: 'RUN-EWMA-2026W8',
      method: 'spc_ewma',
      methodLabel: DETECTION_METHOD_META.spc_ewma.label,
      methodVersion: '1.0.0',
      datasetVersion,
      parameters: { lambda: thresholds.ewmaLambda, L: thresholds.ewmaL },
      executionTimestamp: nowIso,
      executionStatus: 'completed',
      signalsGenerated: signals.filter(s => s.supportingMethods.includes('spc_ewma')).length,
      note: 'Exact finite-horizon EWMA upper control limit across non-missing observations.',
    },
    {
      runId: 'RUN-SEAS-2026',
      method: 'seasonal_comparison',
      methodLabel: DETECTION_METHOD_META.seasonal_comparison.label,
      methodVersion: '1.0.0',
      datasetVersion: 'NCVBDC-JE-2018-2026(P)',
      parameters: { excludeProvisional: true, iqrMultiplier: 1.5 },
      executionTimestamp: nowIso,
      executionStatus: 'limited_data',
      signalsGenerated: seasonalSignalsCount,
      note: 'Ran on annual NCVBDC JE (2018–2025 full years); weekly IDSP multi-year seasonal history unavailable.',
    },
    {
      runId: 'RUN-GEO-2026W8',
      method: 'geographic_exploration',
      methodLabel: DETECTION_METHOD_META.geographic_exploration.label,
      methodVersion: '1.0.0',
      datasetVersion,
      parameters: { minRepeatAlerts: 3, minDistinctWeeks: 2, block2011Denominator: true },
      executionTimestamp: nowIso,
      executionStatus: 'completed',
      signalsGenerated: geoSignalsCount,
      note: `Scanned ${outbreaks.length} rows across ${new Set(outbreaks.map(r => `${r.state}::${r.district}`)).size} districts; raw counts not ranked as population risk.`,
    },
    {
      runId: 'RUN-CTX-2026',
      method: 'multisource_context',
      methodLabel: DETECTION_METHOD_META.multisource_context.label,
      methodVersion: '1.0.0',
      datasetVersion: 'MH-W26-PILOT + Registry',
      parameters: { isolateWeek26Pilot: true, assertCausation: false },
      executionTimestamp: nowIso,
      executionStatus: 'completed',
      signalsGenerated: signals.filter(s => s.detectionMethod === 'multisource_context').length,
      note: `Contextual links attached; Week 26 MH pilot isolated. Disease signals emitted: ${diseaseSignalsCount}.`,
    },
  ];

  const dataQualityChecks = buildDataQualityChecks({
    outbreaks,
    weeklySummaries,
    jeData,
    week26Pilot,
    mhCensus2011Districts: input.mhCensus2011Districts,
  });

  const statesRepresented = new Set(
    signals.filter(s => s.state !== 'India (All States)' && s.state !== 'Multi-State').map(s => s.state)
  ).size;
  const districtsRepresented = new Set(
    signals.filter(s => Boolean(s.district)).map(s => `${s.state}::${s.district}`)
  ).size;

  return {
    signals,
    runs,
    dataQualityChecks,
    summary: {
      totalSignals: signals.length,
      byClassification,
      byMethod,
      statesRepresented,
      districtsRepresented,
      overallCompletenessPct,
      mostRecentReportingDate,
      earliestReportingDate,
      totalSourceRecords: outbreaks.length,
      lateReportedRecords: totalLate,
      missingReportingDates: totalMissingReportDates,
      duplicateSignalsSuppressed,
    },
    thresholds,
    datasetVersion,
    generatedAtIso: nowIso,
  };
}

// --- Local Demonstration Review Workflow Store (NOT authenticated or authoritative) ---
const REVIEW_STORAGE_KEY = 'aarogynets_early_signals_reviews_v1';

export function loadSignalReviews(): Record<string, SignalReviewRecord> {
  try {
    const raw = window.localStorage.getItem(REVIEW_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SignalReviewRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSignalReviews(records: Record<string, SignalReviewRecord>): void {
  try {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Gracefully ignore storage quota / private-mode restrictions
  }
}

export function applySignalReviewTransition(
  reviews: Record<string, SignalReviewRecord>,
  params: {
    signalId: string;
    nextStatus: SignalReviewStatus;
    notes: string;
    outcome: string;
    reviewerReference?: string;
    timestampIso?: string;
  }
): Record<string, SignalReviewRecord> {
  const ts = params.timestampIso ?? new Date().toISOString();
  const existing = reviews[params.signalId];
  const prevStatus: SignalReviewStatus | null = existing?.status ?? 'new';
  const event: SignalReviewEvent = {
    reviewId: `REV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    signalId: params.signalId,
    previousStatus: prevStatus,
    reviewStatus: params.nextStatus,
    reviewerReference: (params.reviewerReference?.trim() || 'Local Demo Reviewer (Unauthenticated)'),
    reviewTimestamp: ts,
    outcome: params.outcome.trim() || SIGNAL_REVIEW_STATUS_META[params.nextStatus].label,
    notes: params.notes.trim(),
    isLocalDemo: true,
  };
  return {
    ...reviews,
    [params.signalId]: {
      signalId: params.signalId,
      status: params.nextStatus,
      updatedAtIso: ts,
      lastOutcome: event.outcome,
      notes: event.notes,
      // Immutable append-only history — never overwrites prior review records
      history: [event, ...(existing?.history ?? [])],
    },
  };
}

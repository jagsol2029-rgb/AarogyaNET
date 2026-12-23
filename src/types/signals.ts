export type DetectionMethodId =
  | 'historical_baseline'
  | 'moving_average'
  | 'spc_shewhart'
  | 'spc_cusum'
  | 'spc_ewma'
  | 'seasonal_comparison'
  | 'geographic_exploration'
  | 'multisource_context';

export type SignalClassification =
  | 'informational'
  | 'watchlist'
  | 'elevated';

export type SignalReviewStatus =
  | 'new'
  | 'awaiting_review'
  | 'under_review'
  | 'validated_observation'
  | 'insufficient_evidence'
  | 'closed';

export type EvidenceQualityLabel =
  | 'Insufficient data'
  | 'Limited evidence'
  | 'Moderate evidence'
  | 'Strong statistical support';

export type DimensionStatus = 'strong' | 'moderate' | 'limited' | 'insufficient';

export interface QualityDimension {
  id:
    | 'completeness'
    | 'freshness'
    | 'baseline_adequacy'
    | 'geographic_coverage'
    | 'statistical_strength'
    | 'consistency'
    | 'source_reliability';
  label: string;
  status: DimensionStatus;
  valueText: string;
  rationale: string;
}

export interface EvidenceQualityProfile {
  overallLabel: EvidenceQualityLabel;
  overallRationale: string;
  calculationNote: string;
  dimensions: QualityDimension[];
}

export interface SignalThresholds {
  /** Minimum baseline observations required before elevated classification is allowed. */
  minBaselinePeriods: number;
  /** Baseline mean below this triggers small-baseline guard (cannot auto-escalate to elevated). */
  smallBaselineFloor: number;
  /** Minimum reporting completeness % (paired dates / total rows) to avoid downgrade. */
  minCompletenessPct: number;
  /** Z-score / sigma multiplier for watchlist under baseline & Shewhart checks. */
  watchlistSigma: number;
  /** Z-score / sigma multiplier for elevated under baseline & Shewhart checks. */
  elevatedSigma: number;
  /** Rolling moving average window length (periods). */
  movingAverageWindow: number;
  /** CUSUM slack parameter k in standard deviations. */
  cusumK: number;
  /** CUSUM decision interval h in standard deviations. */
  cusumH: number;
  /** EWMA smoothing factor lambda (0 < lambda <= 1). */
  ewmaLambda: number;
  /** EWMA control limit multiplier L. */
  ewmaL: number;
}

export interface SignalSourceReference {
  datasetId: string;
  datasetName: string;
  organization: string;
  sourceUrl: string;
  referencePeriod: string;
  publicationDate: string;
  recordIds: string[];
  dataStatus: string;
}

export interface SignalEvidenceItem {
  evidenceId: string;
  signalId: string;
  sourceId: string;
  recordReference: string;
  evidenceType: 'source_record' | 'calculation' | 'baseline_series' | 'contextual_note';
  calculationDescription: string;
}

export interface SignalExplanation {
  plainSummary: string;
  whatChanged: string;
  referencePeriodUsed: string;
  deviationMagnitude: string;
  methodUsed: string;
  persistenceNote: string;
  completenessAssessment: string;
  uncertaintyItems: string[];
  nextInvestigationSteps: string[];
  causationDisclaimer: string;
}

export interface ContextualSourceLink {
  label: string;
  datasetId: string;
  status: string;
  note: string;
  available: boolean;
}

export interface Signal {
  signalId: string;
  indicatorId: string;
  indicatorLabel: string;
  metricUnit: 'alerts' | 'cases' | 'annual_cases';
  disease: string;
  state: string;
  district: string | null;
  geographicId: string;
  geographicLevel: 'national' | 'state' | 'district';
  reportingPeriodStart: string;
  reportingPeriodEnd: string;
  reportingPeriodLabel: string;
  detectionTimestamp: string;
  detectionMethod: DetectionMethodId;
  supportingMethods: DetectionMethodId[];
  observedValue: number | null;
  baselineValue: number | null;
  absoluteDeviation: number | null;
  relativeDeviationPct: number | null;
  zScore: number | null;
  baselineSampleSize: number;
  classification: SignalClassification;
  classificationReasons: string[];
  smallBaselineFlag: boolean;
  lowCompletenessFlag: boolean;
  provisionalFlag: boolean;
  persistence: 'isolated' | 'emerging' | 'persistent' | 'indeterminate';
  completenessPct: number;
  missingRecordsCount: number;
  lateReportedCount: number;
  populationAdjustedRate: number | null;
  populationDenominatorNote: string;
  evidenceQuality: EvidenceQualityProfile;
  explanation: SignalExplanation;
  evidenceItems: SignalEvidenceItem[];
  sourceReferences: SignalSourceReference[];
  contextualLinks: ContextualSourceLink[];
  lat: number | null;
  lng: number | null;
  datasetVersion: string;
}

export interface DetectionRun {
  runId: string;
  method: DetectionMethodId;
  methodLabel: string;
  methodVersion: string;
  datasetVersion: string;
  parameters: Record<string, string | number | boolean>;
  executionTimestamp: string;
  executionStatus: 'completed' | 'limited_data' | 'insufficient_data';
  signalsGenerated: number;
  note: string;
}

export interface SignalReviewEvent {
  reviewId: string;
  signalId: string;
  previousStatus: SignalReviewStatus | null;
  reviewStatus: SignalReviewStatus;
  reviewerReference: string;
  reviewTimestamp: string;
  outcome: string;
  notes: string;
  isLocalDemo: true;
}

export interface SignalReviewRecord {
  signalId: string;
  status: SignalReviewStatus;
  updatedAtIso: string;
  lastOutcome: string;
  notes: string;
  history: SignalReviewEvent[];
}

export interface TimeSeriesPoint {
  periodKey: string;
  periodLabel: string;
  value: number | null;
  movingAverage: number | null;
  baselineMean: number | null;
  upperWatchLimit: number | null;
  upperElevatedLimit: number | null;
  lowerControlLimit: number | null;
  cusumUpper: number | null;
  cusumThreshold: number | null;
  ewmaValue: number | null;
  ewmaUcl: number | null;
  validWindowCount: number;
  isMissing: boolean;
  isProvisional: boolean;
  lateReportedCount: number;
  recordCount: number;
  flag: 'none' | 'watchlist' | 'elevated';
}

export interface BaselineComparisonResult {
  observedValue: number | null;
  baselineValue: number | null;
  baselineSd: number | null;
  baselineSampleSize: number;
  missingBaselinePeriods: number;
  absoluteDiff: number | null;
  relativeDiffPct: number | null;
  zScore: number | null;
  smallBaselineFlag: boolean;
  status: 'ok' | 'zero_baseline' | 'insufficient_baseline' | 'missing_observation';
  limitationNote: string;
}

export interface DataQualityCheckItem {
  id: string;
  category:
    | 'duplicates'
    | 'missing_dates'
    | 'invalid_geography'
    | 'invalid_counts'
    | 'units'
    | 'period_mismatch'
    | 'schema'
    | 'denominators'
    | 'baseline_adequacy'
    | 'sequence_gaps';
  title: string;
  datasetId: string;
  status: 'pass' | 'warning' | 'issue';
  affectedCount: number;
  summary: string;
  handlingRule: string;
}

export interface DetectionEngineOutput {
  signals: Signal[];
  runs: DetectionRun[];
  dataQualityChecks: DataQualityCheckItem[];
  summary: {
    totalSignals: number;
    byClassification: Record<SignalClassification, number>;
    byMethod: Record<DetectionMethodId, number>;
    statesRepresented: number;
    districtsRepresented: number;
    overallCompletenessPct: number;
    mostRecentReportingDate: string | null;
    earliestReportingDate: string | null;
    totalSourceRecords: number;
    lateReportedRecords: number;
    missingReportingDates: number;
    duplicateSignalsSuppressed: number;
  };
  thresholds: SignalThresholds;
  datasetVersion: string;
  generatedAtIso: string;
}

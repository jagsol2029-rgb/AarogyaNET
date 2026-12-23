import test from 'node:test';
import assert from 'node:assert/strict';
import outbreaksRaw from '../data/processed/outbreaks.json';
import weeklySummariesRaw from '../data/processed/weekly-summaries.json';
import centroidsRaw from '../data/processed/district-centroids.json';
import jeRaw from '../data/standardized/ncvbdc-je-2018-2026.json';
import w26Raw from '../data/standardized/idsp-week26-mh-pilot.json';
import mhPopRaw from '../data/standardized/maharashtra-population-lgd.json';
import { enrichRecords } from './analytics';
import type { DistrictCentroid, OutbreakRecord, WeeklySummary } from '../types/surveillance';
import {
  analyzeTimeSeries,
  applySignalReviewTransition,
  buildEvidenceQualityProfile,
  compareToHistoricalBaseline,
  computeIqr,
  computeLaggedMovingAverages,
  computeMean,
  computeMedian,
  DEFAULT_SIGNAL_THRESHOLDS,
  runEarlySignalDetection,
} from './signalEngine';

test('historical baseline comparison handles normal, zero baseline, small baseline, and missing values safely', () => {
  const normal = compareToHistoricalBaseline(58, [29, 26, 27, 40, 40, 40, 42]);
  assert.equal(normal.status, 'ok');
  assert.equal(normal.baselineSampleSize, 7);
  assert.ok(normal.baselineValue !== null && normal.baselineValue > 34 && normal.baselineValue < 35);
  assert.ok(normal.zScore !== null && normal.zScore > 2.5);
  assert.equal(normal.smallBaselineFlag, false);

  const zero = compareToHistoricalBaseline(5, [0, 0, 0, 0, 0]);
  assert.equal(zero.status, 'zero_baseline');
  assert.equal(zero.relativeDiffPct, null); // Never Infinity / NaN
  assert.equal(zero.zScore, null);
  assert.equal(zero.smallBaselineFlag, true);

  const small = compareToHistoricalBaseline(4, [0.5, 1, 1, 0, 1]);
  assert.equal(small.smallBaselineFlag, true);
  assert.ok(small.limitationNote.toLowerCase().includes('small baseline'));

  const withNulls = compareToHistoricalBaseline(20, [10, null, 12, undefined, 14, 11]);
  assert.equal(withNulls.baselineSampleSize, 4);
  assert.equal(withNulls.missingBaselinePeriods, 2);

  const missingObs = compareToHistoricalBaseline(null, [10, 12, 14, 16]);
  assert.equal(missingObs.status, 'missing_observation');
  assert.equal(missingObs.observedValue, null);
});

test('lagged rolling moving average excludes current observation and never interpolates missing periods', () => {
  const ma = computeLaggedMovingAverages([10, 20, null, 40, 50], 3);
  assert.equal(ma[0].average, null);
  assert.equal(ma[1].average, 10);
  assert.equal(ma[2].average, 15);
  // index 3 window is [10, 20, null] -> valid [10, 20] -> average 15, missingInWindow 1
  assert.equal(ma[3].average, 15);
  assert.equal(ma[3].validCount, 2);
  assert.equal(ma[3].missingInWindow, 1);
  // index 4 window is [20, null, 40] -> valid [20, 40] -> average 30, missingInWindow 1
  assert.equal(ma[4].average, 30);
  assert.equal(ma[4].missingInWindow, 1);
});

test('time-series analyzer computes Shewhart, CUSUM, and EWMA while preserving nulls', () => {
  const pts = [
    { periodKey: 'W1', periodLabel: 'Wk 1', value: 10 },
    { periodKey: 'W2', periodLabel: 'Wk 2', value: 11 },
    { periodKey: 'W3', periodLabel: 'Wk 3', value: null },
    { periodKey: 'W4', periodLabel: 'Wk 4', value: 10 },
    { periodKey: 'W5', periodLabel: 'Wk 5', value: 12 },
    { periodKey: 'W6', periodLabel: 'Wk 6', value: 26 },
  ];
  const analyzed = analyzeTimeSeries(pts, DEFAULT_SIGNAL_THRESHOLDS);
  assert.equal(analyzed.length, 6);
  assert.equal(analyzed[2].isMissing, true);
  assert.equal(analyzed[2].value, null);
  assert.equal(analyzed[2].cusumUpper, null);
  assert.equal(analyzed[2].ewmaValue, null);
  assert.ok(analyzed[5].upperElevatedLimit !== null);
  assert.equal(analyzed[5].flag, 'elevated');
  assert.ok(analyzed[5].cusumUpper !== null && analyzed[5].cusumUpper > 0);
  assert.ok(analyzed[5].ewmaValue !== null && analyzed[5].ewmaUcl !== null);
});

test('basic descriptive helpers reject negative/invalid values honestly', () => {
  assert.equal(computeMean([-5, null, undefined]), null);
  assert.equal(computeMedian([10, 20, 30, 40]), 25);
  const iqr = computeIqr([10, 20, 30, 40, 50, 60, 70]);
  assert.equal(iqr.median, 40);
  assert.ok(iqr.iqr !== null && iqr.iqr > 0);
});

test('evidence quality profile caps overall status for provisional or insufficient baselines', () => {
  const prov = buildEvidenceQualityProfile({
    completenessPct: 95,
    baselineSampleSize: 7,
    minBaselinePeriods: 4,
    latestReportingDate: '2026-06-28',
    geographicCoverageText: 'Maharashtra pilot',
    geographicStatus: 'limited',
    zScore: 3.1,
    smallBaselineFlag: false,
    provisionalFlag: true,
    persistence: 'isolated',
    sourceReliabilityNote: 'Partial',
    sourceReliabilityStatus: 'limited',
  });
  assert.equal(prov.overallLabel, 'Limited evidence');
  assert.equal(prov.dimensions.length, 7);

  const insuff = buildEvidenceQualityProfile({
    completenessPct: 20,
    baselineSampleSize: 1,
    minBaselinePeriods: 4,
    latestReportingDate: null,
    geographicCoverageText: 'Sparse',
    geographicStatus: 'insufficient',
    zScore: null,
    smallBaselineFlag: true,
    provisionalFlag: false,
    persistence: 'indeterminate',
    sourceReliabilityNote: 'IDSP',
    sourceReliabilityStatus: 'moderate',
  });
  assert.equal(insuff.overallLabel, 'Insufficient data');
});

test('real AarogyNet dataset runs all 6 methods cleanly with zero fabricated values or auto-critical statuses', () => {
  const outbreaks = enrichRecords(
    outbreaksRaw as OutbreakRecord[],
    centroidsRaw as Record<string, DistrictCentroid>
  );
  const output = runEarlySignalDetection({
    outbreaks,
    weeklySummaries: weeklySummariesRaw as WeeklySummary[],
    centroids: centroidsRaw as Record<string, DistrictCentroid>,
    jeData: jeRaw,
    week26Pilot: w26Raw,
    mhCensus2011Districts: mhPopRaw.districts,
  });

  assert.ok(output.signals.length > 0, 'Should detect signals from real IDSP/JE/pilot records');
  assert.equal(output.runs.length, 8, 'Should log all 8 detection run entries');
  assert.equal(output.summary.totalSourceRecords, 529);
  assert.equal(output.summary.missingReportingDates, 59);

  // Check zero population-adjusted rates using 2011 denominator
  for (const s of output.signals) {
    assert.equal(s.populationAdjustedRate, null, `Signal ${s.signalId} must not fabricate 2026 incidence from 2011 Census`);
    assert.ok(
      ['informational', 'watchlist', 'elevated'].includes(s.classification),
      'Statistical engine must never auto-assign confirmed critical outbreak status'
    );
    assert.ok(s.explanation.plainSummary.length > 10);
    assert.ok(s.explanation.uncertaintyItems.length > 0);
    assert.equal(s.evidenceQuality.dimensions.length, 7);
    assert.ok(s.sourceReferences.length > 0);
  }

  // Verify Week 26 MH reconciliation check is surfaced honestly
  const w26Recon = output.dataQualityChecks.find(c => c.id === 'dq-w26-reconciliation');
  assert.ok(w26Recon && w26Recon.status === 'issue' && w26Recon.affectedCount === 15);

  const w26Gap = output.dataQualityChecks.find(c => c.id === 'dq-w26-gap');
  assert.ok(w26Gap && w26Gap.status === 'warning' && w26Gap.affectedCount === 1);

  const denomCheck = output.dataQualityChecks.find(c => c.id === 'dq-denominators');
  assert.ok(denomCheck && denomCheck.status === 'warning');

  // Verify West Bengal blank JE cells never produce a fake seasonal signal
  const wbJe = output.signals.find(s => s.disease === 'Japanese Encephalitis' && s.state === 'West Bengal');
  assert.equal(wbJe, undefined, 'West Bengal JE missing cells must not emit a fabricated signal');

  // Verify seasonal run explicitly records limited_data
  const seasRun = output.runs.find(r => r.method === 'seasonal_comparison');
  assert.equal(seasRun?.executionStatus, 'limited_data');
});

test('local review workflow transitions preserve immutable append-only history', () => {
  let reviews = {};
  reviews = applySignalReviewTransition(reviews, {
    signalId: 'SIG-TEST-1',
    nextStatus: 'under_review',
    notes: 'Checking RRT narratives.',
    outcome: 'Investigation started',
    reviewerReference: 'Analyst Demo',
    timestampIso: '2026-02-23T10:00:00Z',
  });
  reviews = applySignalReviewTransition(reviews, {
    signalId: 'SIG-TEST-1',
    nextStatus: 'validated_observation',
    notes: 'Matches Week 8 PDF rows.',
    outcome: 'Confirmed in source PDF (not outbreak confirmation)',
    reviewerReference: 'Analyst Demo',
    timestampIso: '2026-02-23T12:00:00Z',
  });
  const rec = (reviews as Record<string, { status: string; history: Array<{ reviewStatus: string; previousStatus: string | null; isLocalDemo: boolean }> }>)['SIG-TEST-1'];
  assert.equal(rec.status, 'validated_observation');
  assert.equal(rec.history.length, 2);
  assert.equal(rec.history[0].previousStatus, 'under_review');
  assert.equal(rec.history[0].isLocalDemo, true);
  assert.equal(rec.history[1].reviewStatus, 'under_review');
  assert.equal(rec.history[1].previousStatus, 'new');
});

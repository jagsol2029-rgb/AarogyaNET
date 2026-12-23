import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { enrichRecords } from './analytics';
import {
  DATA_DICTIONARY,
  buildDataQualityReport,
  buildTimelineWeekSnapshot,
  generateExplainableInsights,
} from './intelligence';
import type {
  DistrictCentroid,
  ExtractionAudit,
  OutbreakRecord,
  WeeklySummary,
} from '../types/surveillance';

const dataDir = path.resolve(process.cwd(), 'src/data/processed');
const rawOutbreaks = JSON.parse(fs.readFileSync(path.join(dataDir, 'outbreaks.json'), 'utf8')) as OutbreakRecord[];
const weeklySummaries = JSON.parse(fs.readFileSync(path.join(dataDir, 'weekly-summaries.json'), 'utf8')) as WeeklySummary[];
const audit = JSON.parse(fs.readFileSync(path.join(dataDir, 'extraction-audit.json'), 'utf8')) as ExtractionAudit;
const centroids = JSON.parse(fs.readFileSync(path.join(dataDir, 'district-centroids.json'), 'utf8')) as Record<string, DistrictCentroid>;
const records = enrichRecords(rawOutbreaks, centroids);

test('generateExplainableInsights returns strictly grounded, traceable insights', () => {
  const insights = generateExplainableInsights(records);
  assert.equal(insights.length, 4);
  for (const ins of insights) {
    assert.ok(ins.observation.length > 20);
    assert.ok(ins.calculation.length > 10);
    assert.ok(ins.recommendedVerification.length > 10);
    assert.ok(ins.supportingIds.length >= 1, `insight ${ins.id} should cite real IDs`);
    for (const id of ins.supportingIds) {
      assert.ok(
        records.some(r => r.id === id),
        `cited ID ${id} must exist in real dataset`
      );
    }
  }
  assert.deepEqual(generateExplainableInsights([]), []);
});

test('buildTimelineWeekSnapshot calculates Week 8 deltas and repeat co-occurrences accurately', () => {
  const w1 = buildTimelineWeekSnapshot(records, weeklySummaries, 1);
  assert.equal(w1.prevAlertsDelta, null);
  assert.equal(w1.prevCasesDelta, null);
  assert.equal(w1.repeatCoOccurrences.length, 0);
  assert.equal(w1.totalAlerts, w1.onTimeAlerts + w1.lateReportedAlerts);

  const w8 = buildTimelineWeekSnapshot(records, weeklySummaries, 8);
  const w7 = buildTimelineWeekSnapshot(records, weeklySummaries, 7);
  assert.equal(w8.totalAlerts, 58);
  assert.equal(w8.prevAlertsDelta, w8.totalAlerts - w7.totalAlerts);
  assert.equal(w8.prevCasesDelta, w8.totalCases - w7.totalCases);
  assert.ok(w8.topDiseases.length > 0);
  assert.ok(w8.topStates.length > 0);
  assert.ok(w8.repeatCoOccurrences.length >= 1);
});

test('buildDataQualityReport confirms zero duplicate IDs and honest missing reporting dates', () => {
  const dq = buildDataQualityReport(records, centroids, audit);
  assert.equal(dq.totalRecords, 529);
  assert.equal(dq.uniqueIds, 529);
  assert.deepEqual(dq.duplicateIds, []);
  assert.equal(dq.lateReportedCount, 59);
  assert.equal(dq.onTimeCount, 470);
  const reportingRow = dq.fieldCompleteness.find(r => r.field === 'reportingDateIso');
  assert.ok(reportingRow);
  assert.equal(reportingRow.missing, 59);
  assert.ok(DATA_DICTIONARY.length >= 15);
});

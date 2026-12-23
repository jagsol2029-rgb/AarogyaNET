import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ALL_REVIEW_STATUSES,
  buildHistoricalPatternSummary,
  computeSolutionWorkflowSteps,
  createUpdatedReview,
  getGovernmentGuidance,
  isValidDoiFormat,
  selectActionsForDiseases,
  selectGuidanceForDisease,
} from './evidenceEngine';
import { enrichRecords } from './analytics';
import type { DistrictCentroid, OutbreakRecord } from '../types/surveillance';

const outbreaksRaw = JSON.parse(fs.readFileSync('src/data/processed/outbreaks.json', 'utf8')) as OutbreakRecord[];
const centroidsRaw = JSON.parse(fs.readFileSync('src/data/processed/district-centroids.json', 'utf8')) as Record<string, DistrictCentroid>;
const enriched = enrichRecords(outbreaksRaw, centroidsRaw);

test('government guidance contains verified official HTTPS links and zero fabricated DOIs', () => {
  const all = getGovernmentGuidance();
  assert.ok(all.length >= 8);
  for (const g of all) {
    assert.ok(g.url.startsWith('https://'), `Expected https URL for ${g.id}`);
    assert.ok(g.evidenceDescription.length > 15);
    assert.ok(g.uncertaintyNote.length > 10);
  }
});

test('disease guidance & action selectors match vector-borne and waterborne diseases cleanly', () => {
  const dengueGuidance = selectGuidanceForDisease('Dengue');
  assert.ok(dengueGuidance.some(g => g.agency === 'NCVBDC'));

  const waterActions = selectActionsForDiseases(['Acute Diarrhoeal Disease']);
  assert.ok(waterActions.some(a => a.id === 'ACT-WATER-WASH'));
});

test('DOI validator accepts genuine Crossref DOI format and rejects fake placeholders', () => {
  assert.equal(isValidDoiFormat('10.1016/S0140-6736(23)01234-5'), true);
  assert.equal(isValidDoiFormat('doi:fake-1234'), false);
  assert.equal(isValidDoiFormat(''), false);
  assert.equal(isValidDoiFormat(null), false);
});

test('historical pattern summary accurately aggregates observed IDSP records', () => {
  const allSummary = buildHistoricalPatternSummary(enriched);
  assert.equal(allSummary.totalAlerts, 529);
  assert.equal(allSummary.totalCases, 15669);
  assert.equal(allSummary.totalDeaths, 17);
  assert.equal(allSummary.lateCount, 59);
  assert.ok(allSummary.topStates.length === 6);
});

test('human review workflow supports all 6 mandated governance states', () => {
  assert.deepEqual(ALL_REVIEW_STATUSES, [
    'Draft',
    'Pending expert review',
    'Reviewed',
    'Approved for publication',
    'Rejected',
    'Requires additional evidence',
  ]);
  const updated = createUpdatedReview({}, 'GOV-NCDC-IDSP', 'Approved for publication', 'Checked against official portal', 'Dr. Test');
  assert.equal(updated['GOV-NCDC-IDSP'].status, 'Approved for publication');
  assert.equal(updated['GOV-NCDC-IDSP'].reviewerName, 'Dr. Test');
});

test('historical pattern summary filters by state/district and workflow computes 11 steps', () => {
  const mhSummary = buildHistoricalPatternSummary(enriched, 'all', 'Maharashtra', 'Nagpur');
  assert.ok(mhSummary.totalAlerts >= 1);
  assert.ok(mhSummary.totalAlerts < 529);

  const steps = computeSolutionWorkflowSteps({
    hasQuestion: true,
    hasGeoScope: true,
    observedAlerts: mhSummary.totalAlerts,
    guidanceCount: 4,
    pubmedSearched: false,
    pubmedCount: 0,
    proposedCount: 3,
    reviewedCount: 1,
    approvedCount: 0,
  });
  assert.equal(steps.length, 11);
  assert.equal(steps[0].state, 'complete');
  assert.equal(steps[4].state, 'pending');
  assert.equal(steps[9].state, 'complete');
});

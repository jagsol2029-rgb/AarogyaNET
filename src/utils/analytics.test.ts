import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildWeeklyForecast,
  computeKpis,
  computeSeverity,
  enrichRecords,
  filterOutbreaks,
  isHighConsequencePathogen,
  runCounterfactualScenario,
} from './analytics';
import type { DistrictCentroid, OutbreakRecord, TriageFilters } from '../types/surveillance';

const rawRecords: OutbreakRecord[] = JSON.parse(
  fs.readFileSync(new URL('../data/processed/outbreaks.json', import.meta.url), 'utf8')
);
const centroids: Record<string, DistrictCentroid> = JSON.parse(
  fs.readFileSync(new URL('../data/processed/district-centroids.json', import.meta.url), 'utf8')
);

test('extracted IDSP 2026 dataset integrity', () => {
  assert.equal(rawRecords.length, 529);
  const totalCases = rawRecords.reduce((s, r) => s + (r.cases ?? 0), 0);
  const totalDeaths = rawRecords.reduce((s, r) => s + (r.deaths ?? 0), 0);
  assert.equal(totalCases, 15669);
  assert.equal(totalDeaths, 17);
  const blankStates = rawRecords.filter(r => !r.state || !r.district);
  assert.equal(blankStates.length, 0);
});

test('severity heuristic flags deaths and high-consequence pathogens as critical', () => {
  assert.equal(isHighConsequencePathogen('Nipah Virus'), true);
  assert.equal(isHighConsequencePathogen('Crimean-Congo Haemorrhagic Fever'), true);
  assert.equal(isHighConsequencePathogen('Suspected Food Poisoning'), false);

  const cchf = rawRecords.find(r => r.id === 'GJ/ARV/2026/01/06')!;
  const res = computeSeverity(cchf);
  assert.equal(res.severity, 'critical');
  assert.equal(res.highConsequencePathogen, true);
});

test('enrichment, KPI aggregation, and filtering stay consistent', () => {
  const enriched = enrichRecords(rawRecords, centroids);
  const kpis = computeKpis(enriched);
  assert.equal(kpis.totalSignals, 529);
  assert.equal(kpis.totalCases, 15669);
  assert.equal(kpis.totalDeaths, 17);
  assert.equal(kpis.statesAffected, 30);
  assert.equal(kpis.districtsAffected, 266);
  assert.ok(kpis.medianReportingLagDays !== null && kpis.medianReportingLagDays >= 0);

  const baseFilter: TriageFilters = {
    search: '',
    week: 'all',
    state: 'Kerala',
    district: 'all',
    disease: 'Mpox (Clade I)',
    status: 'all',
    severity: 'all',
    reportingMode: 'all',
    disposition: 'all',
  };
  const mpoxClade1 = filterOutbreaks(enriched, baseFilter, {});
  assert.equal(mpoxClade1.length, 4);
});

test('weekly forecast suppresses sparse series and returns backtest metrics for full dataset', () => {
  const enriched = enrichRecords(rawRecords, centroids);
  const fullFc = buildWeeklyForecast(enriched, 4, 'cases');
  assert.equal(fullFc.sufficientData, true);
  assert.equal(fullFc.points.length, 17);
  assert.ok(fullFc.backtestMae !== null);

  const sparse = enriched.filter(r => r.disease === 'Zika Virus');
  const sparseFc = buildWeeklyForecast(sparse, 4, 'cases');
  assert.equal(sparseFc.sufficientData, false);
});

test('counterfactual scenario responds monotonically to testing and adherence', () => {
  const base = runCounterfactualScenario(2149, {
    interventionDelayDays: 5,
    testingExpansionPct: 0,
    capacityBufferPct: 0,
    staffingReadinessPct: 80,
    advisoryAdherencePct: 0,
    mobilityReductionPct: 0,
  });
  const stronger = runCounterfactualScenario(2149, {
    interventionDelayDays: 1,
    testingExpansionPct: 40,
    capacityBufferPct: 20,
    staffingReadinessPct: 100,
    advisoryAdherencePct: 40,
    mobilityReductionPct: 20,
  });
  assert.ok(stronger.cumulativeScenario < base.cumulativeScenario);
  assert.ok(stronger.reductionPct > base.reductionPct);
});

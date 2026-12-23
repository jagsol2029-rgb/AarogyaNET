import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compileReport, type ReadingEdition } from './reportBuilder';
import { enrichRecords } from './analytics';
import { THEME_LIST, STATUS_TOKENS, exportThemeTokensJson, exportThemeTokensCss } from '../theme/designTokens';
import type { DistrictCentroid, OutbreakRecord } from '../types/surveillance';
import type { DatasetRegistryEntry } from '../services/researchDataService';

const outbreaksRaw = JSON.parse(fs.readFileSync('src/data/processed/outbreaks.json', 'utf8')) as OutbreakRecord[];
const centroidsRaw = JSON.parse(fs.readFileSync('src/data/processed/district-centroids.json', 'utf8')) as Record<string, DistrictCentroid>;
const week26PilotRaw = JSON.parse(fs.readFileSync('src/data/standardized/idsp-week26-mh-pilot.json', 'utf8'));
const jeRaw = JSON.parse(fs.readFileSync('src/data/standardized/ncvbdc-je-2018-2026.json', 'utf8'));
const registryRaw = JSON.parse(fs.readFileSync('src/data/metadata/dataset-registry.json', 'utf8')) as DatasetRegistryEntry[];

const enriched = enrichRecords(outbreaksRaw, centroidsRaw);

test('compileReport produces strictly identical numerical figures across Simple, Student, and Research editions', () => {
  const editions: ReadingEdition[] = ['simple', 'student', 'research'];
  const compiled = editions.map(edition =>
    compileReport({
      config: {
        title: 'India IDSP Baseline Report',
        scope: 'india-w1-w8',
        stateFilter: 'ALL',
        districtFilter: 'ALL',
        diseaseFilter: 'ALL',
        edition,
        themeId: 'civic-maritime',
        orientation: 'portrait-plus-landscape-tables',
        reviewStatus: 'Draft',
        includeWideTable: true,
        includeEnvironmentalContext: true,
        includeHistoricalJe: true,
        includeEvidenceOptions: true,
        includeGlossary: true,
      },
      outbreaks: enriched,
      week26Pilot: week26PilotRaw,
      jeData: jeRaw,
      registry: registryRaw,
    })
  );

  // Exact baseline counts verified against the combined 304-page IDSP PDFs (Weeks 1–13)
  assert.equal(compiled[0].metrics.alertCount, 529);
  assert.equal(compiled[0].metrics.totalCases, 15669);
  assert.equal(compiled[0].metrics.totalDeaths, 17);
  assert.equal(compiled[0].metrics.lateReportedCount, 59);

  // Strict numerical equality across all 3 reading editions
  assert.deepEqual(compiled[0].metrics, compiled[1].metrics);
  assert.deepEqual(compiled[1].metrics, compiled[2].metrics);

  // Narratives differ meaningfully by audience
  assert.notEqual(compiled[0].narrative.executiveSummary[0], compiled[2].narrative.executiveSummary[0]);

  // All 3 editions include "Why this topic matters" and all 6 epistemic claim types
  for (const r of compiled) {
    assert.ok(r.narrative.whyThisMatters.length > 25);
    const categories = new Set(r.claims.map(c => c.category));
    assert.deepEqual(
      Array.from(categories).sort(),
      [
        'calculated_result',
        'historical_comparison',
        'hypothesis',
        'observed_fact',
        'scientific_interpretation',
        'unknown_information',
      ].sort()
    );
  }
});

test('Week 26 Maharashtra pilot stays strictly separated from Weeks 1–13 baseline', () => {
  const pilot = compileReport({
    config: {
      title: 'Maharashtra Week 26 Pilot',
      scope: 'mh-w26-pilot',
      stateFilter: 'Maharashtra',
      districtFilter: 'ALL',
      diseaseFilter: 'ALL',
      edition: 'research',
      themeId: 'monsoon-intelligence',
      orientation: 'portrait',
      reviewStatus: 'Pending expert review',
      includeWideTable: true,
      includeEnvironmentalContext: true,
      includeHistoricalJe: false,
      includeEvidenceOptions: true,
      includeGlossary: true,
    },
    outbreaks: enriched,
    week26Pilot: week26PilotRaw,
    jeData: jeRaw,
    registry: registryRaw,
  });

  assert.equal(pilot.metrics.alertCount, 6);
  assert.ok(pilot.nonAggregableWarning && pilot.nonAggregableWarning.includes('43'));
  assert.ok(pilot.nonAggregableWarning.includes('58'));
  assert.ok(pilot.nonAggregableWarning.includes('1042'));
});

test('All 5 presentation themes export valid JSON/CSS tokens while preserving invariant focus ring', () => {
  assert.equal(THEME_LIST.length, 5);
  assert.equal(STATUS_TOKENS.focusRing, '#FFEB3B');
  for (const theme of THEME_LIST) {
    const json = JSON.parse(exportThemeTokensJson(theme.id));
    assert.equal(json.activeTheme.id, theme.id);
    assert.equal(json.invariantStatusSemantics.critical.ink, '#881C24');
    const css = exportThemeTokensCss(theme.id);
    assert.ok(css.includes('--an-focus-ring: #FFEB3B;'));
    assert.ok(css.includes(theme.palette.brand));
  }
});

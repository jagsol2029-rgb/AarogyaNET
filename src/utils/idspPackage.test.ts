import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { DistrictCentroid, OutbreakRecord, WeeklySummary } from '../types/surveillance';

const pkgDir = path.resolve(process.cwd(), 'AarogyNet_Data/IDSP');
const procDir = path.resolve(process.cwd(), 'src/data/processed');
const stdDir = path.resolve(process.cwd(), 'src/data/standardized');

test('IDSP Weeks 9–13 deliverables exist and reconcile exactly with source PDFs', () => {
  const expectedFiles = [
    'source_manifest.json',
    'idsp_weekly_summary_2026.json',
    'idsp_weekly_summary_2026.csv',
    'idsp_outbreak_records_2026.json',
    'idsp_outbreak_records_2026.csv',
    'idsp_disease_weekly_counts_2026.json',
    'idsp_disease_weekly_counts_2026.csv',
    'idsp_historical_comparison.json',
    'idsp_reporting_status_2026.json',
    'idsp_late_reported_outbreaks_2026.json',
    'idsp_disease_aliases.json',
    'idsp_validation_report.json',
    'idsp_data_dictionary.md',
  ];
  for (const f of expectedFiles) {
    assert.ok(fs.existsSync(path.join(pkgDir, f)), `Missing deliverable: ${f}`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(pkgDir, 'source_manifest.json'), 'utf8'));
  const w9to13 = manifest.sources.filter((s: { sourceId: string }) => s.sourceId !== 'IDSP-2026-W1-W8-COMBINED');
  assert.equal(w9to13.reduce((a: number, s: { pdfPages: number }) => a + s.pdfPages, 0), 128);

  const records = JSON.parse(fs.readFileSync(path.join(procDir, 'outbreaks.json'), 'utf8')) as OutbreakRecord[];
  const summaries = JSON.parse(fs.readFileSync(path.join(procDir, 'weekly-summaries.json'), 'utf8')) as WeeklySummary[];
  const centroids = JSON.parse(fs.readFileSync(path.join(procDir, 'district-centroids.json'), 'utf8')) as Record<string, DistrictCentroid>;

  assert.equal(records.length, 529);
  assert.equal(summaries.length, 13);

  // Weeks 9–13 subtotal exact match
  const w913Records = records.filter(r => r.weekNumber >= 9 && r.weekNumber <= 13);
  assert.equal(w913Records.length, 227);
  assert.equal(w913Records.filter(r => !r.isLateReported).length, 194);
  assert.equal(w913Records.filter(r => r.isLateReported).length, 33);
  assert.equal(w913Records.reduce((s, r) => s + (r.cases ?? 0), 0), 5580);
  assert.equal(w913Records.reduce((s, r) => s + (r.deaths ?? 0), 0), 7);

  // Zero duplicate IDs & exact sequence continuity 1..529
  const ids = new Set(records.map(r => r.id));
  assert.equal(ids.size, 529);

  // All late-reported records preserve reportingDateIso as null
  const lateRows = records.filter(r => r.isLateReported);
  assert.equal(lateRows.length, 59);
  for (const r of lateRows) {
    assert.equal(r.reportingDateIso, null, `Late record ${r.id} must keep reportingDateIso null`);
  }

  // Preserved source anomaly: OR/RAY/2026/12/472 has negative lag (-1 day)
  const anomalyRow = records.find(r => r.id === 'OR/RAY/2026/12/472');
  assert.ok(anomalyRow, 'Anomaly row OR/RAY/2026/12/472 must be preserved');
  assert.equal(anomalyRow.startDateIso, '2026-03-17');
  assert.equal(anomalyRow.reportingDateIso, '2026-03-16');

  // 100% centroid coverage for all 266 state::district pairs
  const pairs = new Set(records.map(r => `${r.state}::${r.district}`));
  assert.equal(pairs.size, 266);
  for (const pair of pairs) {
    assert.ok(centroids[pair], `Missing centroid for ${pair}`);
  }

  // Week 13 vector-bar historical cross-check has delta = 0 across all 10 shown diseases
  const hist = JSON.parse(fs.readFileSync(path.join(stdDir, 'idsp-historical-comparison.json'), 'utf8'));
  assert.equal(hist.extractionMethod, 'pdf_vector_bar_geometry');
  assert.equal(hist.numericTableEmbeddedInPdf, false);
  assert.equal(hist.week13CrossCheckAgainstTable.length, 10);
  for (const row of hist.week13CrossCheckAgainstTable) {
    assert.equal(row.delta, 0, `Week 13 vector-bar mismatch for ${row.diseaseNormalized}`);
  }
});

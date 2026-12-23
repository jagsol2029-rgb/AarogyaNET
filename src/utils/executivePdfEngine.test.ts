import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { enrichRecords } from './analytics';
import {
  buildExecutiveSummaryPdf,
  sanitizeExecutivePdfText,
} from './executivePdfEngine';
import type {
  DistrictCentroid,
  ExtractionAudit,
  OutbreakRecord,
  WeeklySummary,
} from '../types/surveillance';

const rawRecords = JSON.parse(
  fs.readFileSync('src/data/processed/outbreaks.json', 'utf8')
) as OutbreakRecord[];
const centroids = JSON.parse(
  fs.readFileSync('src/data/processed/district-centroids.json', 'utf8')
) as Record<string, DistrictCentroid>;
const weeklySummaries = JSON.parse(
  fs.readFileSync('src/data/processed/weekly-summaries.json', 'utf8')
) as WeeklySummary[];
const audit = JSON.parse(
  fs.readFileSync('src/data/processed/extraction-audit.json', 'utf8')
) as ExtractionAudit;

const enriched = enrichRecords(rawRecords, centroids);

test('buildExecutiveSummaryPdf generates a valid multi-page PDF for all 529 IDSP records', () => {
  const result = buildExecutiveSummaryPdf({
    scopeLabel: 'All India · IDSP Weeks 1–13, 2026',
    records: enriched,
    weeklySummaries,
    audit,
    generatedAt: new Date('2026-12-23T11:45:00Z'),
  });

  assert.equal(result.metrics.alerts, 529);
  assert.equal(result.metrics.cases, 15669);
  assert.equal(result.metrics.deaths, 17);
  assert.equal(result.metrics.lateReported, 59);
  assert.equal(result.metrics.statesAffected, 30);
  assert.equal(result.metrics.districtsAffected, 266);
  assert.ok(result.pageCount >= 2, `Expected >= 2 pages, got ${result.pageCount}`);
  assert.match(result.filename, /^aarogynet-executive-summary-all-india-idsp-weeks-1-13-2026-20261223\.pdf$/);

  const bytes = result.doc.output('arraybuffer');
  const header = new TextDecoder().decode(new Uint8Array(bytes.slice(0, 8)));
  assert.ok(header.startsWith('%PDF-1.'), `Expected PDF header, got ${header}`);
  assert.ok(bytes.byteLength > 5000, 'Expected substantial executive PDF output');
});

test('buildExecutiveSummaryPdf handles filtered state scope, analyst notes, and empty scope safely', () => {
  const kerala = enriched.filter(r => r.state === 'Kerala');
  const filteredResult = buildExecutiveSummaryPdf({
    scopeLabel: 'Kerala · Weeks 1–13',
    filterSummary: 'State: Kerala',
    records: kerala,
    weeklySummaries,
    analystNotes: [
      {
        outbreakId: kerala[0].id,
        disposition: 'Under Review',
        noteCount: 1,
        latestAuthor: 'Duty Epidemiologist',
        latestNote: 'Confirmed lab sample details with District Surveillance Unit.',
      },
    ],
    activeRecord: kerala[0],
  });
  assert.equal(filteredResult.metrics.alerts, kerala.length);
  assert.ok(filteredResult.pageCount >= 2);
  assert.ok(filteredResult.filename.includes('kerala'));

  const emptyResult = buildExecutiveSummaryPdf({
    scopeLabel: 'Empty Filter Scope',
    records: [],
    weeklySummaries,
  });
  assert.equal(emptyResult.metrics.alerts, 0);
  assert.equal(emptyResult.metrics.cases, 0);
  assert.equal(emptyResult.metrics.cfrPercent, null);
  assert.equal(emptyResult.metrics.medianLagDays, null);
  assert.ok(emptyResult.pageCount >= 2);
});

test('sanitizeExecutivePdfText converts non-WinAnsi math glyphs cleanly', () => {
  assert.equal(sanitizeExecutivePdfText('≥10 Δ0 −1 → OK'), '>=10 delta 0 -1 -> OK');
});

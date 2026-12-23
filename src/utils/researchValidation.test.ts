import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  maskSentinelNull,
  calculateSafeCfr,
  calculateCompatibleIncidencePer100k,
  detectSequenceGaps,
  reconcileHeadlineSum,
  normalizeStateTypo,
  resolveMaharashtraDistrictMeta,
  type MaharashtraDistrictMeta,
} from './researchValidation.ts';

const mhDataPath = path.resolve('src/data/standardized/maharashtra-population-lgd.json');
const mhJson = JSON.parse(fs.readFileSync(mhDataPath, 'utf-8')) as { districts: MaharashtraDistrictMeta[] };

const w26Path = path.resolve('src/data/standardized/idsp-week26-mh-pilot.json');
const w26Json = JSON.parse(fs.readFileSync(w26Path, 'utf-8')) as {
  bulletinHeadlineAlerts: number;
  diseaseChartBreakdown: { disease: string; count: number }[];
  records: { sequenceNumber: number }[];
};

describe('researchValidation', () => {
  it('masks IMD/NASA POWER sentinel values strictly to null', () => {
    assert.equal(maskSentinelNull(-999), null);
    assert.equal(maskSentinelNull(-999.0), null);
    assert.equal(maskSentinelNull(-9999), null);
    assert.equal(maskSentinelNull(Number.NaN), null);
    assert.equal(maskSentinelNull(undefined), null);
    assert.equal(maskSentinelNull(0), 0);
    assert.equal(maskSentinelNull(28.4), 28.4);
  });

  it('computes safe CFR without coercing missing deaths to zero', () => {
    assert.equal(calculateSafeCfr(2676, null), null);
    assert.equal(calculateSafeCfr(0, 0), null);
    assert.equal(calculateSafeCfr(21, 1), 4.76);
    assert.equal(calculateSafeCfr(48, 0), 0);
  });

  it('blocks incompatible 2026 incidence rates using Census 2011 denominator', () => {
    const blocked = calculateCompatibleIncidencePer100k(2676, 2026, 112374333, 2011);
    assert.equal(blocked.compatible, false);
    assert.equal(blocked.ratePer100k, null);
    assert.match(blocked.reason, /Blocked/);

    const allowed = calculateCompatibleIncidencePer100k(50, 2011, 100000, 2011);
    assert.equal(allowed.compatible, true);
    assert.equal(allowed.ratePer100k, 50);
  });

  it('detects sequence gap ID 1042 in Week 26 Maharashtra pilot records', () => {
    const report = detectSequenceGaps(w26Json.records.map((r) => r.sequenceNumber));
    assert.equal(report.hasGaps, true);
    assert.deepEqual(report.missingNumbers, [1042]);
  });

  it('flags Week 26 headline (43) vs disease breakdown sum (58) mismatch', () => {
    const recon = reconcileHeadlineSum(
      w26Json.bulletinHeadlineAlerts,
      w26Json.diseaseChartBreakdown.map((d) => d.count)
    );
    assert.equal(recon.matches, false);
    assert.equal(recon.headlineCount, 43);
    assert.equal(recon.detailSum, 58);
    assert.equal(recon.difference, 15);
  });

  it('normalizes known source spelling variants', () => {
    assert.equal(normalizeStateTypo('Telengana'), 'Telangana');
    assert.equal(normalizeStateTypo('Orissa'), 'Odisha');
    assert.equal(normalizeStateTypo('Maharastra'), 'Maharashtra');
    assert.equal(normalizeStateTypo('Kerala'), 'Kerala');
  });

  it('resolves Maharashtra renamed, merged, and split districts accurately', () => {
    const ahilyanagar = resolveMaharashtraDistrictMeta('Ahmednagar', mhJson.districts);
    assert.equal(ahilyanagar.matched, true);
    assert.equal(ahilyanagar.officialName, 'Ahilyanagar');
    assert.equal(ahilyanagar.combinedPopulation2011, 4543159);

    const csn = resolveMaharashtraDistrictMeta('Aurangabad', mhJson.districts);
    assert.equal(csn.matched, true);
    assert.equal(csn.officialName, 'Chhatrapati Sambhajinagar');
    assert.equal(csn.combinedPopulation2011, 3701282);
    assert.ok(csn.caveats.some((c) => c.includes('3,696')));

    const mumbai = resolveMaharashtraDistrictMeta('Mumbai', mhJson.districts);
    assert.equal(mumbai.matched, true);
    assert.equal(mumbai.isMergedBoundary, true);
    assert.equal(mumbai.combinedPopulation2011, 9356962 + 3085411);

    const thane = resolveMaharashtraDistrictMeta('Thane', mhJson.districts);
    assert.equal(thane.matched, true);
    assert.ok(thane.caveats.some((c) => c.includes('Palghar')));

    const palghar = resolveMaharashtraDistrictMeta('Palghar', mhJson.districts);
    assert.equal(palghar.matched, true);
    assert.equal(palghar.combinedPopulation2011, null);
  });
});

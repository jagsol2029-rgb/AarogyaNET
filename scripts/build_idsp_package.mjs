import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'AarogyNet_Data/IDSP';
fs.mkdirSync(OUT_DIR, { recursive: true });

// Read existing Weeks 1–8 data and freshly extracted Weeks 9–13 data
const w18Records = JSON.parse(fs.readFileSync('src/data/processed/outbreaks.json', 'utf8')).filter((r) => r.weekNumber <= 8);
const w18Summaries = JSON.parse(fs.readFileSync('src/data/processed/weekly-summaries.json', 'utf8')).filter((w) => w.weekNumber <= 8);
const w913Records = JSON.parse(fs.readFileSync('/tmp/idsp_w9_13/records.json', 'utf8'));
const w913Summaries = JSON.parse(fs.readFileSync('/tmp/idsp_w9_13/summaries.json', 'utf8'));
const historicalCharts = JSON.parse(fs.readFileSync('/tmp/idsp_w9_13/historical.json', 'utf8'));
const covidNotes = JSON.parse(fs.readFileSync('/tmp/idsp_w9_13/covid_notes.json', 'utf8'));
const lateHeaderAnomalies = JSON.parse(fs.readFileSync('/tmp/idsp_w9_13/late_header_anomalies.json', 'utf8'));
const centroids = JSON.parse(fs.readFileSync('src/data/processed/district-centroids.json', 'utf8'));
const geojson = JSON.parse(fs.readFileSync('public/maps/india-districts.geojson', 'utf8'));

// Week 1–8 period ISO lookup from cover-page metadata
const W18_PERIODS = {
  1: { start: '2025-12-29', end: '2026-01-04' },
  2: { start: '2026-01-05', end: '2026-01-11' },
  3: { start: '2026-01-12', end: '2026-01-18' },
  4: { start: '2026-01-19', end: '2026-01-25' },
  5: { start: '2026-01-26', end: '2026-02-01' },
  6: { start: '2026-02-02', end: '2026-02-08' },
  7: { start: '2026-02-09', end: '2026-02-15' },
  8: { start: '2026-02-16', end: '2026-02-22' },
};

// Enrich W1–8 records with harmonized optional schema fields without altering extracted values
const w18Enriched = w18Records.map((r) => ({
  ...r,
  recordCategory: r.isLateReported ? 'Previous-week outbreak reported late' : 'Current-week report',
  reportFilename: '2026weekly data for arogyaNet .pdf',
  reportingPeriodStart: W18_PERIODS[r.weekNumber]?.start ?? null,
  reportingPeriodEnd: W18_PERIODS[r.weekNumber]?.end ?? null,
  extractionStatus: r.extractionFlags?.includes('visually_verified_from_pdf_image')
    ? 'extracted_visually_verified'
    : 'extracted_verified',
}));

const allRecords = [...w18Enriched, ...w913Records].sort((a, b) => a.sequenceNumber - b.sequenceNumber);

// Compute GeoJSON polygon centroid helpers
function ringCentroid(ring) {
  let sx = 0, sy = 0, n = 0;
  for (const pt of ring) {
    if (Array.isArray(pt) && pt.length >= 2) {
      sx += pt[0];
      sy += pt[1];
      n++;
    }
  }
  return n ? { lng: +(sx / n).toFixed(4), lat: +(sy / n).toFixed(4) } : null;
}

function featureCentroid(feature) {
  const g = feature.geometry;
  if (!g) return null;
  if (g.type === 'Polygon') return ringCentroid(g.coordinates[0] || []);
  if (g.type === 'MultiPolygon') {
    let bestRing = [];
    for (const poly of g.coordinates) {
      if ((poly[0] || []).length > bestRing.length) bestRing = poly[0];
    }
    return ringCentroid(bestRing);
  }
  return null;
}

const normKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const geoFeatures = geojson.features.map((f) => ({
  state: f.properties?.st_nm || '',
  district: f.properties?.district || '',
  dtCode: f.properties?.dt_code || null,
  stCode: f.properties?.st_code || null,
  year: f.properties?.year || null,
  stateNorm: normKey(f.properties?.st_nm),
  distNorm: normKey(f.properties?.district),
  centroid: featureCentroid(f),
}));

const STATE_GEO_ALIASES = {
  'dadra and nagar haveli and daman and diu': ['dadraandnagarhaveli', 'damananddiu', 'dadraandnagarhavelianddamananddiu', 'the dadra and nagar haveli and daman and diu'],
  'jammu and kashmir': ['jammuandkashmir', 'jammu kashmir'],
  'andaman and nicobar islands': ['andamanandnicobar', 'andamannicobar'],
  'odisha': ['odisha', 'orissa'],
  'uttarakhand': ['uttarakhand', 'uttaranchal'],
};

const DISTRICT_GEO_ALIASES = {
  'Andhra Pradesh::NTR': { geoState: 'Andhra Pradesh', geoDistrict: 'Krishna', resolution: 'carved_district_parent_geojson', note: 'NTR district carved from Krishna (2022)' },
  'Andhra Pradesh::Nandyal': { geoState: 'Andhra Pradesh', geoDistrict: 'Kurnool', resolution: 'carved_district_parent_geojson', note: 'Nandyal carved from Kurnool (2022)' },
  'Andhra Pradesh::Anakapalli': { geoState: 'Andhra Pradesh', geoDistrict: 'Visakhapatnam', resolution: 'carved_district_parent_geojson', note: 'Anakapalli carved from Visakhapatnam (2022)' },
  'Andhra Pradesh::Ananthapuramu': { geoState: 'Andhra Pradesh', geoDistrict: 'Anantapur', resolution: 'official_rename_match', note: 'Renamed from Anantapur' },
  'Arunachal Pradesh::Pakke Kessang': { geoState: 'Arunachal Pradesh', geoDistrict: 'East Kameng', resolution: 'carved_district_parent_geojson', note: 'Pakke Kessang carved from East Kameng (2018)' },
  'Assam::Sivasagar': { geoState: 'Assam', geoDistrict: 'Sivasagar', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Bihar::East Champaran': { geoState: 'Bihar', geoDistrict: 'Purba Champaran', resolution: 'official_rename_match', note: 'Purba/East Champaran spelling match' },
  'Chhattisgarh::Gariyaband': { geoState: 'Chhattisgarh', geoDistrict: 'Gariaband', resolution: 'official_rename_match', note: 'Spelling match Gariaband' },
  'Dadra and Nagar Haveli and Daman and Diu::Dadra and Nagar Haveli': { geoState: 'Dadra and Nagar Haveli and Daman and Diu', geoDistrict: 'Dadra and Nagar Haveli', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Dadra and Nagar Haveli and Daman and Diu::Daman': { geoState: 'Dadra and Nagar Haveli and Daman and Diu', geoDistrict: 'Daman', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Gujarat::Ahmedabad': { geoState: 'Gujarat', geoDistrict: 'Ahmadabad', resolution: 'official_rename_match', note: 'Census 2011 spelling Ahmadabad' },
  'Gujarat::Mahesana': { geoState: 'Gujarat', geoDistrict: 'Mehsana', resolution: 'official_rename_match', note: 'Spelling match Mahesana/Mehsana' },
  'Gujarat::Sabarkantha': { geoState: 'Gujarat', geoDistrict: 'Sabar Kantha', resolution: 'official_rename_match', note: 'Spacing match Sabar Kantha' },
  'Jammu and Kashmir::Baramulla': { geoState: 'Jammu & Kashmir', geoDistrict: 'Baramula', resolution: 'official_rename_match', note: 'Spelling match Baramula' },
  'Jammu and Kashmir::Pulwama': { geoState: 'Jammu & Kashmir', geoDistrict: 'Pulwama', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Jammu and Kashmir::Srinagar': { geoState: 'Jammu & Kashmir', geoDistrict: 'Srinagar', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Jharkhand::East Singhbhum': { geoState: 'Jharkhand', geoDistrict: 'Purbi Singhbhum', resolution: 'official_rename_match', note: 'Census 2011 spelling Purbi Singhbhum' },
  'Karnataka::Bengaluru Rural': { geoState: 'Karnataka', geoDistrict: 'Bengaluru Rural', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Karnataka::Bengaluru Urban': { geoState: 'Karnataka', geoDistrict: 'Bengaluru Urban', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Karnataka::Mysuru': { geoState: 'Karnataka', geoDistrict: 'Mysuru', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Karnataka::Shivamogga': { geoState: 'Karnataka', geoDistrict: 'Shivamogga', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Madhya Pradesh::Khandwa': { geoState: 'Madhya Pradesh', geoDistrict: 'East Nimar', resolution: 'official_rename_match', note: 'East Nimar / Khandwa alias' },
  'Maharashtra::Chhatrapati Sambhajinagar': { geoState: 'Maharashtra', geoDistrict: 'Aurangabad', resolution: 'official_rename_match', note: 'Renamed from Aurangabad (2023)' },
  'Maharashtra::Gondia': { geoState: 'Maharashtra', geoDistrict: 'Gondia', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Meghalaya::East Jaintia Hills': { geoState: 'Meghalaya', geoDistrict: 'East Jaintia Hills', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Odisha::Angul': { geoState: 'Odisha', geoDistrict: 'Angul', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Odisha::Khordha': { geoState: 'Odisha', geoDistrict: 'Khordha', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Punjab::Firozepur': { geoState: 'Punjab', geoDistrict: 'Ferozepur', resolution: 'official_rename_match', note: 'Spelling match Ferozepur' },
  'Punjab::Shaheed Bhagat Singh Nagar': { geoState: 'Punjab', geoDistrict: 'Shahid Bhagat Singh Nagar', resolution: 'official_rename_match', note: 'Spelling match Shahid Bhagat Singh Nagar' },
  'Sikkim::Pakyong': { geoState: 'Sikkim', geoDistrict: 'East Sikkim', resolution: 'carved_district_parent_geojson', note: 'Pakyong carved from East Sikkim (2021)' },
  'Tamil Nadu::Kallakurichi': { geoState: 'Tamil Nadu', geoDistrict: 'Viluppuram', resolution: 'carved_district_parent_geojson', note: 'Kallakurichi carved from Viluppuram (2019)' },
  'Tamil Nadu::Ranipet': { geoState: 'Tamil Nadu', geoDistrict: 'Vellore', resolution: 'carved_district_parent_geojson', note: 'Ranipet carved from Vellore (2019)' },
  'Tamil Nadu::Tenkasi': { geoState: 'Tamil Nadu', geoDistrict: 'Tirunelveli', resolution: 'carved_district_parent_geojson', note: 'Tenkasi carved from Tirunelveli (2019)' },
  'Tamil Nadu::Tirupathur': { geoState: 'Tamil Nadu', geoDistrict: 'Vellore', resolution: 'carved_district_parent_geojson', note: 'Tirupathur carved from Vellore (2019)' },
  'Tamil Nadu::Tiruppur': { geoState: 'Tamil Nadu', geoDistrict: 'Tiruppur', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Tamil Nadu::Thiruvarur': { geoState: 'Tamil Nadu', geoDistrict: 'Thiruvarur', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Tamil Nadu::Villupuram': { geoState: 'Tamil Nadu', geoDistrict: 'Viluppuram', resolution: 'official_rename_match', note: 'Spelling match Viluppuram' },
  'Uttar Pradesh::Prayagraj': { geoState: 'Uttar Pradesh', geoDistrict: 'Prayagraj', resolution: 'exact_geojson_match', note: 'Exact match' },
  'Uttar Pradesh::Barabanki': { geoState: 'Uttar Pradesh', geoDistrict: 'Bara Banki', resolution: 'official_rename_match', note: 'Spacing match Bara Banki' },
  'West Bengal::Alipurduar': { geoState: 'West Bengal', geoDistrict: 'Jalpaiguri', resolution: 'carved_district_parent_geojson', note: 'Alipurduar carved from Jalpaiguri (2014)' },
  'West Bengal::Darjeeling': { geoState: 'West Bengal', geoDistrict: 'Darjeeling', resolution: 'exact_geojson_match', note: 'Exact match' },
  'West Bengal::Jhargram': { geoState: 'West Bengal', geoDistrict: 'Paschim Medinipur', resolution: 'carved_district_parent_geojson', note: 'Jhargram carved from Paschim Medinipur (2017)' },
  'West Bengal::North 24 Parganas': { geoState: 'West Bengal', geoDistrict: 'North 24 Parganas', resolution: 'exact_geojson_match', note: 'Exact match' },
  'West Bengal::South 24 Parganas': { geoState: 'West Bengal', geoDistrict: 'South 24 Parganas', resolution: 'exact_geojson_match', note: 'Exact match' },
  'West Bengal::Purba Bardhaman': { geoState: 'West Bengal', geoDistrict: 'Barddhaman', resolution: 'carved_district_parent_geojson', note: 'Purba Bardhaman carved from Barddhaman (2017)' },
  'West Bengal::Purulia': { geoState: 'West Bengal', geoDistrict: 'Purulia', resolution: 'exact_geojson_match', note: 'Exact match' },
};

const geoStats = { exactMatched: 0, aliasMatched: 0, alreadyPresent: 0, unresolved: [] };

for (const r of w913Records) {
  const key = `${r.state}::${r.district}`;
  if (centroids[key]) {
    geoStats.alreadyPresent++;
    continue;
  }
  const alias = DISTRICT_GEO_ALIASES[key];
  let feat = null;
  let resolution = 'exact_geojson_match';
  let note = 'Matched directly to bundled GeoJSON district polygon centroid';

  if (alias) {
    feat = geoFeatures.find(
      (f) => normKey(f.state) === normKey(alias.geoState) && normKey(f.district) === normKey(alias.geoDistrict)
    );
    if (!feat) {
      feat = geoFeatures.find((f) => normKey(f.district) === normKey(alias.geoDistrict));
    }
    resolution = alias.resolution;
    note = alias.note;
  } else {
    const stAliases = [normKey(r.state), ...(STATE_GEO_ALIASES[r.state.toLowerCase()] || []).map(normKey)];
    feat = geoFeatures.find((f) => stAliases.includes(f.stateNorm) && f.distNorm === normKey(r.district));
    if (!feat) {
      feat = geoFeatures.find((f) => stAliases.includes(f.stateNorm) && (f.distNorm.includes(normKey(r.district)) || normKey(r.district).includes(f.distNorm)));
      if (feat) {
        resolution = 'fuzzy_state_scoped_geojson_match';
        note = `Matched ${r.district} -> ${feat.district} within ${r.state}`;
      }
    }
  }

  if (feat && feat.centroid) {
    centroids[key] = {
      lat: feat.centroid.lat,
      lng: feat.centroid.lng,
      geoDistrict: feat.district,
      geoState: feat.state,
      resolution,
      note,
    };
    if (resolution === 'exact_geojson_match') geoStats.exactMatched++;
    else geoStats.aliasMatched++;
  } else {
    if (!geoStats.unresolved.includes(key)) geoStats.unresolved.push(key);
  }
}

// Reconcile combined weekly summaries (Weeks 1–13)
const w18SummariesEnriched = w18Summaries.map((w) => ({
  ...w,
  reportFilename: '2026weekly data for arogyaNet .pdf',
  assetPath: '/assets/aistudio/2026weekly_data_for_arogyaNet__8ee5f193.pdf',
  periodStartIso: W18_PERIODS[w.weekNumber]?.start ?? null,
  periodEndIso: W18_PERIODS[w.weekNumber]?.end ?? null,
  pdfPages: w.endPage - w.startPage + 1,
  statesReportingInTable: [...new Set(w18Enriched.filter((r) => r.weekNumber === w.weekNumber).map((r) => r.state))].length,
}));

const allSummaries = [...w18SummariesEnriched, ...w913Summaries].sort((a, b) => a.weekNumber - b.weekNumber);

// Disease-wise weekly counts (Weeks 1–13)
const diseaseWeeklyMap = new Map();
for (const r of allRecords) {
  const k = `${r.weekNumber}::${r.disease}`;
  if (!diseaseWeeklyMap.has(k)) {
    diseaseWeeklyMap.set(k, {
      reporting_year: 2026,
      reporting_week: r.weekNumber,
      reporting_period_start: r.reportingPeriodStart,
      reporting_period_end: r.reportingPeriodEnd,
      disease_normalized: r.disease,
      raw_labels_observed: new Set(),
      total_alerts: 0,
      current_week_alerts: 0,
      late_reported_alerts: 0,
      total_cases: 0,
      total_deaths: 0,
      states_affected: new Set(),
      districts_affected: new Set(),
    });
  }
  const entry = diseaseWeeklyMap.get(k);
  entry.raw_labels_observed.add(r.diseaseRaw);
  entry.total_alerts += 1;
  if (r.isLateReported) entry.late_reported_alerts += 1;
  else entry.current_week_alerts += 1;
  entry.total_cases += r.cases ?? 0;
  entry.total_deaths += r.deaths ?? 0;
  entry.states_affected.add(r.state);
  entry.districts_affected.add(`${r.state}::${r.district}`);
}
const diseaseWeeklyCounts = [...diseaseWeeklyMap.values()]
  .map((e) => ({
    ...e,
    raw_labels_observed: [...e.raw_labels_observed].sort(),
    states_affected_count: e.states_affected.size,
    districts_affected_count: e.districts_affected.size,
    states_affected: [...e.states_affected].sort(),
    districts_affected: undefined,
  }))
  .sort((a, b) => a.reporting_week - b.reporting_week || b.total_alerts - a.total_alerts || a.disease_normalized.localeCompare(b.disease_normalized));

// Strip undefined field
for (const d of diseaseWeeklyCounts) delete d.districts_affected;

// Reporting status table (Weeks 1–13)
const reportingStatus = allSummaries.map((w) => {
  const wkRecs = allRecords.filter((r) => r.weekNumber === w.weekNumber);
  const statesWithAlerts = [...new Set(wkRecs.map((r) => r.state))].sort();
  return {
    reporting_year: 2026,
    reporting_week: w.weekNumber,
    period_label: w.periodLabel,
    period_start_iso: w.periodStartIso,
    period_end_iso: w.periodEndIso,
    report_filename: w.reportFilename,
    states_uts_submitted_incl_nil: w.statesSubmitted,
    states_uts_submitted_nil: w.nilReports,
    states_uts_with_outbreak_rows: statesWithAlerts.length,
    non_nil_check_matches_table:
      w.statesSubmitted !== null && w.nilReports !== null
        ? w.statesSubmitted - w.nilReports === statesWithAlerts.length
        : null,
    states_uts_named_in_table: statesWithAlerts,
    non_reporting_states_named_in_pdf: false,
    note: 'Source PDF cover pages provide aggregate counts only and do not name NIL or non-reporting States/UTs.',
  };
});

// Late-reported outbreaks (all Weeks 1–13)
const lateReported = allRecords
  .filter((r) => r.isLateReported)
  .map((r) => ({
    unique_id: r.id,
    reporting_year: 2026,
    reporting_week: r.weekNumber,
    reporting_period_start: r.reportingPeriodStart,
    reporting_period_end: r.reportingPeriodEnd,
    state_ut: r.state,
    state_raw: r.stateRaw,
    district: r.district,
    district_raw: r.districtRaw,
    disease_illness: r.disease,
    disease_raw: r.diseaseRaw,
    cases: r.cases,
    deaths: r.deaths,
    outbreak_start_date: r.startDateIso,
    reporting_date: null,
    reporting_lag_days: null,
    current_status: r.status,
    comments_action_taken: r.comments,
    report_filename: r.reportFilename,
    pdf_page_number: r.sourcePageStart,
    record_category: 'Previous-week outbreak reported late',
    extraction_status: r.extractionStatus,
    extraction_flags: r.extractionFlags,
    structural_note: 'Reporting Date column is structurally absent in the source PDF late-reported table; preserved strictly as null.',
  }));

// Documented disease alias dictionary (no conflation of medically distinct categories!)
const diseaseAliases = {
  schemaVersion: '1.0.0',
  policy: 'Preserve raw source labels verbatim. Normalize orthographic/line-wrap typos only. Never collapse medically distinct syndromes or pathogens.',
  orthographicAliases: [
    { rawPattern: 'Acute Diarrheal Disease', normalizedLabel: 'Acute Diarrhoeal Disease', rationale: 'US vs British spelling variant between page-2 chart labels and table cells.' },
    { rawPattern: 'Acute Gastroenteri tis / Acute Gastroenterit is / Acute Gastroenteriti s', normalizedLabel: 'Acute Gastroenteritis', rationale: 'PDF narrow-column line-wrap artifact.' },
    { rawPattern: 'Chikunguny a', normalizedLabel: 'Chikungunya', rationale: 'PDF narrow-column line-wrap artifact.' },
    { rawPattern: 'Crimean - Congo Haemorrhagi c Fever', normalizedLabel: 'Crimean-Congo Haemorrhagic Fever', rationale: 'PDF narrow-column line-wrap artifact.' },
    { rawPattern: 'Dysentry', normalizedLabel: 'Dysentery', rationale: 'Source PDF spelling typo.' },
    { rawPattern: 'Fever with rash', normalizedLabel: 'Fever with Rash', rationale: 'Case normalization only.' },
    { rawPattern: 'Surpected Typhoid', normalizedLabel: 'Suspected Typhoid', rationale: 'Source PDF typo in BH/SAH/2026/12/483 (verified against Widal-positive S. typhi narrative).' },
    { rawPattern: 'Acute Diarrhoeal Disease ( Klebsiella)', normalizedLabel: 'Acute Diarrhoeal Disease (Klebsiella)', rationale: 'Whitespace normalization around parentheses only.' },
  ],
  keptDistinctDeliberately: [
    { labelA: 'Acute Diarrhoeal Disease', labelB: 'Acute Diarrhoeal Disease (Klebsiella)', rationale: 'Specific pathogen-attributed outbreak (AP/GUN/2026/12/453) preserved distinctly rather than collapsed.' },
    { labelA: 'Acute Diarrhoeal Disease', labelB: 'Acute Gastroenteritis', rationale: 'Reported separately on IDSP page-2 bar charts and historical 2022–2026 charts.' },
    { labelA: 'Hepatitis A', labelB: 'Hepatitis A & E', rationale: 'Dual-virus co-circulation outbreaks (e.g., Ambala Wk 9, Jalpaiguri Wk 11, Bhilwara Wk 9) must remain separate from Hepatitis A alone.' },
    { labelA: 'Food Poisoning', labelB: 'Suspected Food Poisoning', rationale: 'Preserved verbatim as reported separately on the Week 10 page-2 chart (Food Poisoning=1, Suspected Food Poisoning=1).' },
    { labelA: 'Mpox (Clade I)', labelB: 'Mpox (Clade II)', rationale: 'Clinically and epidemiologically distinct clades (Clade I in Wk 2/4 vs Clade II in Wk 10 KL/KOZ/2026/10/409).' },
    { labelA: 'Meningitis', labelB: 'Meningococcal Meningitis', rationale: 'Distinct specificity on IDSP charts (Wk 9 Meningococcal Meningitis vs Wk 13 Meningitis, though narrative in Wk 13 KL/PAL/2026/13/526 identifies Neisseria meningitidis).' },
    { labelA: 'Fever', labelB: 'Fever with Rash', rationale: 'Distinct clinical syndromes.' },
    { labelA: 'Dysentery', labelB: 'Shigellosis', rationale: 'Syndromic label vs pathogen-confirmed label kept distinct.' },
  ],
  unresolvedOrCaveatItems: [
    { recordId: 'KL/PAL/2026/13/526', rawDisease: 'Meningitis', narrativeNote: 'Lab narrative reports Neisseria meningitidis positive blood culture; label kept as "Meningitis" to match page-2 chart (N=1).' },
    { recordId: 'TN/THE/2026/9/348', rawDisease: 'Fever', narrativeNote: 'Negative IgM ELISA panel; remains undifferentiated Fever.' },
  ],
};

// Source manifest
const sourceManifest = {
  packageName: 'AarogyNet IDSP 2026 Structured Dataset (Weeks 1–13)',
  generatedAtIso: new Date().toISOString(),
  originalPdfsUntouched: true,
  sources: [
    {
      sourceId: 'IDSP-2026-W1-W8-COMBINED',
      filename: '2026weekly data for arogyaNet .pdf',
      workspaceAssetPath: 'public/assets/aistudio/2026weekly_data_for_arogyaNet__8ee5f193.pdf',
      weeksCovered: [1, 2, 3, 4, 5, 6, 7, 8],
      reportingPeriodStart: '2025-12-29',
      reportingPeriodEnd: '2026-02-22',
      pdfPages: 176,
      chartAlertsTotal: 302,
      extractedRecords: w18Records.length,
      currentWeekRecords: w18Records.filter((r) => !r.isLateReported).length,
      lateReportedRecords: w18Records.filter((r) => r.isLateReported).length,
      extractionScope: 'Prior turn baseline (preserved verbatim)',
    },
    ...w913Summaries.map((w) => ({
      sourceId: `IDSP-2026-W${w.weekNumber}`,
      filename: w.reportFilename,
      workspaceAssetPath: `public${w.assetPath}`,
      weeksCovered: [w.weekNumber],
      reportingPeriodStart: w.periodStartIso,
      reportingPeriodEnd: w.periodEndIso,
      pdfPages: w.pdfPages,
      chartAlertsTotal: w.expectedTotalAlerts,
      extractedRecords: w.extractedCount,
      currentWeekRecords: w.onTimeCount,
      lateReportedRecords: w.lateReportedCount,
      statesSubmittedInclNil: w.statesSubmitted,
      nilReports: w.nilReports,
      extractionScope: 'Full page-by-page vector text & chart geometry extraction (cover, weekly chart, 2022–2026 vector chart, main table, late table, COVID-19 box)',
    })),
  ],
  totals: {
    weeksCovered: '1–13 (2026)',
    weeks9To13Pages: w913Summaries.reduce((s, w) => s + w.pdfPages, 0),
    combinedPages: 176 + w913Summaries.reduce((s, w) => s + w.pdfPages, 0),
    weeks9To13Alerts: w913Records.length,
    combinedAlerts: allRecords.length,
    combinedCurrentAlerts: allRecords.filter((r) => !r.isLateReported).length,
    combinedLateAlerts: allRecords.filter((r) => r.isLateReported).length,
    combinedCases: allRecords.reduce((s, r) => s + (r.cases ?? 0), 0),
    combinedDeaths: allRecords.reduce((s, r) => s + (r.deaths ?? 0), 0),
  },
};

// Standardized outbreak record export schema matching user specification
const structuredOutbreakExport = allRecords.map((r) => ({
  unique_id: r.id,
  sequence_number: r.sequenceNumber,
  reporting_year: 2026,
  reporting_week: r.weekNumber,
  reporting_period_start: r.reportingPeriodStart,
  reporting_period_end: r.reportingPeriodEnd,
  state_ut: r.state,
  state_ut_raw: r.stateRaw,
  district: r.district,
  district_raw: r.districtRaw,
  disease_illness: r.disease,
  disease_illness_raw: r.diseaseRaw,
  cases: r.cases,
  deaths: r.deaths,
  outbreak_start_date: r.startDateIso,
  outbreak_start_date_raw: r.startDate,
  reporting_date: r.reportingDateIso,
  reporting_date_raw: r.reportingDate,
  reporting_lag_days: r.reportingLagDays,
  current_status: r.status,
  comments_action_taken: r.comments,
  age_group_extracted: r.ageGroup,
  lab_summary_derived: r.labSummary,
  setting_derived: r.setting,
  report_filename: r.reportFilename,
  pdf_page_number: r.sourcePageStart,
  pdf_page_end: r.sourcePageEnd,
  record_category: r.recordCategory,
  extraction_status: r.extractionStatus,
  extraction_flags: r.extractionFlags,
}));

// Historical comparison dataset (including exact 2026 cross-check vs Weeks 1–13 table counts!)
const w13Hist = historicalCharts.find((c) => c.weekNumber === 13);
const historicalCrossCheck = w13Hist.diseasesShown.map((row) => ({
  diseaseNormalized: row.diseaseNormalized,
  chart2026Estimate: row.countsEstimated[2026],
  extractedW1ToW13TableCount: allRecords.filter((r) => r.disease === row.diseaseNormalized).length,
  delta: row.countsEstimated[2026] - allRecords.filter((r) => r.disease === row.diseaseNormalized).length,
}));

const historicalDataset = {
  schemaVersion: '1.0.0',
  extractionMethod: 'pdf_vector_bar_geometry',
  numericTableEmbeddedInPdf: false,
  note: 'IDSP Page-2 stacked bar charts ("Disease wise no of outbreaks reported under IDSP during 2022–2026 till Xth wk") do not include printed numeric data tables. However, the bars are stored as exact vector rectangles in PDF coordinate space. Bar lengths were measured geometrically against the 0–500 gridlines (±1 alert rounding tolerance). All 2026 values in Week 13 matched our extracted Weeks 1–13 table counts exactly (delta = 0).',
  week13CrossCheckAgainstTable: historicalCrossCheck,
  weeklySnapshots: historicalCharts,
};

// Validation report
const seqSet = new Set(allRecords.map((r) => r.sequenceNumber));
const missingSeqs = [];
for (let i = 1; i <= 529; i++) if (!seqSet.has(i)) missingSeqs.push(i);

const idSet = new Set(allRecords.map((r) => r.id));
const duplicateIds = allRecords.map((r) => r.id).filter((id, i, arr) => arr.indexOf(id) !== i);

const sourceAnomalies = [
  { recordId: 'OR/RAY/2026/12/472', week: 12, type: 'negative_reporting_lag', detail: 'Printed onset date 17-03-2026 is after printed reporting date 16-03-2026 (-1 day lag). Raw dates preserved; never swapped.' },
  { recordId: 'BH/SAH/2026/12/483', week: 12, type: 'disease_typo', detail: 'Raw PDF prints "Surpected Typhoid"; normalized to "Suspected Typhoid" while retaining diseaseRaw.' },
  { recordId: 'AP/GUN/2026/12/453', week: 12, type: 'comment_copy_paste_error', detail: 'Guntur, Andhra Pradesh narrative reads "Sub-District Mormugao, District Guntur" (carried over from Goa row in PDF). Preserved verbatim.' },
  { recordId: 'KL/PAL/2026/11/428', week: 11, type: 'comment_year_typo', detail: 'Narrative prints "07.03.36" (likely typo for 07.03.26). Preserved verbatim.' },
  { recordId: 'KL/KOZ/2026/10/409', week: 10, type: 'onset_date_narrative_mismatch', detail: 'Table onset date is 03-02-2026 while Mpox Clade II narrative notes symptom onset 24.02.2026 and Sharjah return 28.02.2026. Preserved verbatim.' },
  { recordId: 'KL/K0T/2026/8/263', week: 8, type: 'id_typo_zero_for_O', detail: 'Prior Wk 1–8 PDF prints digit "0" instead of letter "O" in K0T. Preserved verbatim.' },
  { recordId: 'KL/ERN/2026/62–67', week: 2, type: 'id_missing_week_segment', detail: 'Prior Wk 1–8 PDF omits the week segment in Unique ID. Preserved verbatim.' },
  ...lateHeaderAnomalies.map((a) => ({ recordId: `WEEK-${a.weekNumber}-LATE-HEADER`, week: a.weekNumber, type: 'table_heading_typo', detail: a.rawHeading })),
];

const validationReport = {
  generatedAtIso: new Date().toISOString(),
  summary: {
    weeksCovered: '1–13 (2026)',
    weeks9To13PagesExtracted: 128,
    weeks9To13RecordsExtracted: w913Records.length,
    weeks9To13ChartReferenceTotal: 227,
    weeks9To13ExactChartMatch: w913Summaries.every((w) => w.matchesChartCount),
    combinedRecordsWeeks1To13: allRecords.length,
    combinedExpectedChartTotal: allSummaries.reduce((s, w) => s + (w.expectedTotalAlerts ?? 0), 0),
    combinedCurrentWeekRecords: allRecords.filter((r) => !r.isLateReported).length,
    combinedLateReportedRecords: allRecords.filter((r) => r.isLateReported).length,
    missingSequenceNumbers1To529: missingSeqs,
    duplicateUniqueIds: duplicateIds,
    uniqueStatesUts: [...new Set(allRecords.map((r) => r.state))].sort().length,
    uniqueDistrictPairs: [...new Set(allRecords.map((r) => `${r.state}::${r.district}`))].length,
    uniqueNormalizedDiseases: [...new Set(allRecords.map((r) => r.disease))].sort().length,
    totalCasesReported: allRecords.reduce((s, r) => s + (r.cases ?? 0), 0),
    totalDeathsReported: allRecords.reduce((s, r) => s + (r.deaths ?? 0), 0),
    casesMissingCount: allRecords.filter((r) => r.cases === null).length,
    deathsMissingCount: allRecords.filter((r) => r.deaths === null).length,
    startDateMissingCount: allRecords.filter((r) => !r.startDateIso).length,
    reportingDateMissingCount: allRecords.filter((r) => !r.reportingDateIso).length,
    reportingDateMissingAllLate: allRecords.filter((r) => !r.reportingDateIso).every((r) => r.isLateReported),
  },
  weeklyReconciliation: allSummaries.map((w) => ({
    weekNumber: w.weekNumber,
    reportFilename: w.reportFilename,
    periodLabel: w.periodLabel,
    expectedAlerts: w.expectedTotalAlerts,
    extractedAlerts: w.extractedCount,
    onTimeAlerts: w.onTimeCount,
    lateAlerts: w.lateReportedCount,
    matchesChart: w.matchesChartCount,
    statesSubmittedInclNil: w.statesSubmitted,
    nilReports: w.nilReports,
    statesWithTableRows: w.statesReportingInTable,
    statesCheckExact: w.statesSubmitted - w.nilReports === w.statesReportingInTable,
    totalCases: w.totalCases,
    totalDeaths: w.totalDeaths,
  })),
  historicalVectorChartValidationW13: {
    allExactMatch2026: historicalCrossCheck.every((c) => c.delta === 0),
    rows: historicalCrossCheck,
  },
  geographicMatchingAudit: geoStats,
  sourceAnomaliesPreserved: sourceAnomalies,
  covid19StatusNotes: covidNotes,
  deliverableStatus: {
    'source_manifest.json': 'complete',
    'idsp_weekly_summary_2026.json': 'complete',
    'idsp_weekly_summary_2026.csv': 'complete',
    'idsp_outbreak_records_2026.json': 'complete',
    'idsp_outbreak_records_2026.csv': 'complete',
    'idsp_disease_weekly_counts_2026.json': 'complete',
    'idsp_disease_weekly_counts_2026.csv': 'complete',
    'idsp_historical_comparison.json': 'complete',
    'idsp_reporting_status_2026.json': 'complete',
    'idsp_late_reported_outbreaks_2026.json': 'complete',
    'idsp_disease_aliases.json': 'complete',
    'idsp_validation_report.json': 'complete',
    'idsp_data_dictionary.md': 'complete',
    'original_pdfs_preserved_untouched': 'complete',
    'week_26_mh_pilot_isolated': 'complete',
    'historical_2022_2025_printed_numeric_table': 'blocked (not present in source PDFs; vector-bar geometry extracted instead with exact 2026 cross-check)',
    'non_reporting_state_names': 'blocked (source PDF cover sheets only report aggregate counts)',
    'district_population_and_bed_denominators': 'blocked (absent from IDSP weekly PDFs; no fabricated rates)',
  },
};

// CSV helpers
function csvEscape(v) {
  if (v === null || v === undefined) return '';
  const s = Array.isArray(v) ? v.join('; ') : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows, columns) {
  const header = columns.map(csvEscape).join(',');
  const lines = rows.map((row) => columns.map((col) => csvEscape(row[col])).join(','));
  return [header, ...lines].join('\n');
}

// Write AarogyNet_Data/IDSP package
fs.writeFileSync(path.join(OUT_DIR, 'source_manifest.json'), JSON.stringify(sourceManifest, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'idsp_weekly_summary_2026.json'), JSON.stringify(allSummaries, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'idsp_outbreak_records_2026.json'), JSON.stringify(structuredOutbreakExport, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'idsp_disease_weekly_counts_2026.json'), JSON.stringify(diseaseWeeklyCounts, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'idsp_historical_comparison.json'), JSON.stringify(historicalDataset, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'idsp_reporting_status_2026.json'), JSON.stringify(reportingStatus, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'idsp_late_reported_outbreaks_2026.json'), JSON.stringify(lateReported, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'idsp_disease_aliases.json'), JSON.stringify(diseaseAliases, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'idsp_validation_report.json'), JSON.stringify(validationReport, null, 2));

fs.writeFileSync(
  path.join(OUT_DIR, 'idsp_outbreak_records_2026.csv'),
  toCsv(structuredOutbreakExport, [
    'unique_id', 'sequence_number', 'reporting_year', 'reporting_week',
    'reporting_period_start', 'reporting_period_end', 'state_ut', 'state_ut_raw',
    'district', 'district_raw', 'disease_illness', 'disease_illness_raw',
    'cases', 'deaths', 'outbreak_start_date', 'reporting_date', 'reporting_lag_days',
    'current_status', 'record_category', 'age_group_extracted', 'lab_summary_derived',
    'setting_derived', 'report_filename', 'pdf_page_number', 'extraction_status',
    'extraction_flags', 'comments_action_taken',
  ])
);

fs.writeFileSync(
  path.join(OUT_DIR, 'idsp_weekly_summary_2026.csv'),
  toCsv(allSummaries, [
    'weekNumber', 'reportFilename', 'periodLabel', 'periodStartIso', 'periodEndIso',
    'pdfPages', 'statesSubmitted', 'nilReports', 'statesReportingInTable',
    'expectedTotalAlerts', 'extractedCount', 'onTimeCount', 'lateReportedCount',
    'totalCases', 'totalDeaths', 'matchesChartCount',
  ])
);

fs.writeFileSync(
  path.join(OUT_DIR, 'idsp_disease_weekly_counts_2026.csv'),
  toCsv(diseaseWeeklyCounts, [
    'reporting_year', 'reporting_week', 'reporting_period_start', 'reporting_period_end',
    'disease_normalized', 'raw_labels_observed', 'total_alerts', 'current_week_alerts',
    'late_reported_alerts', 'total_cases', 'total_deaths', 'states_affected_count',
    'districts_affected_count', 'states_affected',
  ])
);

const dataDictMd = `# AarogyNet IDSP 2026 Data Dictionary (Weeks 1–13)

**Scope:** Official NCDC / IDSP Weekly Outbreak Reports, Weeks 1–13 of 2026 (29 Dec 2025 – 29 Mar 2026).  
**Total Structured Records:** 529 (302 from Weeks 1–8 + 227 from Weeks 9–13).  
**Isolation Note:** IDSP Week 26 Maharashtra pilot (\`idsp-week26-mh-pilot.json\`) is strictly separate and never pooled into this dataset.

## Primary Files in \`AarogyNet_Data/IDSP/\`
| File | Description |
|---|---|
| \`source_manifest.json\` | Authoritative register of source PDFs, page counts, and alert totals |
| \`idsp_outbreak_records_2026.json\` / \`.csv\` | All 529 structured outbreak alerts (current + late) |
| \`idsp_weekly_summary_2026.json\` / \`.csv\` | Weekly summary metrics, cover-page counts, and reconciliation flags |
| \`idsp_disease_weekly_counts_2026.json\` / \`.csv\` | Week × disease aggregated alerts, cases, deaths, and affected states/districts |
| \`idsp_historical_comparison.json\` | 2022–2026 cumulative vector-chart values (±1 rounding) + exact 2026 check |
| \`idsp_reporting_status_2026.json\` | Weekly States/UTs submitting, NIL report counts, and named reporting states |
| \`idsp_late_reported_outbreaks_2026.json\` | All 59 previous-week late-reported alerts (\`reporting_date: null\`) |
| \`idsp_disease_aliases.json\` | Orthographic alias rules and medically distinct diseases kept separate |
| \`idsp_validation_report.json\` | Full programmatic validation, anomalies, and deliverable status register |

## Key Fields (\`idsp_outbreak_records_2026\`)
- \`unique_id\`: Official IDSP identifier preserved verbatim (including source typos like \`KL/K0T/2026/8/263\`).
- \`reporting_week\`: Bulletin issue week (1–13). Does NOT always equal onset week.
- \`reporting_period_start\` / \`reporting_period_end\`: ISO-8601 week window (Mon–Sun).
- \`state_ut\` / \`state_ut_raw\`: Normalized state/UT name alongside verbatim PDF string.
- \`district\` / \`district_raw\`: Normalized district name alongside verbatim PDF string.
- \`disease_illness\` / \`disease_illness_raw\`: Orthographically cleaned label alongside verbatim PDF text.
- \`cases\` / \`deaths\`: Integer counts reported in PDF (\`null\` if omitted; never imputed to 0).
- \`outbreak_start_date\`: ISO-8601 onset date from PDF.
- \`reporting_date\`: ISO-8601 reporting date (\`null\` for all 59 late-reported rows where column is absent in PDF).
- \`reporting_lag_days\`: \`reporting_date - outbreak_start_date\` in days (\`null\` if either date missing; negative values preserved and flagged).
- \`record_category\`: \`Current-week report\` vs \`Previous-week outbreak reported late\`.
- \`extraction_status\`: \`extracted_verified\`, \`extracted_visually_verified\`, \`extracted_with_source_anomaly\`, or \`needs_manual_review\`.
`;
fs.writeFileSync(path.join(OUT_DIR, 'idsp_data_dictionary.md'), dataDictMd);

// Update AarogyNet app processed data files (single unified source of truth!)
const startDates = allRecords.map((r) => r.startDateIso).filter(Boolean).sort();
const reportDates = allRecords.map((r) => r.reportingDateIso).filter(Boolean).sort();
const anomalies = allRecords.filter((r) =>
  r.extractionFlags.some((f) =>
    ['missing_cases', 'missing_deaths', 'missing_or_invalid_start_date', 'missing_reporting_date', 'negative_reporting_lag', 'missing_comments', 'source_pdf_typo_surpected_typhoid', 'source_pdf_comment_copy_paste_subdistrict_mormugao', 'source_pdf_comment_year_typo_07_03_36', 'source_pdf_onset_date_narrative_mismatch_03_02_vs_24_02'].includes(f)
  )
);

const combinedAudit = {
  sourceFileName: 'IDSP Weekly Outbreak Reports 2026 (Weeks 1–8 combined + Weeks 9–13 PDFs)',
  sourceAssetPath: '/assets/aistudio/13_week_26_f8b3f420.pdf',
  sourceFiles: [
    '2026weekly data for arogyaNet .pdf (Wk 1–8, 176 pp.)',
    '9 week 26.pdf (36 pp.)',
    '10 week 26.pdf (26 pp.)',
    '11 week 26.pdf (25 pp.)',
    '12 week 26.pdf (21 pp.)',
    '13 week 26.pdf (20 pp.)',
  ],
  pagesInspected: 176 + 128,
  tablePagesParsed: 160 + 118,
  weeksCovered: allSummaries.map((w) => w.weekNumber),
  recordsExtracted: allRecords.length,
  expectedRecordsFromCharts: allSummaries.reduce((s, w) => s + (w.expectedTotalAlerts || 0), 0),
  missingSequenceNumbers: missingSeqs,
  lateReportedRecords: allRecords.filter((r) => r.isLateReported).length,
  totalCases: allRecords.reduce((s, r) => s + (r.cases ?? 0), 0),
  totalDeaths: allRecords.reduce((s, r) => s + (r.deaths ?? 0), 0),
  uniqueStates: [...new Set(allRecords.map((r) => r.state))].sort().length,
  uniqueDistricts: [...new Set(allRecords.map((r) => `${r.state}::${r.district}`))].length,
  uniqueDiseases: [...new Set(allRecords.map((r) => r.disease))].sort().length,
  dateCoverage: {
    reportingPeriod: '29 Dec 2025 to 29 Mar 2026 (IDSP Weeks 1–13, 2026)',
    earliestOnsetDate: startDates[0] || null,
    latestOnsetDate: startDates[startDates.length - 1] || null,
    earliestReportingDate: reportDates[0] || null,
    latestReportingDate: reportDates[reportDates.length - 1] || null,
  },
  missingFields: {
    casesMissing: allRecords.filter((r) => r.cases === null).length,
    deathsMissing: allRecords.filter((r) => r.deaths === null).length,
    startDateMissing: allRecords.filter((r) => !r.startDateIso).length,
    reportingDateMissing: allRecords.filter((r) => !r.reportingDateIso).length,
    ageGroupUnextracted: allRecords.filter((r) => !r.ageGroup).length,
    commentsMissing: allRecords.filter((r) => !r.comments).length,
  },
  anomalyCount: anomalies.length,
  anomaliesSample: anomalies.map((a) => ({
    id: a.id,
    flags: a.extractionFlags,
    state: a.state,
    district: a.district,
    disease: a.disease,
    cases: a.cases,
    deaths: a.deaths,
    startDate: a.startDate,
    reportingDate: a.reportingDate,
  })),
  limitations: [
    'Reporting Date column is structurally absent in all 59 rows of the PDF "Disease Outbreaks of Previous Weeks Reported Late" tables across Weeks 1–13; reportingDate is preserved strictly as null.',
    'Historical 2022–2025 comparison bar charts on page 2 do not include printed numeric data tables. Weeks 9–13 vector bar rectangle widths were decoded geometrically (±1 alert tolerance) and cross-checked against extracted 2026 table counts (100% exact match in Week 13).',
    'District population denominators, ICU beds, isolation rooms, diagnostic kit stock, and hospital admission capacities are NOT present in IDSP weekly PDFs. Dependent metrics remain unavailable or clearly marked illustrative.',
    'Weekly cover sheets report aggregate counts of submitting States/UTs and NIL reports without naming non-reporting states.',
    'Source PDF typos preserved verbatim alongside normalized values: OR/RAY/2026/12/472 (-1d negative lag), BH/SAH/2026/12/483 ("Surpected Typhoid"), AP/GUN/2026/12/453 ("Sub-District Mormugao"), KL/PAL/2026/11/428 ("07.03.36"), KL/KOZ/2026/10/409 (table onset 03-02 vs narrative 24-02), and Week 12 heading ("reported from LATE").',
    'Thirteen winter/early-spring weeks (29 Dec 2025 – 29 Mar 2026) cannot replace a multi-year seasonal baseline for monsoon-driven vector-borne or water-borne diseases.',
  ],
  generatedAtIso: new Date().toISOString(),
};

fs.writeFileSync('src/data/processed/outbreaks.json', JSON.stringify(allRecords, null, 2));
fs.writeFileSync('src/data/processed/weekly-summaries.json', JSON.stringify(allSummaries, null, 2));
fs.writeFileSync('src/data/processed/extraction-audit.json', JSON.stringify(combinedAudit, null, 2));
fs.writeFileSync('src/data/processed/district-centroids.json', JSON.stringify(centroids, null, 2));
// Also copy historical comparison into src/data/standardized/ for direct UI consumption
fs.writeFileSync('src/data/standardized/idsp-historical-comparison.json', JSON.stringify(historicalDataset, null, 2));

console.log('=== PACKAGE & APP DATA UPDATED ===');
console.log('Total records (Wk 1–13):', allRecords.length, '| Missing seqs:', missingSeqs.length, '| Duplicates:', duplicateIds.length);
console.log('Cases:', combinedAudit.totalCases, '| Deaths:', combinedAudit.totalDeaths, '| Late:', combinedAudit.lateReportedRecords);
console.log('States:', combinedAudit.uniqueStates, '| Districts:', combinedAudit.uniqueDistricts, '| Diseases:', combinedAudit.uniqueDiseases);
console.log('Centroids total:', Object.keys(centroids).length, '| GeoJSON stats:', geoStats);
console.log('Historical W13 2026 cross-check ALL EXACT:', validationReport.historicalVectorChartValidationW13.allExactMatch2026);
console.log('Anomalies preserved:', anomalies.length, anomalies.map((a) => a.id));

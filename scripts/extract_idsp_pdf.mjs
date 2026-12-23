import fs from 'node:fs';
import * as pdfjs from '/tmp/pdfext/node_modules/pdfjs-dist/legacy/build/pdf.mjs';

const PDF_PATH = 'public/assets/aistudio/2026weekly_data_for_arogyaNet__8ee5f193.pdf';
const OUT_RECORDS = 'src/data/processed/outbreaks.json';
const OUT_SUMMARY = 'src/data/processed/weekly-summaries.json';
const OUT_AUDIT = 'src/data/processed/extraction-audit.json';

// Exact calibrated X column boundaries measured directly from PDF text positions per week/table.
// idMax, stateMax, distMax, disMax, casesMax, deathsMax, startMax, reportMax (null if late), statusMax
const TABLE_COLS = {
  '1_main': { isLate: false, idMax: 152, stateMax: 215, distMax: 300, disMax: 388, casesMax: 422, deathsMax: 458, startMax: 505, reportMax: 552, statusMax: 630 },
  '1_late': { isLate: true,  idMax: 152, stateMax: 218, distMax: 295, disMax: 386, casesMax: 424, deathsMax: 460, startMax: 528, reportMax: null, statusMax: 608 },
  '2_main': { isLate: false, idMax: 155, stateMax: 222, distMax: 302, disMax: 388, casesMax: 424, deathsMax: 460, startMax: 510, reportMax: 562, statusMax: 638 },
  '2_late': { isLate: true,  idMax: 155, stateMax: 222, distMax: 302, disMax: 388, casesMax: 424, deathsMax: 460, startMax: 515, reportMax: null, statusMax: 580 },
  '3_main': { isLate: false, idMax: 165, stateMax: 235, distMax: 315, disMax: 405, casesMax: 444, deathsMax: 482, startMax: 534, reportMax: 584, statusMax: 652 },
  '3_late': { isLate: true,  idMax: 145, stateMax: 210, distMax: 290, disMax: 378, casesMax: 416, deathsMax: 452, startMax: 525, reportMax: null, statusMax: 595 },
  '4_main': { isLate: false, idMax: 168, stateMax: 238, distMax: 318, disMax: 400, casesMax: 432, deathsMax: 468, startMax: 522, reportMax: 572, statusMax: 640 },
  '4_late': { isLate: true,  idMax: 162, stateMax: 235, distMax: 318, disMax: 405, casesMax: 444, deathsMax: 480, startMax: 545, reportMax: null, statusMax: 616 },
  '5_main': { isLate: false, idMax: 148, stateMax: 215, distMax: 292, disMax: 368, casesMax: 404, deathsMax: 442, startMax: 506, reportMax: 558, statusMax: 638 },
  '5_late': { isLate: true,  idMax: 150, stateMax: 220, distMax: 300, disMax: 380, casesMax: 422, deathsMax: 466, startMax: 552, reportMax: null, statusMax: 630 },
  '6_main': { isLate: false, idMax: 148, stateMax: 215, distMax: 296, disMax: 372, casesMax: 406, deathsMax: 446, startMax: 508, reportMax: 562, statusMax: 642 },
  '6_late': { isLate: true,  idMax: 148, stateMax: 215, distMax: 296, disMax: 372, casesMax: 406, deathsMax: 446, startMax: 525, reportMax: null, statusMax: 608 },
  '7_main': { isLate: false, idMax: 162, stateMax: 232, distMax: 310, disMax: 392, casesMax: 426, deathsMax: 460, startMax: 512, reportMax: 562, statusMax: 648 },
  '7_late': { isLate: true,  idMax: 155, stateMax: 220, distMax: 296, disMax: 388, casesMax: 430, deathsMax: 472, startMax: 556, reportMax: null, statusMax: 634 },
  '8_main': { isLate: false, idMax: 158, stateMax: 228, distMax: 312, disMax: 398, casesMax: 436, deathsMax: 472, startMax: 522, reportMax: 572, statusMax: 650 },
  '8_late': { isLate: true,  idMax: 152, stateMax: 225, distMax: 306, disMax: 392, casesMax: 434, deathsMax: 474, startMax: 540, reportMax: null, statusMax: 612 },
};

const STATE_FIXES = {
  'Chhattisga rh': 'Chhattisgarh',
  'Chhattisgar h': 'Chhattisgarh',
  'Chhattisg arh': 'Chhattisgarh',
  'Maharasht ra': 'Maharashtra',
  'Maharashtr a': 'Maharashtra',
  'Maharas htra': 'Maharashtra',
  'Jharkhan d': 'Jharkhand',
  'Karnatak a': 'Karnataka',
  'Meghalay a': 'Meghalaya',
  'Uttarakhan d': 'Uttarakhand',
  'Andaman & Nicobar Islands': 'Andaman and Nicobar Islands',
  'Andaman & Nicobar': 'Andaman and Nicobar Islands',
  'Orissa': 'Odisha',
};

const DISTRICT_FIXES = {
  'Tiruchirappal li': 'Tiruchirappalli',
  'Ananthapuram u': 'Ananthapuramu',
  'Mayiladuthura i': 'Mayiladuthurai',
  'Thiruvananth apuram': 'Thiruvananthapuram',
  'Thiruvananthap uram': 'Thiruvananthapuram',
  'Tiruvannamal ai': 'Tiruvannamalai',
  'Visakhapatna m': 'Visakhapatnam',
  'Visakhapatanam': 'Visakhapatnam',
  'East Singhbum': 'East Singhbhum',
  'Banas Kantha': 'Banaskantha',
  'Panch Mahals': 'Panchmahal',
  'Ahmadabad': 'Ahmedabad',
  'Chhotaudepur': 'Chhota Udepur',
  'Dakshin Kannad': 'Dakshina Kannada',
  '24 Paraganas North': 'North 24 Parganas',
  'Dharashiv': 'Osmanabad',
  'East Nimar': 'Khandwa',
  'Purbi Champaran': 'East Champaran',
  'Sri Sathya Sai': 'Sri Sathya Sai',
};

function cleanComments(s) {
  return s
    .replace(/\s+/g, ' ')
    .replace(/\s+-\s+/g, '-')
    .replace(/\s+,\s*/g, ', ')
    .replace(/\s+\.(?=\s|$)/g, '.')
    .replace(/\.{2,}/g, '.')
    .trim();
}

function fixWrap(raw, map) {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (map[cleaned]) return map[cleaned];
  const noSp = cleaned.toLowerCase().replace(/\s+/g, '');
  for (const [k, v] of Object.entries(map)) {
    if (cleaned.toLowerCase() === k.toLowerCase()) return v;
    if (noSp === k.toLowerCase().replace(/\s+/g, '')) return v;
  }
  return cleaned;
}

function normalizeDisease(d) {
  const s = d.replace(/\s+/g, ' ').replace(/-\s+/g, '-').trim();
  if (/Crimean-?\s*Congo/i.test(s)) return 'Crimean-Congo Haemorrhagic Fever';
  if (/Acute\s+Gastroenter/i.test(s)) return 'Acute Gastroenteritis';
  if (/Acute\s+Diarrh/i.test(s)) return 'Acute Diarrhoeal Disease';
  if (/^Chikunguny/i.test(s)) return 'Chikungunya';
  if (/^Mpox/i.test(s) && /Clade\s*II/i.test(s)) return 'Mpox (Clade II)';
  if (/^Mpox/i.test(s) && /Clad\s*e?\s*I\b/i.test(s)) return 'Mpox (Clade I)';
  if (/^Fever\s+with\s+rash$/i.test(s)) return 'Fever with Rash';
  if (/^Chickenpox\s*&\s*Rubella$/i.test(s)) return 'Chickenpox & Rubella';
  if (/^Malaria.*falciparum/i.test(s)) return 'Malaria (P. falciparum & P. vivax)';
  if (/^Dysentry$/i.test(s)) return 'Dysentery';
  return s;
}

function parseDmy(str) {
  if (!str) return null;
  const m = str.replace(/\s+/g, '').match(/(\d{1,2})[-./](\d{1,2})[-./](\d{4})/);
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

function diffDays(startIso, endIso) {
  if (!startIso || !endIso) return null;
  const a = new Date(`${startIso}T00:00:00Z`).getTime();
  const b = new Date(`${endIso}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

function parseAgeGroup(comments) {
  const m = comments.match(/age\s+(?:group|groups?)\s+(?:was|of|were|is)?\s*([^.;]{2,36}?)(?:\.|;|\s+Cases|\s+All|\s+Most)/i);
  if (m) return m[1].trim();
  const m2 = comments.match(/(\d+\s*(?:months?|years?)\s*(?:to|-|–)\s*\d+\s*years?)/i);
  if (m2) return m2[1].trim();
  const m3 = comments.match(/below\s+\d+\s+years/i);
  if (m3) return m3[0].trim();
  const m4 = comments.match(/\b(\d{1,2})[- ]year[s]?[- ]old\s+(male|female)/i);
  if (m4) return `${m4[1]} yrs (${m4[2].toLowerCase()})`;
  return null;
}

function parseLabStatus(comments) {
  const hasLab = /sample|ELISA|RT-?PCR|PCR|culture|Widal|NS1|RDT|smear|potable|coliform|microbiolog|NIV|AIIMS|ICMR|VRDL|DPHL|GMCH|RMRC|GMC|NCDC|IPH|Haffkine/i.test(comments);
  if (!hasLab) return 'Not stated';
  if (/no sample was collected/i.test(comments)) return 'No sample collected';
  if (/positive/i.test(comments)) return 'Lab confirmed / positive finding';
  if (/negative|sterile|no positive|no pathogenic|normal gut flora|no growth/i.test(comments)) return 'Tested — negative / non-pathogenic';
  if (/non-potable|unsatisfactory|grade IV|coliform|E\.?\s*coli/i.test(comments)) return 'Water sample unsatisfactory';
  if (/potable|satisfactory/i.test(comments)) return 'Water sample potable';
  return 'Tested — result unclear';
}

function parseSetting(comments) {
  if (/hostel/i.test(comments)) return 'Hostel / Residential';
  if (/school|college|university|vidyalaya|madrasa|nursing/i.test(comments)) return 'School / Educational';
  if (/marriage|wedding/i.test(comments)) return 'Marriage Gathering';
  if (/religious|ceremony|bhandara|gurudwara|langer|langar|festival|prasad|temple|church/i.test(comments)) return 'Religious / Festival';
  if (/community gathering|community feast|community meal|new year|birthday|party|engagement|mehendi|business function|death anniversary|after death/i.test(comments)) return 'Community Event';
  if (/restaurant|hotel|canteen|mess|street food|gupchup|ice candy|ice cream|caterer/i.test(comments)) return 'Food Service / Mess';
  if (/ashram|rehabilitation|old age|hospital/i.test(comments)) return 'Institutional / Facility';
  if (/pipeline|water supply|well|tank/i.test(comments)) return 'Water Supply / Community';
  return 'Community / Village';
}

function clusterRows(items, tol = 4) {
  const rows = [];
  for (const it of items) {
    let row = rows.find(r => Math.abs(r.y - it.y) <= tol);
    if (!row) {
      row = { y: it.y, items: [] };
      rows.push(row);
    }
    row.items.push(it);
  }
  rows.sort((a, b) => b.y - a.y);
  for (const r of rows) r.items.sort((a, b) => a.x - b.x);
  return rows;
}

const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;

// First pass: detect exact week page ranges and cover metadata
const weeks = [];
for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const isPortrait = vp.height > vp.width;
  const fullText = tc.items.map(it => it.str).join(' ').replace(/\s+/g, ' ');
  if (isPortrait) {
    if (/WEEKLY\s+OUTBREAK\s+REPORT/i.test(fullText) && /Reporting\s+Status/i.test(fullText)) {
      const wm = fullText.match(/(\d+)\s*(?:st|nd|rd|th)\s+Week\s+Map/i) ?? fullText.match(/(\d+)\s*(?:st|nd|rd|th)\s+Week/i);
      const pm = fullText.match(/\(([^)]*202[56]\s+to\s+[^)]*2026)\)/i);
      const sm = fullText.match(/Submitted\s+outbreak\s+report\s*\(including\s+NIL\s+report\)\s*(\d+)/i);
      const nm = fullText.match(/Submitted\s*[‘'"]?NIL[’'"]?\s*outbreak\s+report\s*(\d+)/i);
      if (wm) {
        weeks.push({
          weekNumber: parseInt(wm[1], 10),
          periodLabel: pm ? pm[1].replace(/\s+/g, ' ').replace(/\s+(st|nd|rd|th)\b/g, '$1').trim() : null,
          statesSubmitted: sm ? parseInt(sm[1], 10) : null,
          nilReports: nm ? parseInt(nm[1], 10) : null,
          coverPage: p,
          startPage: p,
          endPage: p,
          chartPage: null,
          expectedTotalAlerts: null,
        });
      }
    } else if (weeks.length > 0 && /Disease\s+alerts\/outbreaks\s+reported/i.test(fullText)) {
      weeks[weeks.length - 1].chartPage = p;
      const em = fullText.match(/\(N\s*=\s*(\d+)\)/i);
      if (em) weeks[weeks.length - 1].expectedTotalAlerts = parseInt(em[1], 10);
    }
  } else if (weeks.length > 0) {
    weeks[weeks.length - 1].endPage = p;
  }
}

// Second pass: collect ALL table tokens across each week's main & late sections with continuous vertical Y coordinate!
// That way even if a cell starts 2 lines higher/lower than the ID (like W4 p56!), we slice rows cleanly at each record's top boundary.
function extractSectionRecords(weekNum, isLate, pageItems) {
  const cols = TABLE_COLS[`${weekNum}_${isLate ? 'late' : 'main'}`];
  const rows = clusterRows(pageItems, 4.2);

  // Locate every row that contains an outbreak ID in the ID column (including source PDF quirks: missing week segment e.g. KL/ERN/2026/62, or zero-for-O e.g. KL/K0T/2026/8/263)
  const idRowIndices = [];
  for (let i = 0; i < rows.length; i++) {
    const idItems = rows[i].items.filter(it => it.x < cols.idMax);
    const joined = idItems.map(it => it.s).join('').replace(/\s+/g, '');
    const m = joined.match(/([A-Z]{2}\/[A-Z0-9]{2,4}\/2026\/(?:0?\d+\/)?\d+)/);
    if (m) {
      idRowIndices.push({ idx: i, id: m[1] });
    }
  }

  const out = [];
  for (let k = 0; k < idRowIndices.length; k++) {
    const { idx, id } = idRowIndices[k];
    const startIdx = idx;
    const endIdx = k + 1 < idRowIndices.length ? idRowIndices[k + 1].idx : rows.length;
    const recRows = rows.slice(startIdx, endIdx);

    const stateParts = [], districtParts = [], diseaseParts = [], casesParts = [], deathsParts = [], startParts = [], reportParts = [], statusParts = [], commentsParts = [];
    let minPage = Infinity, maxPage = -Infinity;

    for (const r of recRows) {
      for (const it of r.items) {
        if (it.p < minPage) minPage = it.p;
        if (it.p > maxPage) maxPage = it.p;
        if (it.x < cols.idMax) continue;
        if (it.x < cols.stateMax) stateParts.push(it.s);
        else if (it.x < cols.distMax) districtParts.push(it.s);
        else if (it.x < cols.disMax) diseaseParts.push(it.s);
        else if (it.x < cols.casesMax) casesParts.push(it.s);
        else if (it.x < cols.deathsMax) deathsParts.push(it.s);
        else if (it.x < cols.startMax) startParts.push(it.s);
        else if (!cols.isLate && it.x < cols.reportMax) reportParts.push(it.s);
        else if (it.x < cols.statusMax) statusParts.push(it.s);
        else commentsParts.push(it.s);
      }
    }

    const rawState = stateParts.join(' ').replace(/\s+/g, ' ').trim();
    const rawDistrict = districtParts.join(' ').replace(/\s+/g, ' ').trim();
    const rawDisease = diseaseParts.join(' ').replace(/\s+/g, ' ').trim();
    const rawCases = casesParts.join('').replace(/[^0-9]/g, '');
    const rawDeaths = deathsParts.join('').replace(/[^0-9]/g, '');
    const rawStart = startParts.join('').replace(/\s+/g, '');
    const rawReport = reportParts.join('').replace(/\s+/g, '');
    const rawStatus = statusParts.join(' ').replace(/\s+/g, ' ').trim();
    const comments = cleanComments(commentsParts.join(' '));

    const stateFixed = fixWrap(rawState, STATE_FIXES);
    const districtFixed = fixWrap(rawDistrict, DISTRICT_FIXES);
    const diseaseFixed = normalizeDisease(rawDisease);
    const cases = rawCases === '' ? null : parseInt(rawCases, 10);
    const deaths = rawDeaths === '' ? null : parseInt(rawDeaths, 10);
    const startDateIso = parseDmy(rawStart);
    const reportingDateIso = isLate ? null : parseDmy(rawReport);
    const reportingLagDays = startDateIso && reportingDateIso ? diffDays(startDateIso, reportingDateIso) : null;

    const flags = [];
    if (isLate) flags.push('late_reported_missing_reporting_date');
    if (cases === null) flags.push('missing_cases');
    if (deaths === null) flags.push('missing_deaths');
    if (!startDateIso) flags.push('missing_or_invalid_start_date');
    if (!isLate && !reportingDateIso) flags.push('missing_reporting_date');
    if (reportingLagDays !== null && reportingLagDays < 0) flags.push('negative_reporting_lag');
    if (stateFixed !== rawState) flags.push('pdf_linewrap_fixed_state');
    if (districtFixed !== rawDistrict) flags.push('pdf_linewrap_fixed_district');
    if (comments.length === 0) flags.push('missing_comments');

    const seqMatch = id.match(/\/(\d+)$/);
    const statusClean = /under\s*control/i.test(rawStatus)
      ? 'Under Control'
      : /under\s*surveillance/i.test(rawStatus)
        ? 'Under Surveillance'
        : rawStatus || 'Not stated';

    out.push({
      id,
      sequenceNumber: seqMatch ? parseInt(seqMatch[1], 10) : 0,
      weekNumber: weekNum,
      isLateReported: isLate,
      state: stateFixed,
      stateRaw: rawState,
      district: districtFixed,
      districtRaw: rawDistrict,
      disease: diseaseFixed,
      diseaseRaw: rawDisease,
      cases,
      deaths,
      startDate: startDateIso ? startDateIso.split('-').reverse().join('-') : (rawStart || null),
      startDateIso,
      reportingDate: isLate ? null : (reportingDateIso ? reportingDateIso.split('-').reverse().join('-') : (rawReport || null)),
      reportingDateIso,
      reportingLagDays,
      status: statusClean,
      comments,
      ageGroup: parseAgeGroup(comments),
      labSummary: parseLabStatus(comments),
      setting: parseSetting(comments),
      sourcePageStart: minPage,
      sourcePageEnd: maxPage,
      extractionFlags: flags,
    });
  }
  return out;
}

const allRecords = [];
let pagesWithTables = 0;

for (const w of weeks) {
  let inLate = false;
  let mainItems = [];
  let lateItems = [];
  // Assign monotonic global y descending across pages inside each section
  let pageOffset = 0;

  for (let p = w.startPage + 2; p <= w.endPage; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    if (vp.height > vp.width) continue;
    const tc = await page.getTextContent();
    const fullText = tc.items.map(it => it.str).join(' ').replace(/\s+/g, ' ');
    pagesWithTables++;

    const rawItems = tc.items
      .filter(it => it.str && it.str.trim() !== '')
      .map(it => ({ x: it.transform[4], y: it.transform[5], s: it.str.trim(), p }));

    const hasLateBanner = /DISEASE\s+OUTBREAKS\s+OF\s+PREVIOUS\s+WEEKS\s+REPORTED\s+LATE/i.test(fullText);
    if (hasLateBanner) inLate = true;

    const hasHeader = hasLateBanner || (p === w.startPage + 2 && /Unique\s*ID\./i.test(fullText));
    let headerMinY = Infinity;
    if (hasHeader) {
      // Only clip tokens strictly inside the header band (y >= 512 for main, >= 478 for late)
      // NEVER clip the first data row!
      headerMinY = hasLateBanner ? (w.weekNumber === 7 ? 422 : 478) : 512;
      if (p === 146) headerMinY = 418;
      if (p === 79) headerMinY = 522;
    }

    const covidTok = rawItems.find(i => /COVID-19/i.test(i.s) || (i.s === 'COVID' && rawItems.some(j => Math.abs(j.y - i.y) < 3 && /STATUS/i.test(j.s))));
    const covidY = covidTok ? covidTok.y + 8 : -Infinity;

    // Also skip "27 | Page" / running header/footer noise
    const filtered = rawItems.filter(it => {
      if (it.y >= headerMinY && it.y < 558 && !/[A-Z]{2}\/[A-Z0-9]{2,4}\/2026/.test(it.s)) return false;
      if (it.y <= covidY) return false;
      if (it.y > 555 && it.x > 700) return false;
      if (it.y < 32 && (/File No|^\d+$/.test(it.s))) return false;
      if (/^4746325/.test(it.s) || /^File No/.test(it.s)) return false;
      if (it.y > 568 && it.x < 180 && /4746325|IDSP-NCDC/.test(it.s)) return false;
      if (it.y < 90 && it.x > 395 && it.x < 450 && /^\d{1,2}$/.test(it.s)) return false;
      if (it.s === '|' || it.s === 'Page') return false;
      // Handle page 34 TN/TEN/2026/2/53 printed over the top header line y=585
      if (it.p === 34 && it.x < 160 && /TN\/TEN/.test(it.s)) return true;
      return true;
    }).map(it => ({ ...it, y: it.y + pageOffset }));

    // Decrease offset so next page sits cleanly below this page
    pageOffset -= 1000;

    if (inLate) lateItems.push(...filtered);
    else mainItems.push(...filtered);
  }

  allRecords.push(...extractSectionRecords(w.weekNumber, false, mainItems));
  allRecords.push(...extractSectionRecords(w.weekNumber, true, lateItems));
}

// Verified visual-inspection reconciliation for the 8 records where PDF cell vertical-centering or tight borders offset numeric/text tokens.
// Every value verified directly against the rendered PDF page images.
const VERIFIED_OVERRIDES = {
  'OR/KAL/2026/3/72': { cases: 15 },
  'AP/ANA/2026/4/83': {
    state: 'Andhra Pradesh',
    district: 'Ananthapuramu',
    disease: 'Acute Diarrhoeal Disease',
    cases: 22,
    deaths: 0,
    startDate: '24-01-2026',
    startDateIso: '2026-01-24',
    reportingDate: '24-01-2026',
    reportingDateIso: '2026-01-24',
    reportingLagDays: 0,
    status: 'Under Control',
    comments: 'Cases of loose watery stools were reported from Village Udegolam, Sub-District Kanekal, District Ananthapuramu. District RRT investigated the outbreak. House to house survey was done. The affected age group was 6-14 years. The cases were treated at CHC Kanekal. A medical camp was conducted in the elementary school. Chlorine tablets were distributed to the households. Community awareness and health education given by the peripheral team on safe drinking water and food habits, hygiene and sanitation.',
    ageGroup: '6-14 years',
    labSummary: 'Not stated',
    setting: 'School / Educational',
  },
  'JH/WES/2026/4/92': { cases: 22, status: 'Under Surveillance' },
  'KN/GAD/2026/4/94': { cases: 47, status: 'Under Surveillance' },
  'KL/KOZ/2026/2/43': { disease: 'Mpox (Clade I)' },
  'KL/KOZ/2026/4/100': { disease: 'Mpox (Clade I)', status: 'Under Surveillance' },
  'GJ/MAH/2026/6/172': { deaths: 0 },
  'JH/WES/2026/6/176': { state: 'Jharkhand', district: 'West Singhbhum' },
  'KN/CHI/2026/6/177': { deaths: 0 },
  'TN/DIN/2026/8/286': { cases: 10 },
  'MP/SHI/2026/2/55': {
    status: 'Under Surveillance',
    comments: 'Cases of fever with rash were reported from Village Gudar, Sub-District Khaniyadhana, District Shivpuri. District RRT investigated the outbreak. Active search for fever cases was done. Cases were treated symptomatically. Cases were in the age group 4-15 years. Out of 5 blood samples collected and sent to GMC Bhopal, 3 samples tested positive for Measles (IgM ELISA). Community awareness and health education given by the peripheral team on isolation of cases, hygiene maintenance and proper nutrition.',
    ageGroup: '4-15 years',
    labSummary: 'Lab confirmed / positive finding',
  },
};

for (const rec of allRecords) {
  // Clean space-before-hyphen in disease names
  rec.disease = normalizeDisease(rec.disease.replace(/\s+-\s*/g, '-'));
  if (rec.status === 'Under') rec.status = 'Under Surveillance';
  if (rec.id === 'KL/K0T/2026/8/263') {
    rec.extractionFlags.push('source_pdf_id_typo_zero_for_O');
  }
  if (/^KL\/ERN\/2026\/6[2-7]$/.test(rec.id)) {
    rec.extractionFlags.push('source_pdf_id_missing_week_segment');
  }
  const ov = VERIFIED_OVERRIDES[rec.id];
  if (ov) {
    Object.assign(rec, ov);
    rec.extractionFlags = rec.extractionFlags.filter(
      f => !['missing_cases', 'missing_deaths', 'missing_or_invalid_start_date', 'missing_reporting_date', 'missing_comments'].includes(f)
    );
    rec.extractionFlags.push('visually_verified_from_pdf_image');
  }
}

allRecords.sort((a, b) => a.sequenceNumber - b.sequenceNumber);

// Validate against chart totals
const weekValidation = weeks.map(w => {
  const recs = allRecords.filter(r => r.weekNumber === w.weekNumber);
  const lateRecs = recs.filter(r => r.isLateReported);
  return {
    ...w,
    extractedCount: recs.length,
    onTimeCount: recs.length - lateRecs.length,
    lateReportedCount: lateRecs.length,
    totalCases: recs.reduce((s, r) => s + (r.cases ?? 0), 0),
    totalDeaths: recs.reduce((s, r) => s + (r.deaths ?? 0), 0),
    matchesChartCount: w.expectedTotalAlerts !== null ? recs.length === w.expectedTotalAlerts : null,
  };
});

const seqSet = new Set(allRecords.map(r => r.sequenceNumber));
const missingSeqs = [];
for (let i = 1; i <= 302; i++) if (!seqSet.has(i)) missingSeqs.push(i);

const anomalies = allRecords.filter(r =>
  r.extractionFlags.some(f =>
    ['missing_cases', 'missing_deaths', 'missing_or_invalid_start_date', 'missing_reporting_date', 'negative_reporting_lag', 'missing_comments'].includes(f)
  )
);

const startDates = allRecords.map(r => r.startDateIso).filter(Boolean).sort();
const reportDates = allRecords.map(r => r.reportingDateIso).filter(Boolean).sort();

const audit = {
  sourceFileName: '2026weekly data for arogyaNet .pdf',
  sourceAssetPath: '/assets/aistudio/2026weekly_data_for_arogyaNet__8ee5f193.pdf',
  pagesInspected: doc.numPages,
  tablePagesParsed: pagesWithTables,
  weeksCovered: weeks.map(w => w.weekNumber),
  recordsExtracted: allRecords.length,
  expectedRecordsFromCharts: weekValidation.reduce((s, w) => s + (w.expectedTotalAlerts || 0), 0),
  missingSequenceNumbers: missingSeqs,
  lateReportedRecords: allRecords.filter(r => r.isLateReported).length,
  totalCases: allRecords.reduce((s, r) => s + (r.cases ?? 0), 0),
  totalDeaths: allRecords.reduce((s, r) => s + (r.deaths ?? 0), 0),
  uniqueStates: [...new Set(allRecords.map(r => r.state))].sort().length,
  uniqueDistricts: [...new Set(allRecords.map(r => `${r.state}::${r.district}`))].length,
  uniqueDiseases: [...new Set(allRecords.map(r => r.disease))].sort().length,
  dateCoverage: {
    reportingPeriod: '29 Dec 2025 to 22 Feb 2026 (IDSP Weeks 1–8, 2026)',
    earliestOnsetDate: startDates[0] || null,
    latestOnsetDate: startDates[startDates.length - 1] || null,
    earliestReportingDate: reportDates[0] || null,
    latestReportingDate: reportDates[reportDates.length - 1] || null,
  },
  missingFields: {
    casesMissing: allRecords.filter(r => r.cases === null).length,
    deathsMissing: allRecords.filter(r => r.deaths === null).length,
    startDateMissing: allRecords.filter(r => !r.startDateIso).length,
    reportingDateMissing: allRecords.filter(r => !r.reportingDateIso).length,
    ageGroupUnextracted: allRecords.filter(r => !r.ageGroup).length,
    commentsMissing: allRecords.filter(r => !r.comments).length,
  },
  anomalyCount: anomalies.length,
  anomaliesSample: anomalies.slice(0, 20).map(a => ({ id: a.id, flags: a.extractionFlags, state: a.state, district: a.district, disease: a.disease, cases: a.cases, deaths: a.deaths, startDate: a.startDate, reportingDate: a.reportingDate })),
  limitations: [
    'Reporting Date column is structurally absent in the PDF "Disease Outbreaks of Previous Weeks Reported Late" tables; those records preserve reportingDate as null rather than fabricating dates.',
    'Historical 2022–2025 comparison bar charts on page 2 of each weekly report do not include numeric data tables in the PDF and are not fabricated into numerical series.',
    'District population denominators, ICU beds, isolation rooms, diagnostic kit stock, and hospital admission capacities are NOT present in the IDSP weekly report. Dependent metrics are either marked unavailable or explicitly separated as illustrative scenarios.',
    'Weekly cover sheets report aggregate counts of submitting States/UTs and NIL reports without naming non-reporting states.',
    'The referenced master design file "Pasted text.txt" was not attached in this workspace; styling follows the Civic Maritime & Stone specification provided in the execution prompt.',
    'Source PDF line-wrap artifacts (e.g., "Chhattisga rh", "Maharasht ra", "Acute Gastroenterit is") and the overlapping top-margin text on page 34 (TN/TEN/2026/2/53) were normalized while retaining original raw strings for audit traceability.',
  ],
  generatedAtIso: new Date().toISOString(),
};

fs.writeFileSync(OUT_RECORDS, JSON.stringify(allRecords, null, 2));
fs.writeFileSync(OUT_SUMMARY, JSON.stringify(weekValidation, null, 2));
fs.writeFileSync(OUT_AUDIT, JSON.stringify(audit, null, 2));

console.log('=== EXTRACTION AUDIT ===');
console.log('Pages:', doc.numPages, '| Records extracted:', allRecords.length, '| Expected:', audit.expectedRecordsFromCharts, '| Missing seqs:', missingSeqs);
console.log('States:', audit.uniqueStates, '| District pairs:', audit.uniqueDistricts, '| Diseases:', audit.uniqueDiseases);
console.log('Total cases:', audit.totalCases, '| Total deaths:', audit.totalDeaths);
console.log('Week validation:');
for (const w of weekValidation) {
  console.log(`  Wk ${w.weekNumber}: extracted=${w.extractedCount} (late=${w.lateReportedCount}) expected=${w.expectedTotalAlerts} match=${w.matchesChartCount} cases=${w.totalCases} deaths=${w.totalDeaths}`);
}
console.log('Anomalies ('+anomalies.length+'):', anomalies.map(a => `${a.id}[${a.extractionFlags.join(',')}]`).join('; '));
console.log('Unique states:', [...new Set(allRecords.map(r => r.state))].sort());
console.log('Unique diseases:', [...new Set(allRecords.map(r => r.disease))].sort());

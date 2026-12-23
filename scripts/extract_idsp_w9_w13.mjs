import fs from 'node:fs';
import path from 'node:path';
import * as pdfjs from '/tmp/pdfext/node_modules/pdfjs-dist/legacy/build/pdf.mjs';

const PDF_SOURCES = [
  {
    weekNumber: 9,
    reportFilename: '9 week 26.pdf',
    assetPath: 'public/assets/aistudio/9_week_26_a16f2ac1.pdf',
    publicAssetUrl: '/assets/aistudio/9_week_26_a16f2ac1.pdf',
    periodStartIso: '2026-02-23',
    periodEndIso: '2026-03-01',
    periodLabel: '23rd February 2026 to 1st March 2026',
    expectedPages: 36,
    expectedAlerts: 68,
    expectedCurrent: 56,
    expectedLate: 12,
    expectedStatesSubmitted: 21,
    expectedNilReports: 1,
    mainCols: { isLate: false, idMax: 152, stateMax: 228, distMax: 312, disMax: 392, casesMax: 425, deathsMax: 462, startMax: 514, reportMax: 564, statusMax: 640 },
    lateCols: { isLate: true,  idMax: 150, stateMax: 230, distMax: 306, disMax: 390, casesMax: 425, deathsMax: 462, startMax: 528, reportMax: null, statusMax: 600 },
  },
  {
    weekNumber: 10,
    reportFilename: '10 week 26.pdf',
    assetPath: 'public/assets/aistudio/10_week_26_384074ca.pdf',
    publicAssetUrl: '/assets/aistudio/10_week_26_384074ca.pdf',
    periodStartIso: '2026-03-02',
    periodEndIso: '2026-03-08',
    periodLabel: '2nd March 2026 to 8th March 2026',
    expectedPages: 26,
    expectedAlerts: 41,
    expectedCurrent: 37,
    expectedLate: 4,
    expectedStatesSubmitted: 18,
    expectedNilReports: 1,
    mainCols: { isLate: false, idMax: 150, stateMax: 222, distMax: 312, disMax: 378, casesMax: 410, deathsMax: 446, startMax: 512, reportMax: 572, statusMax: 644 },
    lateCols: { isLate: true,  idMax: 150, stateMax: 222, distMax: 304, disMax: 380, casesMax: 422, deathsMax: 462, startMax: 542, reportMax: null, statusMax: 616 },
  },
  {
    weekNumber: 11,
    reportFilename: '11 week 26.pdf',
    assetPath: 'public/assets/aistudio/11_week_26_f618e910.pdf',
    publicAssetUrl: '/assets/aistudio/11_week_26_f618e910.pdf',
    periodStartIso: '2026-03-09',
    periodEndIso: '2026-03-15',
    periodLabel: '9th March 2026 to 15th March 2026',
    expectedPages: 25,
    expectedAlerts: 41,
    expectedCurrent: 38,
    expectedLate: 3,
    expectedStatesSubmitted: 20,
    expectedNilReports: 1,
    mainCols: { isLate: false, idMax: 156, stateMax: 228, distMax: 298, disMax: 372, casesMax: 412, deathsMax: 448, startMax: 514, reportMax: 576, statusMax: 656 },
    lateCols: { isLate: true,  idMax: 150, stateMax: 222, distMax: 306, disMax: 382, casesMax: 420, deathsMax: 462, startMax: 528, reportMax: null, statusMax: 612 },
  },
  {
    weekNumber: 12,
    reportFilename: '12 week 26.pdf',
    assetPath: 'public/assets/aistudio/12_week_26_abf6ead7.pdf',
    publicAssetUrl: '/assets/aistudio/12_week_26_abf6ead7.pdf',
    periodStartIso: '2026-03-16',
    periodEndIso: '2026-03-22',
    periodLabel: '16th March 2026 to 22nd March 2026',
    expectedPages: 21,
    expectedAlerts: 34,
    expectedCurrent: 26,
    expectedLate: 8,
    expectedStatesSubmitted: 16,
    expectedNilReports: 1,
    mainCols: { isLate: false, idMax: 154, stateMax: 222, distMax: 318, disMax: 382, casesMax: 414, deathsMax: 450, startMax: 514, reportMax: 574, statusMax: 652 },
    lateCols: { isLate: true,  idMax: 152, stateMax: 228, distMax: 312, disMax: 382, casesMax: 422, deathsMax: 462, startMax: 536, reportMax: null, statusMax: 604 },
  },
  {
    weekNumber: 13,
    reportFilename: '13 week 26.pdf',
    assetPath: 'public/assets/aistudio/13_week_26_f8b3f420.pdf',
    publicAssetUrl: '/assets/aistudio/13_week_26_f8b3f420.pdf',
    periodStartIso: '2026-03-23',
    periodEndIso: '2026-03-29',
    periodLabel: '23rd March 2026 to 29th March 2026',
    expectedPages: 20,
    expectedAlerts: 43,
    expectedCurrent: 37,
    expectedLate: 6,
    expectedStatesSubmitted: 17,
    expectedNilReports: 1,
    mainCols: { isLate: false, idMax: 138, stateMax: 222, distMax: 296, disMax: 372, casesMax: 406, deathsMax: 442, startMax: 494, reportMax: 546, statusMax: 622 },
    lateCols: { isLate: true,  idMax: 152, stateMax: 230, distMax: 310, disMax: 382, casesMax: 422, deathsMax: 460, startMax: 528, reportMax: null, statusMax: 594 },
  },
];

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
  'The Dadra And Nagar Haveli And Daman And Diu': 'Dadra and Nagar Haveli and Daman and Diu',
};

const DISTRICT_FIXES = {
  'Tiruchirappall i': 'Tiruchirappalli',
  'Tiruchirappal li': 'Tiruchirappalli',
  'Ananthapuram u': 'Ananthapuramu',
  'Mayiladuthura i': 'Mayiladuthurai',
  'Thiruvananthap uram': 'Thiruvananthapuram',
  'Thiruvananth apuram': 'Thiruvananthapuram',
  'Tiruvannamal ai': 'Tiruvannamalai',
  'Visakhapatna m': 'Visakhapatnam',
  'Visakhapatanam': 'Visakhapatnam',
  'Chhatrapati Sambhajinaga r': 'Chhatrapati Sambhajinagar',
  'Surendran agar': 'Surendranagar',
  'Sundargar h': 'Sundargarh',
  'Coimbator e': 'Coimbatore',
  'Shivamogg a': 'Shivamogga',
  'East Singhbum': 'East Singhbhum',
  'Banas Kantha': 'Banaskantha',
  'Panch Mahals': 'Panchmahal',
  'Ahmadabad': 'Ahmedabad',
  'Sabar Kantha': 'Sabarkantha',
  'Chhotaudepur': 'Chhota Udepur',
  'Dakshin Kannad': 'Dakshina Kannada',
  '24 Paraganas North': 'North 24 Parganas',
  '24 Paraganas South': 'South 24 Parganas',
  'Dharashiv': 'Osmanabad',
  'East Nimar': 'Khandwa',
  'Purbi Champaran': 'East Champaran',
  'Ntr': 'NTR',
  'Anugul': 'Angul',
  'Dadra And Nagar Haveli': 'Dadra and Nagar Haveli',
  'Shahid Bhagat Singh Nagar': 'Shaheed Bhagat Singh Nagar',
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
  const s = d.replace(/\s+/g, ' ').replace(/\s*-\s+/g, '-').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
  if (/Crimean-?\s*Congo/i.test(s)) return 'Crimean-Congo Haemorrhagic Fever';
  if (/Acute\s+Gastroenter/i.test(s)) return 'Acute Gastroenteritis';
  if (/Acute\s+Diarrh.*Klebsiella/i.test(s)) return 'Acute Diarrhoeal Disease (Klebsiella)';
  if (/Acute\s+Diarrh/i.test(s)) return 'Acute Diarrhoeal Disease';
  if (/^Chikunguny/i.test(s)) return 'Chikungunya';
  if (/^Mpox/i.test(s) && /Clade\s*II/i.test(s)) return 'Mpox (Clade II)';
  if (/^Mpox/i.test(s) && /Clad\s*e?\s*I\b/i.test(s)) return 'Mpox (Clade I)';
  if (/^Fever\s+with\s+rash$/i.test(s)) return 'Fever with Rash';
  if (/^Chickenpox\s*&\s*Rubella$/i.test(s)) return 'Chickenpox & Rubella';
  if (/^Hepatitis\s*A\s*&\s*E$/i.test(s)) return 'Hepatitis A & E';
  if (/^Malaria.*falciparum/i.test(s)) return 'Malaria (P. falciparum & P. vivax)';
  if (/^Dysentry$/i.test(s)) return 'Dysentery';
  if (/^Surpected\s+Typhoid$/i.test(s)) return 'Suspected Typhoid';
  if (/^Suspected\s+Food\s+Poisoning$/i.test(s)) return 'Suspected Food Poisoning';
  if (/^Food\s+Poisoning$/i.test(s)) return 'Food Poisoning';
  return s;
}

function parseDmy(str) {
  if (!str) return null;
  const m = str.replace(/\s+/g, '').match(/(\d{1,2})[-./](\d{1,2})[-./](\d{4})/);
  if (!m) return null;
  const dd = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const yyyy = parseInt(m[3], 10);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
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
  const hasLab = /sample|ELISA|RT-?PCR|PCR|culture|Widal|TyphiDot|NS1|RDT|smear|potable|coliform|microbiolog|NIV|AIIMS|ICMR|VRDL|DPHL|GMCH|RMRC|GMC|NCDC|IPH|Haffkine|H2S|H₂S|BCID/i.test(comments);
  if (!hasLab) return 'Not stated';
  if (/no samples?\s+(?:was|were)\s+collected/i.test(comments)) return 'No sample collected';
  if (/positive/i.test(comments)) return 'Lab confirmed / positive finding';
  if (/negative|sterile|no positive|no pathogenic|normal gut flora|normal commensal|no growth|normal flora/i.test(comments)) return 'Tested — negative / non-pathogenic';
  if (/non-potable|unsatisfactory|grade IV|coliform|E\.?\s*coli|not safe for potable/i.test(comments)) return 'Water sample unsatisfactory';
  if (/potable|satisfactory|fit for consumption/i.test(comments)) return 'Water sample potable';
  return 'Tested — result unclear';
}

function parseSetting(comments) {
  if (/hostel/i.test(comments)) return 'Hostel / Residential';
  if (/school|college|university|vidyalaya|madrasa|nursing|anganwadi|aiims|vissut/i.test(comments)) return 'School / Educational';
  if (/marriage|wedding/i.test(comments)) return 'Marriage Gathering';
  if (/religious|ceremony|bhandara|gurudwara|langer|langar|festival|prasad|temple|church|jatra|devotional|prayer|mundan|memorial|ashram/i.test(comments)) return 'Religious / Festival';
  if (/community gathering|community feast|community meal|community fare|new year|birthday|party|engagement|mehendi|function|death anniversary|social occasion|family event|family gathering/i.test(comments)) return 'Community Event';
  if (/restaurant|hotel|canteen|mess|street food|bakery|caterer/i.test(comments)) return 'Food Service / Mess';
  if (/rehabilitation|old age|hospital|regimental|construction site/i.test(comments)) return 'Institutional / Facility';
  if (/pipeline|water supply|well|tank/i.test(comments)) return 'Water Supply / Community';
  return 'Community / Village';
}

function clusterRows(items, tol = 4.2) {
  const rows = [];
  for (const it of items) {
    let row = rows.find((r) => Math.abs(r.y - it.y) <= tol);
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

// Parse vector stacked bars from page 2 bottom chart ("Disease wise no of outbreaks reported under IDSP during 2022-2026 till Xth wk")
async function extractHistoricalVectorChart(page, weekNumber, reportFilename) {
  const tc = await page.getTextContent();
  const ops = await page.getOperatorList();
  const names = Object.fromEntries(Object.entries(pdfjs.OPS).map(([k, v]) => [v, k]));

  // Detect gridlines for 0..500: vertical thin strokes inside bottom plot
  const gridXs = [];
  const barsByYear = {};
  const COLOR_YEAR = {
    '#00b0f0': 2022,
    '#ff0000': 2023,
    '#00b050': 2024,
    '#d99694': 2025,
    '#c72390': 2026,
  };

  let curFill = null;
  let curStroke = null;
  for (let i = 0; i < ops.fnArray.length; i++) {
    const n = names[ops.fnArray[i]];
    if (n === 'setFillRGBColor') curFill = String(ops.argsArray[i][0]).toLowerCase();
    if (n === 'setStrokeRGBColor') curStroke = String(ops.argsArray[i][0]).toLowerCase();
    if (n === 'constructPath') {
      const opArr = ops.argsArray[i][1]?.[0];
      const mm = ops.argsArray[i][2];
      if (!opArr || !mm) continue;
      // Check vertical gridlines for x-axis ticks (11 lines spanning 0..500 in bottom chart y ~ 95..280)
      if (mm[1] < 115 && mm[3] > 260 && mm[3] < 320 && mm[2] - mm[0] > 250 && curStroke === '#d9d9d9') {
        for (let k = 0; k < opArr.length; k++) {
          if (opArr[k] === 0 && opArr[k + 3] === 1 && Math.abs(opArr[k + 1] - opArr[k + 4]) < 0.2) {
            const xVal = opArr[k + 1];
            if (!gridXs.some((g) => Math.abs(g - xVal) < 2)) gridXs.push(xVal);
          }
          if (opArr[k] === 0 || opArr[k] === 1) k += 2;
        }
      }
      // Extract rectangular segments for each year color in the bottom plot (y between 85 and 300)
      const yr = COLOR_YEAR[curFill];
      if (yr && mm[1] > 85 && mm[3] < 310) {
        // Parse subpaths ending with closepath (4)
        let k = 0;
        let pts = [];
        while (k < opArr.length) {
          const code = opArr[k];
          if (code === 0) {
            pts = [{ x: opArr[k + 1], y: opArr[k + 2] }];
            k += 3;
          } else if (code === 1) {
            pts.push({ x: opArr[k + 1], y: opArr[k + 2] });
            k += 3;
          } else if (code === 4) {
            if (pts.length >= 4) {
              const xs = pts.map((p) => p.x);
              const ys = pts.map((p) => p.y);
              const xMin = Math.min(...xs), xMax = Math.max(...xs);
              const yMin = Math.min(...ys), yMax = Math.max(...ys);
              const h = yMax - yMin;
              const w = xMax - xMin;
              // Stacked horizontal bars have height ~5..15pt and reside inside x > 220
              if (h >= 3 && h <= 16 && w > 0.1 && xMin > 215) {
                barsByYear[yr] = barsByYear[yr] || [];
                barsByYear[yr].push({
                  xMin,
                  xMax,
                  width: w,
                  yMid: (yMin + yMax) / 2,
                });
              }
            }
            pts = [];
            k += 1;
          } else {
            k += 1;
          }
        }
      }
    }
  }

  // Fallback scale from the leftmost bar edge + ticks (0..500) if #d9d9d9 gridlines weren't grouped
  let xZero = null;
  let xFiveHundred = null;
  const allBarXMin = Object.values(barsByYear).flat().map((b) => b.xMin);
  if (allBarXMin.length > 0 && gridXs.length >= 2) {
    gridXs.sort((a, b) => a - b);
    const minBarX = Math.min(...allBarXMin);
    xZero = minBarX;
    xFiveHundred = gridXs[gridXs.length - 1];
  } else if (gridXs.length >= 2) {
    gridXs.sort((a, b) => a - b);
    xZero = gridXs[0];
    xFiveHundred = gridXs[gridXs.length - 1];
  } else {
    if (allBarXMin.length > 0) xZero = Math.min(...allBarXMin);
    const tick500 = tc.items.find((it) => it.transform[5] < 200 && it.str.trim() === '500');
    const tick0 = tc.items.find((it) => it.transform[5] < 200 && it.str.trim() === '0');
    if (tick0 && tick500 && xZero !== null) {
      xFiveHundred = xZero + (tick500.transform[4] - tick0.transform[4]);
    }
  }

  // Collect disease Y-axis labels on left side (x < 235, y in plot region)
  const labelItems = tc.items
    .filter((it) => it.str.trim().length > 1 && it.transform[4] < 235 && it.transform[5] > 95 && it.transform[5] < 310)
    .filter((it) => !/^Disease$/i.test(it.str.trim()) && !/^\d+$/.test(it.str.trim()))
    .map((it) => ({ s: it.str.trim(), x: it.transform[4], y: it.transform[5] }))
    .sort((a, b) => a.y - b.y);

  // Merge multi-token labels on same baseline (e.g. "Chickenpox&" + "Rubella")
  const diseaseLabels = [];
  for (const li of labelItems) {
    const prev = diseaseLabels[diseaseLabels.length - 1];
    if (prev && Math.abs(prev.y - li.y) < 3.5) {
      prev.s = `${prev.s} ${li.s}`.replace(/\s+/g, ' ').trim();
    } else {
      diseaseLabels.push({ s: li.s, y: li.y });
    }
  }

  const ptsPerUnit = xZero !== null && xFiveHundred !== null && xFiveHundred > xZero ? (xFiveHundred - xZero) / 500 : null;

  // Map every bar segment to nearest disease row using yMid
  const rows = diseaseLabels.map((dl) => {
    const yearCountsRaw = { 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 0 };
    const yearCountsRounded = { 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 0 };
    if (ptsPerUnit) {
      for (const yr of [2022, 2023, 2024, 2025, 2026]) {
        const match = (barsByYear[yr] || []).find((b) => Math.abs(b.yMid - (dl.y + 3.0)) < 7.5);
        if (match) {
          const est = match.width / ptsPerUnit;
          yearCountsRaw[yr] = +est.toFixed(2);
          yearCountsRounded[yr] = Math.round(est);
        }
      }
    }
    return {
      diseaseRaw: dl.s,
      diseaseNormalized: normalizeDisease(dl.s),
      yCoordPdf: +dl.y.toFixed(2),
      countsEstimated: yearCountsRounded,
      countsRawFloat: yearCountsRaw,
      totalEstimated2022To2026: Object.values(yearCountsRounded).reduce((s, v) => s + v, 0),
    };
  });

  // Also grab top chart disease labels + numeric counts directly from page 2 text
  const topTitleItem = tc.items.find((it) => /Disease alerts\/outbreaks reported during this week/i.test(it.str));
  const chartNMatch = tc.items.map((it) => it.str).join(' ').match(/\(N\s*=\s*(\d+)\)/i);
  const topNumbers = tc.items
    .filter((it) => it.transform[5] > 380 && it.transform[5] < 520 && it.transform[4] > 60 && /^\d+$/.test(it.str.trim()))
    .map((it) => ({ n: parseInt(it.str.trim(), 10), x: it.transform[4], y: it.transform[5] }))
    // Ignore Y-axis ticks on left (x < 95 if aligned vertically)
    .filter((it) => it.x > 88)
    .sort((a, b) => a.x - b.x);

  return {
    weekNumber,
    reportFilename,
    chartTitle: `Disease wise no of outbreaks reported under IDSP during 2022-2026 till ${weekNumber}th wk of Every Year`,
    topChartTitlePresent: Boolean(topTitleItem),
    topChartN: chartNMatch ? parseInt(chartNMatch[1], 10) : null,
    topChartNumericLabelsCount: topNumbers.length,
    topChartNumericLabelsSum: topNumbers.reduce((s, x) => s + x.n, 0),
    extractionMethod: 'pdf_vector_bar_geometry',
    numericTableEmbedded: false,
    calibration: {
      xZeroPdf: xZero !== null ? +xZero.toFixed(2) : null,
      x500Pdf: xFiveHundred !== null ? +xFiveHundred.toFixed(2) : null,
      ptsPerAlert: ptsPerUnit !== null ? +ptsPerUnit.toFixed(4) : null,
      estimatedToleranceAlerts: ptsPerUnit !== null ? 1 : null,
      gridLinesDetected: gridXs.length,
    },
    uncertaintyNote:
      'Values are derived geometrically from vector rectangle widths in the PDF stacked-bar chart rather than an embedded numeric table. Individual year segments carry a ±1 alert rounding uncertainty; zero indicates no vector bar segment was drawn for that year.',
    diseasesShown: rows,
  };
}

function extractSectionRecords(src, isLate, pageItems) {
  const cols = isLate ? src.lateCols : src.mainCols;
  const rows = clusterRows(pageItems, 4.2);

  const idRowIndices = [];
  for (let i = 0; i < rows.length; i++) {
    const idItems = rows[i].items.filter((it) => it.x < cols.idMax);
    const joined = idItems.map((it) => it.s).join('').replace(/\s+/g, '');
    const m = joined.match(/([A-Z]{2}\/[A-Z0-9]{2,4}\/2026\/(?:0?\d+\/)?\d+)/);
    if (m) {
      idRowIndices.push({ idx: i, id: m[1] });
    }
  }

  const out = [];
  for (let k = 0; k < idRowIndices.length; k++) {
    const { idx, id } = idRowIndices[k];
    const endIdx = k + 1 < idRowIndices.length ? idRowIndices[k + 1].idx : rows.length;
    const recRows = rows.slice(idx, endIdx);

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
    if (diseaseFixed !== rawDisease) flags.push('disease_label_normalized');
    if (comments.length === 0) flags.push('missing_comments');

    // Source-specific documented typos/discrepancies
    if (id === 'BH/SAH/2026/12/483' && /Surpected/i.test(rawDisease)) {
      flags.push('source_pdf_typo_surpected_typhoid');
    }
    if (id === 'AP/GUN/2026/12/453' && /Mormugao/i.test(comments)) {
      flags.push('source_pdf_comment_copy_paste_subdistrict_mormugao');
    }
    if (id === 'KL/PAL/2026/11/428' && /07\.03\.36/.test(comments)) {
      flags.push('source_pdf_comment_year_typo_07_03_36');
    }
    if (id === 'KL/KOZ/2026/10/409') {
      flags.push('source_pdf_onset_date_narrative_mismatch_03_02_vs_24_02');
    }

    const seqMatch = id.match(/\/(\d+)$/);
    const statusClean = /under\s*control/i.test(rawStatus)
      ? 'Under Control'
      : /under\s*surveillance/i.test(rawStatus)
        ? 'Under Surveillance'
        : rawStatus || 'Not stated';

    out.push({
      id,
      sequenceNumber: seqMatch ? parseInt(seqMatch[1], 10) : 0,
      weekNumber: src.weekNumber,
      isLateReported: isLate,
      recordCategory: isLate ? 'Previous-week outbreak reported late' : 'Current-week report',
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
      reportFilename: src.reportFilename,
      reportingPeriodStart: src.periodStartIso,
      reportingPeriodEnd: src.periodEndIso,
      extractionStatus: flags.some((f) => ['missing_cases', 'missing_deaths', 'missing_or_invalid_start_date', 'missing_reporting_date', 'missing_comments'].includes(f))
        ? 'needs_manual_review'
        : flags.some((f) => ['negative_reporting_lag', 'source_pdf_typo_surpected_typhoid', 'source_pdf_comment_copy_paste_subdistrict_mormugao', 'source_pdf_comment_year_typo_07_03_36', 'source_pdf_onset_date_narrative_mismatch_03_02_vs_24_02'].includes(f))
          ? 'extracted_with_source_anomaly'
          : 'extracted_verified',
      extractionFlags: flags,
    });
  }
  return out;
}

const allNewRecords = [];
const weekSummaries = [];
const historicalCharts = [];
const covidNotes = [];
const lateHeaderAnomalies = [];
let totalPagesParsed = 0;
let totalTablePages = 0;

for (const src of PDF_SOURCES) {
  const buf = new Uint8Array(fs.readFileSync(src.assetPath));
  const doc = await pdfjs.getDocument({ data: buf, verbosity: 0 }).promise;
  totalPagesParsed += doc.numPages;

  // Cover page metadata
  const p1 = await doc.getPage(1);
  const p1Text = (await p1.getTextContent()).items.map((it) => it.str).join(' ').replace(/\s+/g, ' ');
  const sm = p1Text.match(/Submitted\s+outbreak\s+report\s*\(including\s+NIL\s+report\)\s*(\d+)/i);
  const nm = p1Text.match(/Submitted\s*[‘'"]?NIL[’'"]?\s*outbreak\s+report\s*(\d+)/i);
  const statesSubmitted = sm ? parseInt(sm[1], 10) : null;
  const nilReports = nm ? parseInt(nm[1], 10) : null;

  // Page 2 chart extraction
  const p2 = await doc.getPage(2);
  const histChart = await extractHistoricalVectorChart(p2, src.weekNumber, src.reportFilename);
  historicalCharts.push(histChart);

  let inLate = false;
  let mainItems = [];
  let lateItems = [];
  let pageOffset = 0;
  let weekTablePages = 0;

  for (let p = 3; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    if (vp.height > vp.width) continue;
    const tc = await page.getTextContent();
    const fullText = tc.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ');
    weekTablePages++;
    totalTablePages++;

    const rawItems = tc.items
      .filter((it) => it.str && it.str.trim() !== '')
      .map((it) => ({ x: it.transform[4], y: it.transform[5], s: it.str.trim(), p }));

    // Match Week 12 typo "reported from LATE" as well as "REPORTED LATE"
    const hasLateBanner = /DISEASE\s+OUTBREAKS\s+OF\s+PREVIOUS\s+WEEKS\s+(?:REPORTED\s+LATE|reported\s+from\s+LATE)/i.test(fullText);
    if (hasLateBanner) {
      inLate = true;
      if (/reported\s+from\s+LATE/i.test(fullText)) {
        lateHeaderAnomalies.push({
          weekNumber: src.weekNumber,
          reportFilename: src.reportFilename,
          pdfPage: p,
          rawHeading: 'DISEASE OUTBREAKS OF PREVIOUS WEEKS reported from LATE',
          note: 'Source PDF typographical variant of "REPORTED LATE".',
        });
      }
    }

    const hasCovid = /COVID-19\s+STATUS/i.test(fullText);
    if (hasCovid) {
      const idx = fullText.indexOf('COVID-19 STATUS');
      covidNotes.push({
        weekNumber: src.weekNumber,
        reportFilename: src.reportFilename,
        pdfPage: p,
        text: fullText.slice(idx).trim(),
        printedUrlNote: 'Source PDF prints malformed link "https:--www.mohfw.gov.in-" (intended https://www.mohfw.gov.in).',
      });
    }

    const hasHeader = hasLateBanner || (p === 3 && /Unique\s*ID\./i.test(fullText));
    let headerMinY = Infinity;
    if (hasHeader) {
      headerMinY = hasLateBanner ? 472 : 504;
    }

    const covidTok = rawItems.find(
      (i) =>
        /COVID-19/i.test(i.s) ||
        (i.s === 'COVID' && rawItems.some((j) => Math.abs(j.y - i.y) < 4 && /STATUS/i.test(j.s)))
    );
    const covidY = covidTok ? covidTok.y + 12 : -Infinity;

    const filtered = rawItems
      .filter((it) => {
        if (it.y >= headerMinY && it.y < 558 && !/[A-Z]{2}\/[A-Z0-9]{2,4}\/2026/.test(it.s)) return false;
        if (it.y <= covidY) return false;
        if (it.y > 555 && it.x > 700) return false;
        if (it.y < 32 && (/File No|^\d+$/.test(it.s))) return false;
        if (it.s === '|' || it.s === 'Page') return false;
        return true;
      })
      .map((it) => ({ ...it, y: it.y + pageOffset }));

    pageOffset -= 1000;

    if (inLate) lateItems.push(...filtered);
    else mainItems.push(...filtered);
  }

  const mainRecs = extractSectionRecords(src, false, mainItems);
  const lateRecs = extractSectionRecords(src, true, lateItems);
  const weekRecs = [...mainRecs, ...lateRecs];
  allNewRecords.push(...weekRecs);

  weekSummaries.push({
    weekNumber: src.weekNumber,
    reportFilename: src.reportFilename,
    assetPath: src.publicAssetUrl,
    periodLabel: src.periodLabel,
    periodStartIso: src.periodStartIso,
    periodEndIso: src.periodEndIso,
    pdfPages: doc.numPages,
    tablePagesParsed: weekTablePages,
    statesSubmitted,
    nilReports,
    coverPage: 1,
    chartPage: 2,
    expectedTotalAlerts: histChart.topChartN ?? src.expectedAlerts,
    expectedCurrentCount: src.expectedCurrent,
    expectedLateCount: src.expectedLate,
    extractedCount: weekRecs.length,
    onTimeCount: mainRecs.length,
    lateReportedCount: lateRecs.length,
    totalCases: weekRecs.reduce((s, r) => s + (r.cases ?? 0), 0),
    totalDeaths: weekRecs.reduce((s, r) => s + (r.deaths ?? 0), 0),
    matchesChartCount: weekRecs.length === (histChart.topChartN ?? src.expectedAlerts),
    statesReportingInTable: [...new Set(weekRecs.map((r) => r.state))].sort().length,
  });
}

allNewRecords.sort((a, b) => a.sequenceNumber - b.sequenceNumber);

// Print full diagnostics
console.log('=== WEEKS 9–13 EXTRACTION SUMMARY ===');
console.log('Total PDF pages:', totalPagesParsed, '| Table pages:', totalTablePages, '| Records extracted:', allNewRecords.length);
for (const ws of weekSummaries) {
  console.log(
    `Wk ${ws.weekNumber}: pages=${ws.pdfPages} extracted=${ws.extractedCount} (curr=${ws.onTimeCount}, late=${ws.lateReportedCount}) expected=${ws.expectedTotalAlerts} match=${ws.matchesChartCount} statesSubmitted=${ws.statesSubmitted} nil=${ws.nilReports} statesInTable=${ws.statesReportingInTable} cases=${ws.totalCases} deaths=${ws.totalDeaths}`
  );
}

const seqSet = new Set(allNewRecords.map((r) => r.sequenceNumber));
const missingSeqs = [];
for (let i = 303; i <= 529; i++) if (!seqSet.has(i)) missingSeqs.push(i);
console.log('Missing sequences (303–529):', missingSeqs);

const badRecs = allNewRecords.filter((r) =>
  r.extractionFlags.some((f) => ['missing_cases', 'missing_deaths', 'missing_or_invalid_start_date', 'missing_reporting_date', 'missing_comments', 'negative_reporting_lag'].includes(f))
);
console.log('Flagged/missing records (' + badRecs.length + '):');
for (const b of badRecs) {
  console.log(' ', b.id, b.state, '|', b.district, '|', b.disease, '| c=' + b.cases, 'd=' + b.deaths, '| s=' + b.startDateIso, 'r=' + b.reportingDateIso, 'lag=' + b.reportingLagDays, '| flags=' + b.extractionFlags.join(','));
}

// Verify states & districts & diseases
console.log('Unique states (W9-13):', [...new Set(allNewRecords.map((r) => r.state))].sort());
console.log('Unique diseases (W9-13):', [...new Set(allNewRecords.map((r) => r.disease))].sort());
console.log('Disease raw->norm diffs:');
const diffs = new Set();
for (const r of allNewRecords) {
  if (r.diseaseRaw !== r.disease) diffs.add(`${r.diseaseRaw} => ${r.disease}`);
}
console.log([...diffs].sort());

// Verify historical vector chart Week 13 2026 bar estimates vs combined W1–13 counts
const existingW1W8 = JSON.parse(fs.readFileSync('src/data/processed/outbreaks.json', 'utf8'));
const combined = [...existingW1W8, ...allNewRecords];
const w13Hist = historicalCharts.find((c) => c.weekNumber === 13);
console.log('\n=== W13 HISTORICAL VECTOR CHART CHECK (vs W1–13 table counts) ===');
console.log('Calibration:', w13Hist.calibration);
for (const d of w13Hist.diseasesShown) {
  const actual2026 = combined.filter((r) => r.disease === d.diseaseNormalized).length;
  console.log(`  ${d.diseaseNormalized.padEnd(40)} est=${JSON.stringify(d.countsEstimated)}  actual2026=${actual2026}`);
}

// Write intermediate extracted dump for inspection
fs.mkdirSync('/tmp/idsp_w9_13', { recursive: true });
fs.writeFileSync('/tmp/idsp_w9_13/records.json', JSON.stringify(allNewRecords, null, 2));
fs.writeFileSync('/tmp/idsp_w9_13/summaries.json', JSON.stringify(weekSummaries, null, 2));
fs.writeFileSync('/tmp/idsp_w9_13/historical.json', JSON.stringify(historicalCharts, null, 2));
fs.writeFileSync('/tmp/idsp_w9_13/covid_notes.json', JSON.stringify(covidNotes, null, 2));
fs.writeFileSync('/tmp/idsp_w9_13/late_header_anomalies.json', JSON.stringify(lateHeaderAnomalies, null, 2));

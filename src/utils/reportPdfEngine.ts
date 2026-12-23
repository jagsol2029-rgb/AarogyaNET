import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  OKABE_ITO_HEX,
  STATUS_TOKENS,
  getTheme,
  hexToRgb,
  type PresentationTheme,
} from '../theme/designTokens';
import {
  CLAIM_CATEGORY_META,
  type CompiledReport,
  type DiseaseChartDatum,
  type HistoricalJeInput,
  type WeekChartDatum,
} from './reportBuilder';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

const PAGE_MARGIN = 15; // mm

function fmtNum(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return 'NOT REPORTED';
  return new Intl.NumberFormat('en-IN').format(n);
}

/**
 * Normalizes characters outside jsPDF's WinAnsi (Helvetica/Courier Type-1) encoding
 * so glyphs like U+2212 ('−') never trigger broken UTF-16 spacing or right-edge clipping.
 */
function sanitizePdfText(raw: string): string {
  return raw
    .replace(/\u2212/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2194/g, '<->')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u2260/g, '!=')
    .replace(/\u2248/g, '~')
    .replace(/\u03C6/g, 'phi')
    .replace(/\u03B1/g, 'alpha')
    .replace(/\u03B2/g, 'beta')
    .replace(/\u03BC/g, 'u')
    .replace(/\u2080/g, '0')
    .replace(/\u2081/g, '1')
    .replace(/\u2082/g, '2')
    .replace(/\u2083/g, '3')
    .replace(/\u2084/g, '4')
    .replace(/\u2085/g, '5')
    .replace(/\u2086/g, '6')
    .replace(/\u2087/g, '7')
    .replace(/\u2088/g, '8')
    .replace(/\u2089/g, '9')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA1-\xFF\u2013\u2014\u2022\u2026]/g, ' ');
}

function fmtDays(n: number): string {
  return `${n} ${n === 1 ? 'day' : 'days'}`;
}

/**
 * Renders a crisp 3x DPI bar+line chart for weekly alert & case counts using HTML Canvas.
 * Returns null if running in a headless Node environment without Canvas.
 */
function renderWeeklyChartDataUrl(
  series: WeekChartDatum[],
  theme: PresentationTheme
): string | null {
  if (typeof document === 'undefined' || !series.length) return null;
  const width = 960;
  const height = 340;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const padL = 56;
  const padR = 62;
  const padT = 36;
  const padB = 54;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const rawMaxCases = Math.max(10, ...series.map(d => d.cases));
  const rawMaxAlerts = Math.max(5, ...series.map(d => d.alerts));
  const maxCases = Math.ceil(rawMaxCases * 1.18);
  const maxAlerts = Math.ceil(rawMaxAlerts * 1.18);

  // Gridlines
  ctx.strokeStyle = theme.palette.divider;
  ctx.lineWidth = 1;
  ctx.font = '12px sans-serif';
  ctx.fillStyle = theme.palette.inkMuted;
  for (let i = 0; i <= 4; i++) {
    const y = padT + plotH - (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(Math.round((maxCases * i) / 4).toString(), padL - 8, y + 4);
    ctx.textAlign = 'left';
    ctx.fillText(Math.round((maxAlerts * i) / 4).toString(), padL + plotW + 8, y + 4);
  }

  // Axis labels
  ctx.fillStyle = theme.palette.ink;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Cases (bars)', padL, 20);
  ctx.textAlign = 'right';
  ctx.fillText('Alerts (line)', padL + plotW, 20);

  const step = plotW / series.length;
  const barW = Math.min(54, Math.max(18, step * 0.56));

  // Bars = cases (drawn before labels and alert line)
  series.forEach((d, idx) => {
    const cx = padL + step * idx + step / 2;
    const h = (d.cases / maxCases) * plotH;
    const x = cx - barW / 2;
    const y = padT + plotH - h;
    ctx.fillStyle = theme.palette.brand;
    ctx.fillRect(x, y, barW, h);

    ctx.fillStyle = theme.palette.inkMuted;
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.label, cx, padT + plotH + 20);
  });

  // Line = alerts
  ctx.strokeStyle = OKABE_ITO_HEX[3]; // Vermilion (Okabe-Ito)
  ctx.lineWidth = 3;
  ctx.beginPath();
  series.forEach((d, idx) => {
    const cx = padL + step * idx + step / 2;
    const y = padT + plotH - (d.alerts / maxAlerts) * plotH;
    if (idx === 0) ctx.moveTo(cx, y);
    else ctx.lineTo(cx, y);
  });
  ctx.stroke();

  series.forEach((d, idx) => {
    const cx = padL + step * idx + step / 2;
    const y = padT + plotH - (d.alerts / maxAlerts) * plotH;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = OKABE_ITO_HEX[3];
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Bar case value labels placed to never collide with orange alert dots
  series.forEach((d, idx) => {
    const cx = padL + step * idx + step / 2;
    const h = (d.cases / maxCases) * plotH;
    const barTop = padT + plotH - h;
    const alertY = padT + plotH - (d.alerts / maxAlerts) * plotH;
    const labelText = String(d.cases);

    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';

    if (h >= 34 && Math.abs(barTop + 16 - alertY) >= 15) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(labelText, cx, barTop + 16);
    } else if (h >= 54 && Math.abs(barTop + 34 - alertY) >= 15) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(labelText, cx, barTop + 34);
    } else {
      let labelY = barTop - 8;
      if (Math.abs(labelY - alertY) < 15) {
        labelY = Math.min(barTop, alertY) - 12;
      }
      labelY = Math.max(padT + 11, labelY);
      ctx.fillStyle = theme.palette.ink;
      ctx.fillText(labelText, cx, labelY);
    }
  });

  // Legend
  ctx.font = '12px sans-serif';
  ctx.fillStyle = theme.palette.brand;
  ctx.fillRect(padL, height - 20, 14, 10);
  ctx.fillStyle = theme.palette.ink;
  ctx.textAlign = 'left';
  ctx.fillText('Reported Cases', padL + 20, height - 11);

  ctx.strokeStyle = OKABE_ITO_HEX[3];
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(padL + 145, height - 15);
  ctx.lineTo(padL + 167, height - 15);
  ctx.stroke();
  ctx.fillText('Outbreak Alerts (N)', padL + 174, height - 11);

  return canvas.toDataURL('image/png', 1.0);
}

/**
 * Renders a crisp horizontal bar chart for top diseases by alert count.
 */
function renderDiseaseChartDataUrl(
  items: DiseaseChartDatum[],
  theme: PresentationTheme
): string | null {
  if (typeof document === 'undefined' || !items.length) return null;
  const top = items.slice(0, 8);
  const width = 960;
  const height = Math.max(240, top.length * 40 + 52);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const padL = 250;
  const padR = 96;
  const padT = 22;
  const plotW = width - padL - padR;
  const maxVal = Math.max(1, ...top.map(d => d.alerts));

  top.forEach((d, idx) => {
    const rowY = padT + idx * 40;
    const barW = Math.max(4, (d.alerts / maxVal) * plotW);

    ctx.fillStyle = theme.palette.ink;
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'right';
    const label = d.disease.length > 30 ? `${d.disease.slice(0, 29)}…` : d.disease;
    ctx.fillText(label, padL - 12, rowY + 20);

    ctx.fillStyle = theme.palette.sidebar;
    ctx.fillRect(padL, rowY + 7, plotW, 20);

    ctx.fillStyle = idx === 0 ? theme.palette.brand : theme.palette.accent;
    ctx.fillRect(padL, rowY + 7, barW, 20);

    ctx.fillStyle = theme.palette.ink;
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${d.alerts} (${fmtNum(d.cases)})`, padL + barW + 10, rowY + 21);
  });

  ctx.fillStyle = theme.palette.inkMuted;
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Bar length = Outbreak alerts · Label format: alerts (total reported cases)', padL, height - 10);

  return canvas.toDataURL('image/png', 1.0);
}

/**
 * Renders historical NCVBDC JE multi-state cases with STRICT null gaps (West Bengal 2020–2026).
 */
function renderJeChartDataUrl(
  je: HistoricalJeInput,
  theme: PresentationTheme
): string | null {
  if (typeof document === 'undefined' || !je.states.length) return null;
  const width = 960;
  const height = 340;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const padL = 60;
  const padR = 54;
  const padT = 28;
  const padB = 74;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allCases: number[] = [];
  for (const st of je.states) {
    for (const pt of st.series) {
      if (pt.cases !== null && pt.cases !== undefined) allCases.push(pt.cases);
    }
  }
  const maxY = Math.max(50, ...allCases);

  // Horizontal grid
  ctx.strokeStyle = theme.palette.divider;
  ctx.lineWidth = 1;
  ctx.fillStyle = theme.palette.inkMuted;
  ctx.font = '11px sans-serif';
  for (let i = 0; i <= 4; i++) {
    const y = padT + plotH - (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(Math.round((maxY * i) / 4).toString(), padL - 8, y + 4);
  }

  // X labels
  const n = je.years.length;
  je.years.forEach((yr, idx) => {
    const x = padL + (plotW * idx) / Math.max(1, n - 1);
    ctx.fillStyle = theme.palette.inkMuted;
    ctx.textAlign = 'center';
    ctx.fillText(yr, x, padT + plotH + 18);
  });

  // Lines preserving null gaps explicitly (never connect over null!)
  je.states.forEach((st, sIdx) => {
    const color = OKABE_ITO_HEX[sIdx % 6];
    ctx.strokeStyle = color;
    ctx.lineWidth = st.state === 'Maharashtra' ? 3.2 : 2.2;
    ctx.beginPath();
    let drawing = false;
    st.series.forEach((pt, idx) => {
      const x = padL + (plotW * idx) / Math.max(1, n - 1);
      if (pt.cases === null || pt.cases === undefined) {
        drawing = false;
        return;
      }
      const y = padT + plotH - (pt.cases / maxY) * plotH;
      if (!drawing) {
        ctx.moveTo(x, y);
        drawing = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();

    // Points
    st.series.forEach((pt, idx) => {
      if (pt.cases === null || pt.cases === undefined) return;
      const x = padL + (plotW * idx) / Math.max(1, n - 1);
      const y = padT + plotH - (pt.cases / maxY) * plotH;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  // Legend (wraps cleanly onto 2 rows if needed)
  let lx = padL;
  let ly = height - 28;
  ctx.font = '11px sans-serif';
  je.states.forEach((st, sIdx) => {
    const color = OKABE_ITO_HEX[sIdx % 6];
    const text = st.state === 'West Bengal' ? 'West Bengal (gaps = null)' : st.state;
    const itemW = ctx.measureText(text).width + 36;
    if (lx + itemW > width - 20 && lx > padL) {
      lx = padL;
      ly += 16;
    }
    ctx.fillStyle = color;
    ctx.fillRect(lx, ly - 8, 12, 8);
    ctx.fillStyle = theme.palette.ink;
    ctx.textAlign = 'left';
    ctx.fillText(text, lx + 16, ly);
    lx += itemW;
  });

  return canvas.toDataURL('image/png', 1.0);
}

/**
 * Generates a real multipage vector PDF using jsPDF + jspdf-autotable + high-DPI Canvas charts.
 * Returns the jsPDF instance (caller can trigger .save() or inspect output bytes in tests).
 */
export function buildReportPdf(report: CompiledReport): jsPDF {
  const theme = getTheme(report.config.themeId);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  }) as JsPdfWithAutoTable;

  const brandRgb = hexToRgb(theme.palette.brand);
  const coverBgRgb = hexToRgb(theme.palette.reportCoverBg);
  const coverMutedRgb = hexToRgb(theme.palette.reportCoverMuted);
  const inkRgb = hexToRgb(theme.palette.ink);
  const mutedRgb = hexToRgb(theme.palette.inkMuted);
  const dividerRgb = hexToRgb(theme.palette.divider);
  const sidebarRgb = hexToRgb(theme.palette.sidebar);
  const warnBgRgb = hexToRgb(STATUS_TOKENS.watchlist.tint);
  const warnInkRgb = hexToRgb(STATUS_TOKENS.watchlist.ink);

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - PAGE_MARGIN * 2;

  const ensureSpace = (neededMm: number, y: number): number => {
    if (y + neededMm > pageH - 18) {
      doc.addPage('a4', 'portrait');
      return 20;
    }
    return y;
  };

  const sectionTitle = (num: string, title: string, y: number): number => {
    const startY = ensureSpace(16, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...brandRgb);
    doc.text(sanitizePdfText(`SECTION ${num}`), PAGE_MARGIN, startY);
    doc.setFontSize(13.5);
    doc.setTextColor(...inkRgb);
    doc.text(sanitizePdfText(title), PAGE_MARGIN, startY + 5.5);
    doc.setDrawColor(...dividerRgb);
    doc.setLineWidth(0.35);
    doc.line(PAGE_MARGIN, startY + 7.5, pageW - PAGE_MARGIN, startY + 7.5);
    return startY + 12.5;
  };

  const writeParagraph = (text: string, y: number, fontSize = 9.8, color = inkRgb): number => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(sanitizePdfText(text), contentW) as string[];
    const needed = lines.length * (fontSize * 0.45) + 3;
    const nextY = ensureSpace(needed, y);
    doc.text(lines, PAGE_MARGIN, nextY);
    return nextY + lines.length * (fontSize * 0.45) + 3.2;
  };

  // ========================================================================
  // PAGE 1 — THEMED COVER PAGE
  // ========================================================================
  doc.setFillColor(...coverBgRgb);
  doc.rect(0, 0, pageW, 132, 'F');

  // Accent bar at bottom of hero block
  doc.setFillColor(...hexToRgb(theme.palette.accent));
  doc.rect(0, 132, pageW, 3.5, 'F');

  doc.setTextColor(...coverMutedRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('AAROGYNET  ·  MODERN SCIENTIFIC INTELLIGENCE', PAGE_MARGIN, 28);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  const titleLines = doc.splitTextToSize(sanitizePdfText(report.config.title), contentW) as string[];
  doc.text(titleLines, PAGE_MARGIN, 48);

  const afterTitleY = 48 + titleLines.length * 10.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(...coverMutedRgb);
  doc.text(sanitizePdfText(report.scopeLabel), PAGE_MARGIN, Math.min(108, afterTitleY + 4));

  doc.setFont('courier', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    sanitizePdfText(`${report.narrative.editionLabel} (${report.narrative.audienceLabel})   |   Theme: ${theme.name}`),
    PAGE_MARGIN,
    121
  );

  // Metadata cards below hero
  const metaRows = [
    ['Reporting Window', sanitizePdfText(report.periodLabel)],
    ['Reading Edition', sanitizePdfText(`${report.narrative.editionLabel} — ${report.narrative.audienceLabel}`)],
    ['Review Status', sanitizePdfText(report.config.reviewStatus)],
    ['Presentation Theme', sanitizePdfText(`${theme.name} (constant risk semantics)`)],
    ['Generated At (UTC)', sanitizePdfText(report.generatedAtIso.replace('T', ' ').slice(0, 19) + ' UTC')],
    ['Data Policy', 'Observed values only · Missing preserved as null · Zero fabricated stats'],
  ];

  autoTable(doc, {
    startY: 143,
    margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
    theme: 'plain',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: 9.2,
      cellPadding: 3.1,
      textColor: inkRgb,
      lineColor: dividerRgb,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 48, fillColor: sidebarRgb },
      1: { fillColor: [255, 255, 255] },
    },
    body: metaRows,
  });

  // KPI strip on Cover
  const kpiY = (doc.lastAutoTable?.finalY ?? 195) + 9;
  const kpis = [
    { label: 'OUTBREAK ALERTS', val: fmtNum(report.metrics.alertCount) },
    { label: 'REPORTED CASES', val: fmtNum(report.metrics.totalCases) },
    { label: 'REPORTED DEATHS', val: fmtNum(report.metrics.totalDeaths) },
    { label: 'DISTRICTS COVERED', val: fmtNum(report.metrics.districtsCount) },
  ];
  const cardW = (contentW - 9) / 4;
  kpis.forEach((k, idx) => {
    const x = PAGE_MARGIN + idx * (cardW + 3);
    doc.setFillColor(...sidebarRgb);
    doc.setDrawColor(...dividerRgb);
    doc.roundedRect(x, kpiY, cardW, 24, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...mutedRgb);
    doc.text(k.label, x + 4, kpiY + 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(...brandRgb);
    doc.text(k.val, x + 4, kpiY + 18);
  });

  // Institutional disclaimer at bottom of cover (generous gap above footer line)
  const discY = kpiY + 32;
  doc.setFillColor(...warnBgRgb);
  doc.setDrawColor(...hexToRgb(STATUS_TOKENS.watchlist.border));
  doc.roundedRect(PAGE_MARGIN, discY, contentW, 23, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...warnInkRgb);
  doc.text('DECISION-SUPPORT NOTICE & SCIENTIFIC TRANSPARENCY', PAGE_MARGIN + 4, discY + 6.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  const discLines = doc.splitTextToSize(
    'This report is generated client-side from verified surveillance extracts and clearly separated reference layers. It supports—and never replaces—qualified clinicians, district epidemiologists, or statutory public-health authorities. Missing entries are never coerced to zero.',
    contentW - 8
  ) as string[];
  doc.text(discLines, PAGE_MARGIN + 4, discY + 11.8);

  // ========================================================================
  // PAGE 2 — EXECUTIVE SUMMARY, FINDINGS & INTERPRETATION
  // ========================================================================
  doc.addPage('a4', 'portrait');
  let y = 20;

  y = sectionTitle('01', 'Executive Summary & Scope', y);
  if (report.nonAggregableWarning) {
    doc.setFillColor(...warnBgRgb);
    doc.setDrawColor(...hexToRgb(STATUS_TOKENS.watchlist.border));
    const wLines = doc.splitTextToSize(sanitizePdfText(report.nonAggregableWarning), contentW - 8) as string[];
    const boxH = wLines.length * 4.2 + 8;
    doc.roundedRect(PAGE_MARGIN, y, contentW, boxH, 1.2, 1.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...warnInkRgb);
    doc.text('SEPARATION & DATA HAZARD NOTICE', PAGE_MARGIN + 4, y + 5.2);
    doc.setFont('helvetica', 'normal');
    doc.text(wLines, PAGE_MARGIN + 4, y + 10);
    y += boxH + 6;
  }

  for (const para of report.narrative.executiveSummary) {
    y = writeParagraph(para, y);
  }

  // Why This Topic Matters callout
  y = ensureSpace(24, y + 2);
  doc.setFillColor(...sidebarRgb);
  doc.setDrawColor(...dividerRgb);
  const wtmLines = doc.splitTextToSize(sanitizePdfText(report.narrative.whyThisMatters), contentW - 8) as string[];
  const wtmH = wtmLines.length * 4.1 + 9;
  doc.roundedRect(PAGE_MARGIN, y, contentW, wtmH, 1.2, 1.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...brandRgb);
  doc.text('WHY THIS TOPIC MATTERS', PAGE_MARGIN + 4, y + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...inkRgb);
  doc.text(wtmLines, PAGE_MARGIN + 4, y + 10);
  y += wtmH + 5;

  y += 2;
  y = sectionTitle('02', 'Key Findings', y);
  for (const item of report.narrative.keyFindings) {
    y = writeParagraph(`•  ${item}`, y, 9.6);
  }

  y += 3;
  y = sectionTitle('03', 'Interpretation & Reporting Timeliness', y);
  for (const para of report.narrative.interpretation) {
    y = writeParagraph(para, y);
  }

  // Claim-Type Epistemic Classification Table
  if (report.claims && report.claims.length > 0) {
    y = ensureSpace(125, y + 3);
    y = sectionTitle('3B', 'Claim-Type Explanation: Fact vs Calculation vs Hypothesis', y);
    autoTable(doc, {
      startY: y,
      margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
      rowPageBreak: 'avoid',
      head: [['Claim Type', 'Statement', 'Evidence Basis & Causation Note']],
      body: report.claims.map(c => [
        sanitizePdfText(CLAIM_CATEGORY_META[c.category].label),
        sanitizePdfText(c.statement),
        sanitizePdfText(`${c.basis} ${c.causationNote}`),
      ]),
      styles: { fontSize: 7.9, cellPadding: 2.4, textColor: inkRgb, overflow: 'linebreak' },
      headStyles: { fillColor: brandRgb, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 32, fontStyle: 'bold' },
        1: { cellWidth: 78 },
      },
      alternateRowStyles: { fillColor: sidebarRgb },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6;
  }

  // Embed Weekly Volume Chart (keep heading + chart + caption together)
  const weeklyImg = renderWeeklyChartDataUrl(report.weeklySeries, theme);
  if (weeklyImg) {
    const chartH = (contentW * 340) / 960;
    y = ensureSpace(chartH + 34, y + 3);
    y = sectionTitle('04', 'Temporal Trend: Weekly Cases & Alert Volume', y);
    doc.setDrawColor(...dividerRgb);
    doc.addImage(weeklyImg, 'PNG', PAGE_MARGIN, y, contentW, chartH, undefined, 'FAST');
    doc.rect(PAGE_MARGIN, y, contentW, chartH, 'S');
    y += chartH + 4;
    y = writeParagraph(
      `Source: Observed IDSP report counts (${report.periodLabel}). Paired onset-to-report median lag: ${
        report.metrics.medianLagDays !== null ? fmtDays(report.metrics.medianLagDays) : 'not available'
      }; records omitting reporting date (kept null): ${fmtNum(report.metrics.nullReportDateCount)}.`,
      y,
      8.0,
      mutedRgb
    );
  }

  // ========================================================================
  // DISEASE & GEOGRAPHIC DISTRIBUTION
  // ========================================================================
  const diseaseImg = renderDiseaseChartDataUrl(report.diseaseBreakdown, theme);
  if (diseaseImg) {
    const imgH = Math.min(82, (contentW * Math.max(240, Math.min(8, report.diseaseBreakdown.length) * 40 + 52)) / 960);
    y = ensureSpace(imgH + 28, y + 4);
    y = sectionTitle('05', 'Disease Distribution (Observed Alerts & Cases)', y);
    doc.addImage(diseaseImg, 'PNG', PAGE_MARGIN, y, contentW, imgH, undefined, 'FAST');
    doc.setDrawColor(...dividerRgb);
    doc.rect(PAGE_MARGIN, y, contentW, imgH, 'S');
    y += imgH + 6;
  }

  // State breakdown table
  y = ensureSpace(46, y + 2);
  y = sectionTitle('06', 'Geographic Distribution by State / UT', y);
  autoTable(doc, {
    startY: y,
    margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
    rowPageBreak: 'avoid',
    head: [['State / UT', 'Alerts', 'Districts', 'Reported Cases', 'Deaths', 'Late / Null Date']],
    body: report.stateBreakdown.map(s => [
      sanitizePdfText(s.state),
      fmtNum(s.alerts),
      fmtNum(s.districts),
      fmtNum(s.cases),
      fmtNum(s.deaths),
      fmtNum(s.lateAlerts),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: inkRgb },
    headStyles: { fillColor: brandRgb, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: sidebarRgb },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 6;

  // ========================================================================
  // HISTORICAL COMPARISON & ENVIRONMENTAL CONTEXT
  // ========================================================================
  if (report.historicalJe) {
    const jeImg = renderJeChartDataUrl(report.historicalJe, theme);
    if (jeImg) {
      const chartH = (contentW * 340) / 960;
      y = ensureSpace(chartH + 34, y + 2);
      y = sectionTitle('07', 'Historical Context: NCVBDC Japanese Encephalitis (2018–2026P)', y);
      doc.addImage(jeImg, 'PNG', PAGE_MARGIN, y, contentW, chartH, undefined, 'FAST');
      doc.setDrawColor(...dividerRgb);
      doc.rect(PAGE_MARGIN, y, contentW, chartH, 'S');
      y += chartH + 4;
      y = writeParagraph(report.historicalJe.referenceNote, y, 8.2, mutedRgb);
    }
  }

  if (report.config.includeEnvironmentalContext) {
    y = ensureSpace(38, y + 3);
    y = sectionTitle('08', 'Environmental & WASH Context', y);
    y = writeParagraph(
      'Meteorology & Air Quality: NASA POWER daily reanalysis (0.5° × 0.625°) is configured for live user-triggered inspection with sentinel -999 masked to null. IMD Pune gridded files and CPCB/MPCB station time series remain registered as external metadata requiring server-side ingestion.',
      y,
      9.2
    );
    y = writeParagraph(
      'Water Quality Separation Rule: Jal Jeevan Mission WQMIS tracks drinking-water lab and field test kits nationally (431,449 lab villages / 304,122 FTK villages as of 21 Dec 2026). CGWB groundwater reports capture chronic chemical exceedances (nitrate, fluoride, arsenic, uranium) — NEVER conflate chemical exceedances with acute bacterial diarrhoeal outbreaks without E. coli or coliform confirmation.',
      y,
      9.2
    );
  }

  // ========================================================================
  // EVIDENCE-BASED RESPONSE OPTIONS
  // ========================================================================
  if (report.config.includeEvidenceOptions) {
    y = ensureSpace(45, y + 3);
    y = sectionTitle('09', 'Evidence-Based Response Options & Official Guidance', y);
    autoTable(doc, {
      startY: y,
      margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
      rowPageBreak: 'avoid',
      head: [['Action Category', sanitizePdfText(`Guidance (${report.narrative.editionLabel})`), 'Evidence Basis']],
      body: report.responseOptions.map(opt => [
        sanitizePdfText(opt.category),
        sanitizePdfText(
          report.config.edition === 'simple'
            ? opt.simpleAction
            : report.config.edition === 'student'
              ? opt.studentAction
              : opt.researchAction
        ),
        sanitizePdfText(`${opt.evidenceBasis} ${opt.limitation}`),
      ]),
      styles: { fontSize: 8.2, cellPadding: 2.8, textColor: inkRgb, overflow: 'linebreak' },
      headStyles: { fillColor: brandRgb, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 34, fontStyle: 'bold' },
        1: { cellWidth: 82 },
      },
      alternateRowStyles: { fillColor: sidebarRgb },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6;
  }

  // ========================================================================
  // METHODOLOGY, LIMITATIONS & GLOSSARY
  // ========================================================================
  y = ensureSpace(38, y + 2);
  y = sectionTitle('10', 'Methodology, Limitations & Data Quality', y);
  for (const lim of report.narrative.limitations) {
    y = writeParagraph(`•  ${lim}`, y, 9.0, inkRgb);
  }
  y = writeParagraph(
    'Typography note: Web views render Manrope (licensed Google Sans fallback), Source Sans 3, IBM Plex Mono, and Nunito Sans (Simple Edition). PDF vector export embeds standard PDF Type-1 Helvetica & Courier families for universal offline viewer compatibility without proprietary font redistribution.',
    y + 1,
    8.0,
    mutedRgb
  );

  if (report.glossary.length > 0) {
    y = ensureSpace(105, y + 3);
    y = sectionTitle('11', `Glossary (${report.narrative.editionLabel})`, y);
    autoTable(doc, {
      startY: y,
      margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
      rowPageBreak: 'avoid',
      head: [['Term', 'Definition']],
      body: report.glossary.map(g => [
        sanitizePdfText(g.term),
        sanitizePdfText(
          report.config.edition === 'simple'
            ? g.simple
            : report.config.edition === 'student'
              ? g.student
              : g.research
        ),
      ]),
      styles: { fontSize: 8.4, cellPadding: 2.5, textColor: inkRgb, overflow: 'linebreak' },
      headStyles: { fillColor: brandRgb, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 44, fontStyle: 'bold' } },
      alternateRowStyles: { fillColor: sidebarRgb },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6;
  }

  // Clickable Source References (fully wrapped to never overflow right margin)
  y = ensureSpace(40, y + 2);
  y = sectionTitle('12', 'Verified Data Sources & Official Links', y);
  const allRefs = [
    ...report.sources.map(s => ({
      title: sanitizePdfText(`${s.id} — ${s.title}`),
      org: sanitizePdfText(`${s.organization} (${s.referencePeriod}) · ${s.status}`),
      url: sanitizePdfText(s.url),
    })),
    ...report.guidanceLinks.slice(0, 5).map(g => ({
      title: sanitizePdfText(`${g.agency} — ${g.title}`),
      org: sanitizePdfText(`${g.domain} · Verified ${g.lastVerified}`),
      url: sanitizePdfText(g.url),
    })),
  ];

  for (const ref of allRefs) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    const titleWrapped = doc.splitTextToSize(ref.title, contentW) as string[];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const orgWrapped = doc.splitTextToSize(ref.org, contentW) as string[];
    const urlWrapped = doc.splitTextToSize(ref.url, contentW) as string[];

    const itemH = titleWrapped.length * 3.8 + orgWrapped.length * 3.4 + urlWrapped.length * 3.4 + 3.6;
    y = ensureSpace(itemH, y);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...inkRgb);
    doc.text(titleWrapped, PAGE_MARGIN, y);
    y += titleWrapped.length * 3.8;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...mutedRgb);
    doc.text(orgWrapped, PAGE_MARGIN, y);
    y += orgWrapped.length * 3.4;

    doc.setTextColor(...brandRgb);
    for (const uLine of urlWrapped) {
      doc.textWithLink(uLine, PAGE_MARGIN, y, { url: ref.url });
      y += 3.4;
    }
    y += 3.4;
  }

  // ========================================================================
  // OPTIONAL LANDSCAPE WIDE DATA TABLE ANNEX
  // ========================================================================
  if (report.config.includeWideTable && report.rows.length > 0) {
    const useLandscape = report.config.orientation === 'portrait-plus-landscape-tables';
    doc.addPage('a4', useLandscape ? 'landscape' : 'portrait');
    const annW = doc.internal.pageSize.getWidth();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...brandRgb);
    doc.text(
      `ANNEX A  ·  ${useLandscape ? 'A4 LANDSCAPE WIDE TABLE' : 'A4 PORTRAIT RECORD TABLE'}`,
      PAGE_MARGIN,
      18
    );
    doc.setFontSize(12.2);
    doc.setTextColor(...inkRgb);
    const annexSubtitle =
      report.rows.length > 100
        ? `Extracted Outbreak Records (100 of ${report.rows.length} shown — full dataset available via CSV/JSON export or web view)`
        : `Extracted Outbreak Records (${report.rows.length} of ${report.rows.length} shown)`;
    doc.text(sanitizePdfText(annexSubtitle), PAGE_MARGIN, 23.5);

    autoTable(doc, {
      startY: 28,
      margin: { left: PAGE_MARGIN, right: PAGE_MARGIN, bottom: 16 },
      rowPageBreak: 'avoid',
      head: [['ID', 'Wk', 'State', 'District', 'Disease', 'Cases', 'Deaths', 'Onset', 'Reported', 'Lag (d)', 'Status']],
      body: report.rows.slice(0, 100).map(r => [
        sanitizePdfText(r.id),
        sanitizePdfText(r.weekLabel),
        sanitizePdfText(r.state),
        sanitizePdfText(r.district),
        sanitizePdfText(r.disease),
        fmtNum(r.cases),
        fmtNum(r.deaths),
        sanitizePdfText(r.onsetDate ?? '—'),
        sanitizePdfText(r.reportDate ?? 'NULL (late)'),
        r.lagDays !== null ? String(r.lagDays) : '—',
        sanitizePdfText(r.status),
      ]),
      styles: { fontSize: useLandscape ? 7.2 : 6.4, cellPadding: 1.8, textColor: inkRgb },
      headStyles: { fillColor: brandRgb, textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: sidebarRgb },
      tableWidth: annW - PAGE_MARGIN * 2,
    });
  }

  // ========================================================================
  // RUNNING HEADERS, FOOTERS & PAGE NUMBERS (Page X of Y)
  // ========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    if (p > 1) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...mutedRgb);
      const rawHeader = sanitizePdfText(`AarogyNet · ${report.narrative.editionLabel} · ${report.scopeLabel}`);
      const maxHeaderW = pw - PAGE_MARGIN * 2;
      const fittedHeader =
        doc.getTextWidth(rawHeader) > maxHeaderW
          ? `${(doc.splitTextToSize(rawHeader, maxHeaderW - 4) as string[])[0]}…`
          : rawHeader;
      doc.text(fittedHeader, PAGE_MARGIN, 10);
      doc.setDrawColor(...dividerRgb);
      doc.setLineWidth(0.2);
      doc.line(PAGE_MARGIN, 11.8, pw - PAGE_MARGIN, 11.8);
    }
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...mutedRgb);
    doc.text(
      sanitizePdfText(`Status: ${report.config.reviewStatus} · Observed surveillance extract`),
      PAGE_MARGIN,
      ph - 7.5
    );
    doc.text(`Page ${p} of ${totalPages}`, pw - PAGE_MARGIN, ph - 7.5, { align: 'right' });
  }

  return doc;
}

export function downloadReportPdf(report: CompiledReport): { filename: string; pageCount: number } {
  const doc = buildReportPdf(report);
  const safeScope = report.config.scope.replace(/[^a-z0-9-]+/gi, '-');
  const filename = `aarogynet-${safeScope}-${report.config.edition}-report.pdf`;
  doc.save(filename);
  return { filename, pageCount: doc.getNumberOfPages() };
}

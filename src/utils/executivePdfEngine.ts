import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  computeKpis,
} from './analytics';
import {
  generateExplainableInsights,
  type ExplainableInsight,
} from './intelligence';
import type {
  EnrichedOutbreakRecord,
  ExtractionAudit,
  WeeklySummary,
} from '../types/surveillance';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

export interface ExecutiveAnalystNoteSummary {
  outbreakId: string;
  disposition: string;
  noteCount: number;
  latestNote: string;
  latestAuthor: string;
}

export interface ExecutivePdfInput {
  title?: string;
  scopeLabel: string;
  filterSummary?: string;
  records: EnrichedOutbreakRecord[];
  weeklySummaries: WeeklySummary[];
  audit?: ExtractionAudit;
  analystNotes?: ExecutiveAnalystNoteSummary[];
  generatedAt?: Date;
  activeRecord?: EnrichedOutbreakRecord;
  /** Optional explicit insights override; otherwise generated directly from records. */
  insights?: ExplainableInsight[];
}

export interface ExecutivePdfResult {
  doc: jsPDF;
  filename: string;
  pageCount: number;
  metrics: {
    alerts: number;
    cases: number;
    deaths: number;
    lateReported: number;
    statesAffected: number;
    districtsAffected: number;
    cfrPercent: number | null;
    medianLagDays: number | null;
  };
}

const MARGIN = 14; // mm

// Civic Maritime & Warm Stone palette (matches app designTokens.ts)
const BRAND: [number, number, number] = [30, 77, 107]; // #1E4D6B
const BRAND_DARK: [number, number, number] = [20, 53, 74]; // #14354A
const ACCENT: [number, number, number] = [28, 99, 92]; // #1C635C
const INK: [number, number, number] = [28, 36, 43]; // #1C242B
const MUTED: [number, number, number] = [74, 85, 96]; // #4A5560
const DIVIDER: [number, number, number] = [221, 216, 206]; // #DDD8CE
const SURFACE_ALT: [number, number, number] = [247, 246, 242]; // #F7F6F2
const WARN_BG: [number, number, number] = [251, 244, 232]; // #FBF4E8
const WARN_BORDER: [number, number, number] = [223, 199, 160]; // #DFC7A0
const WARN_INK: [number, number, number] = [138, 83, 0]; // #8A5300
const CRIMSON: [number, number, number] = [136, 28, 36]; // #881C24

function fmtNum(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return 'N/A';
  return new Intl.NumberFormat('en-IN').format(n);
}

/**
 * Normalizes characters outside jsPDF's built-in WinAnsi encoding so PDF text
 * renders cleanly without broken glyph spacing or right-edge clipping.
 */
export function sanitizeExecutivePdfText(raw: string): string {
  return raw
    .replace(/\u2212/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2194/g, '<->')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u2260/g, '!=')
    .replace(/\u2248/g, '~')
    .replace(/\u0394/g, 'delta ')
    .replace(/\u03C6/g, 'phi')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA1-\xFF\u2013\u2014\u2022\u2026]/g, ' ');
}

function buildSafeFilename(scopeLabel: string, date: Date): string {
  const slug = scopeLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'all-india';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `aarogynet-executive-summary-${slug}-${y}${m}${d}.pdf`;
}

/**
 * Renders a crisp high-DPI dual-metric weekly activity chart (bars = alerts, line = cases).
 * Returns null in non-DOM environments (such as Node unit tests).
 */
function renderWeeklyTrendCanvas(
  rows: { label: string; alerts: number; cases: number }[]
): string | null {
  if (typeof document === 'undefined' || rows.length === 0) return null;

  const width = 960;
  const height = 270;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const padL = 48;
  const padR = 54;
  const padT = 32;
  const padB = 42;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxAlerts = Math.max(5, Math.ceil(Math.max(...rows.map(r => r.alerts)) * 1.2));
  const maxCases = Math.max(10, Math.ceil(Math.max(...rows.map(r => r.cases)) * 1.2));

  // Horizontal gridlines + dual axis labels
  ctx.strokeStyle = '#E5E1D8';
  ctx.lineWidth = 1;
  ctx.font = '11px sans-serif';
  for (let i = 0; i <= 4; i++) {
    const y = padT + plotH - (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();

    ctx.fillStyle = '#1E4D6B';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round((maxAlerts * i) / 4)), padL - 8, y + 4);

    ctx.fillStyle = '#1C635C';
    ctx.textAlign = 'left';
    ctx.fillText(fmtNum(Math.round((maxCases * i) / 4)), padL + plotW + 8, y + 4);
  }

  // Axis headers + legend
  ctx.font = 'bold 11px sans-serif';
  ctx.fillStyle = '#1E4D6B';
  ctx.textAlign = 'left';
  ctx.fillText('Alerts (bars)', padL, 18);

  ctx.fillStyle = '#1C635C';
  ctx.fillRect(padL + 92, 11, 14, 3);
  ctx.fillText('Reported cases (line)', padL + 112, 18);

  const slotW = plotW / rows.length;
  const barW = Math.min(40, Math.max(12, slotW * 0.56));

  // Bars (alerts)
  rows.forEach((row, idx) => {
    const cx = padL + slotW * idx + slotW / 2;
    const h = (row.alerts / maxAlerts) * plotH;
    const y = padT + plotH - h;
    ctx.fillStyle = '#1E4D6B';
    ctx.fillRect(cx - barW / 2, y, barW, h);

    ctx.fillStyle = '#4A5560';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(row.label, cx, padT + plotH + 18);

    if (row.alerts > 0 && rows.length <= 16) {
      ctx.fillStyle = '#1C242B';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(String(row.alerts), cx, Math.max(padT + 10, y - 5));
    }
  });

  // Line overlay (cases)
  ctx.strokeStyle = '#1C635C';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  rows.forEach((row, idx) => {
    const cx = padL + slotW * idx + slotW / 2;
    const y = padT + plotH - (row.cases / maxCases) * plotH;
    if (idx === 0) ctx.moveTo(cx, y);
    else ctx.lineTo(cx, y);
  });
  ctx.stroke();

  // Case dots
  rows.forEach((row, idx) => {
    const cx = padL + slotW * idx + slotW / 2;
    const y = padT + plotH - (row.cases / maxCases) * plotH;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, y, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1C635C';
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Baseline
  ctx.strokeStyle = '#1C242B';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT + plotH);
  ctx.lineTo(padL + plotW, padT + plotH);
  ctx.stroke();

  return canvas.toDataURL('image/png', 1.0);
}

/**
 * Generates an executive-ready, multi-page vector PDF summarizing the current
 * intelligence briefing, KPI metrics, weekly activity chart, grounded findings,
 * disease/state breakdowns, priority records, and governance notes.
 */
export function buildExecutiveSummaryPdf(input: ExecutivePdfInput): ExecutivePdfResult {
  const generatedAt = input.generatedAt ?? new Date();
  const title = input.title ?? 'Executive Surveillance Intelligence Summary';
  const kpis = computeKpis(input.records);
  const insights =
    input.insights ??
    generateExplainableInsights(input.records, {
      periodLabel: input.scopeLabel,
      maxItems: 4,
    });

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  }) as JsPdfWithAutoTable;

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - MARGIN * 2;

  const dateStamp = generatedAt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeStamp = generatedAt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const ensureSpace = (neededMm: number, y: number): number => {
    if (y + neededMm > pageH - 18) {
      doc.addPage('a4', 'portrait');
      return 18;
    }
    return y;
  };

  const sectionHeading = (kicker: string, label: string, y: number): number => {
    const startY = ensureSpace(13, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...BRAND);
    doc.text(sanitizeExecutivePdfText(kicker.toUpperCase()), MARGIN, startY);
    doc.setFontSize(11.5);
    doc.setTextColor(...INK);
    doc.text(sanitizeExecutivePdfText(label), MARGIN, startY + 4.8);
    doc.setDrawColor(...DIVIDER);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, startY + 6.4, pageW - MARGIN, startY + 6.4);
    return startY + 10;
  };

  // =========================================================================
  // PAGE 1 — MASTHEAD, DECISION-SUPPORT NOTICE, KPIS, CHART & KEY FINDINGS
  // =========================================================================
  doc.setFillColor(...BRAND_DARK);
  doc.rect(0, 0, pageW, 38, 'F');
  doc.setFillColor(...ACCENT);
  doc.rect(0, 38, pageW, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(198, 219, 232);
  doc.text('AAROGYNET  ·  PUBLIC-HEALTH OUTBREAK INTELLIGENCE PLATFORM', MARGIN, 12);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizeExecutivePdfText(title), MARGIN, 21.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(225, 235, 242);
  const scopeLine = sanitizeExecutivePdfText(
    `Scope: ${input.scopeLabel}${input.filterSummary ? `  |  Filters: ${input.filterSummary}` : ''}`
  );
  const scopeLines = doc.splitTextToSize(scopeLine, contentW - 44) as string[];
  doc.text(scopeLines.slice(0, 2), MARGIN, 28);

  // Right masthead metadata
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(215, 229, 238);
  doc.text(`Generated: ${dateStamp} ${timeStamp}`, pageW - MARGIN, 12, { align: 'right' });
  doc.text(`Records: ${fmtNum(kpis.totalSignals)}`, pageW - MARGIN, 17, { align: 'right' });
  doc.text('Draft - Awaiting review', pageW - MARGIN, 22, { align: 'right' });

  let y = 46;

  // Compact institutional notice banner
  doc.setFillColor(...WARN_BG);
  doc.setDrawColor(...WARN_BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN, y, contentW, 12.5, 1.2, 1.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...WARN_INK);
  doc.text('DECISION-SUPPORT NOTICE:', MARGIN + 3, y + 4.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text(
    sanitizeExecutivePdfText(
      'Compiled from reported IDSP 2026 weekly surveillance tables and local browser analyst state. Not independently certified by a public-health authority.'
    ),
    MARGIN + 3,
    y + 9.2
  );
  y += 17.5;

  // 6-card Executive KPI Grid (3 cols x 2 rows)
  y = sectionHeading('01 · Snapshot', 'Key surveillance metrics (active scope)', y);
  const kpiCards = [
    {
      label: 'Outbreak alerts',
      value: fmtNum(kpis.totalSignals),
      sub: 'IDSP observed records',
      color: BRAND,
    },
    {
      label: 'Reported cases',
      value: fmtNum(kpis.totalCases),
      sub: `${kpis.statesAffected} States/UTs · ${kpis.districtsAffected} districts`,
      color: INK,
    },
    {
      label: 'Reported deaths',
      value: fmtNum(kpis.totalDeaths),
      sub: kpis.cfrPercent !== null ? `Derived CFR ${kpis.cfrPercent.toFixed(2)}%` : 'CFR N/A (0 cases)',
      color: kpis.totalDeaths > 0 ? CRIMSON : INK,
    },
    {
      label: 'Late-reported alerts',
      value: fmtNum(kpis.lateReportedCount),
      sub: 'Null printed reporting date',
      color: WARN_INK,
    },
    {
      label: 'Repeat clusters',
      value: fmtNum(kpis.repeatClusterPairs),
      sub: 'District-disease co-occurrence',
      color: ACCENT,
    },
    {
      label: 'Median reporting lag',
      value: kpis.medianReportingLagDays !== null ? `${kpis.medianReportingLagDays}d` : 'N/A',
      sub: kpis.avgReportingLagDays !== null ? `Mean ${kpis.avgReportingLagDays.toFixed(1)}d (excludes nulls)` : 'No paired dates',
      color: BRAND,
    },
  ];

  const cardGap = 3.2;
  const cardW = (contentW - cardGap * 2) / 3;
  const cardH = 19.5;
  kpiCards.forEach((card, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const cx = MARGIN + col * (cardW + cardGap);
    const cy = y + row * (cardH + cardGap);

    doc.setFillColor(...SURFACE_ALT);
    doc.setDrawColor(...DIVIDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(cx, cy, cardW, cardH, 1, 1, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    doc.text(sanitizeExecutivePdfText(card.label.toUpperCase()), cx + 3, cy + 5.1);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14.5);
    doc.setTextColor(...card.color);
    doc.text(sanitizeExecutivePdfText(card.value), cx + 3, cy + 12.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...MUTED);
    doc.text(sanitizeExecutivePdfText(card.sub), cx + 3, cy + 16.7);
  });
  y += cardH * 2 + cardGap + 6.5;

  // Weekly Surveillance Chart (high-DPI Canvas PNG when running in browser)
  y = sectionHeading('02 · Temporal Profile', 'Weekly outbreak alerts and reported cases', y);
  const weekSeries = input.weeklySummaries.map(w => {
    const subset = input.records.filter(r => r.weekNumber === w.weekNumber);
    return {
      label: `Wk ${w.weekNumber}`,
      alerts: subset.length,
      cases: subset.reduce((s, r) => s + (r.cases ?? 0), 0),
    };
  });

  const chartUrl = renderWeeklyTrendCanvas(weekSeries);
  if (chartUrl) {
    const chartH = 50;
    doc.setDrawColor(...DIVIDER);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN, y, contentW, chartH);
    doc.addImage(chartUrl, 'PNG', MARGIN + 0.5, y + 0.5, contentW - 1, chartH - 1);
    y += chartH + 5;
  } else {
    // Fallback vector summary bar table for headless/non-DOM environments
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN, right: MARGIN },
      head: [['Week', 'Alerts', 'Cases']],
      body: weekSeries.map(w => [w.label, fmtNum(w.alerts), fmtNum(w.cases)]),
      styles: { fontSize: 7.4, cellPadding: 1.5, textColor: INK },
      headStyles: { fillColor: BRAND, textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: SURFACE_ALT },
      tableWidth: contentW,
    });
    y = (doc.lastAutoTable?.finalY ?? y + 25) + 5;
  }

  // Optional active single-record spotlight when exported from an Investigation Brief
  if (input.activeRecord) {
    const r = input.activeRecord;
    y = ensureSpace(28, y);
    y = sectionHeading('Spotlight · Active Investigation', `${r.id} — ${r.disease}`, y);
    doc.setFillColor(238, 244, 248);
    doc.setDrawColor(...BRAND);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN, y, contentW, 20, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...BRAND_DARK);
    doc.text(
      sanitizeExecutivePdfText(
        `${r.district}, ${r.state}  ·  Cases: ${fmtNum(r.cases)}  ·  Deaths: ${fmtNum(r.deaths)}  ·  Status: ${r.status}`
      ),
      MARGIN + 3,
      y + 5.5
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...INK);
    const notesLines = doc.splitTextToSize(
      sanitizeExecutivePdfText(r.comments || 'No narrative recorded in source PDF.'),
      contentW - 6
    ) as string[];
    doc.text(notesLines.slice(0, 3), MARGIN + 3, y + 10.5);
    y += 24;
  }

  // Explainable Intelligence Findings
  y = ensureSpace(38, y);
  y = sectionHeading('03 · Intelligence Briefing', 'Grounded analytical observations', y);
  if (insights.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text('No outbreak records matched the active scope filter.', MARGIN, y + 4);
    y += 10;
  } else {
    for (const ins of insights.slice(0, 4)) {
      const obsLines = doc.splitTextToSize(sanitizeExecutivePdfText(ins.observation), contentW - 6) as string[];
      const citeLine = sanitizeExecutivePdfText(
        `Evidence (${ins.confidence}): ${ins.supportingIds.slice(0, 4).join(', ')}${ins.supportingIds.length > 4 ? ` (+${ins.supportingIds.length - 4} more)` : ''}`
      );
      const boxH = Math.max(17, 9 + obsLines.length * 3.5 + 4);
      y = ensureSpace(boxH + 3, y);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...DIVIDER);
      doc.setLineWidth(0.25);
      doc.rect(MARGIN, y, contentW, boxH);
      doc.setFillColor(...BRAND);
      doc.rect(MARGIN, y, 1.4, boxH, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(...INK);
      doc.text(sanitizeExecutivePdfText(ins.title), MARGIN + 4, y + 4.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...MUTED);
      doc.text(obsLines, MARGIN + 4, y + 8.8);

      doc.setFont('courier', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...ACCENT);
      doc.text(citeLine, MARGIN + 4, y + boxH - 2.6);

      y += boxH + 2.8;
    }
  }

  // =========================================================================
  // PAGE 2 — DISEASE/STATE BREAKDOWNS, PRIORITY RECORDS & GOVERNANCE
  // =========================================================================
  doc.addPage('a4', 'portrait');
  y = 18;

  // Aggregate Top Diseases & Top States
  const diseaseAgg = new Map<string, { alerts: number; cases: number; deaths: number }>();
  const stateAgg = new Map<string, { alerts: number; cases: number; deaths: number }>();
  for (const r of input.records) {
    const d = diseaseAgg.get(r.disease) ?? { alerts: 0, cases: 0, deaths: 0 };
    d.alerts += 1;
    d.cases += r.cases ?? 0;
    d.deaths += r.deaths ?? 0;
    diseaseAgg.set(r.disease, d);

    const s = stateAgg.get(r.state) ?? { alerts: 0, cases: 0, deaths: 0 };
    s.alerts += 1;
    s.cases += r.cases ?? 0;
    s.deaths += r.deaths ?? 0;
    stateAgg.set(r.state, s);
  }

  const topDiseases = [...diseaseAgg.entries()]
    .sort((a, b) => b[1].alerts - a[1].alerts || b[1].cases - a[1].cases)
    .slice(0, 8);
  const topStates = [...stateAgg.entries()]
    .sort((a, b) => b[1].alerts - a[1].alerts || b[1].cases - a[1].cases)
    .slice(0, 8);

  y = sectionHeading('04 · Burden Breakdown', 'Leading diseases and reporting States / UTs', y);

  const halfW = (contentW - 4) / 2;
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: pageW - (MARGIN + halfW) },
    head: [['Disease / Illness', 'Alerts', 'Cases', 'Deaths']],
    body:
      topDiseases.length > 0
        ? topDiseases.map(([name, m]) => [
            sanitizeExecutivePdfText(name),
            fmtNum(m.alerts),
            fmtNum(m.cases),
            fmtNum(m.deaths),
          ])
        : [['No records in scope', '0', '0', '0']],
    styles: { fontSize: 7.2, cellPadding: 1.8, textColor: INK },
    headStyles: { fillColor: BRAND, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: SURFACE_ALT },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
    tableWidth: halfW,
  });
  const afterLeftTable = doc.lastAutoTable?.finalY ?? y + 30;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN + halfW + 4, right: MARGIN },
    head: [['State / UT', 'Alerts', 'Cases', 'Deaths']],
    body:
      topStates.length > 0
        ? topStates.map(([name, m]) => [
            sanitizeExecutivePdfText(name),
            fmtNum(m.alerts),
            fmtNum(m.cases),
            fmtNum(m.deaths),
          ])
        : [['No records in scope', '0', '0', '0']],
    styles: { fontSize: 7.2, cellPadding: 1.8, textColor: INK },
    headStyles: { fillColor: ACCENT, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: SURFACE_ALT },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
    tableWidth: halfW,
  });
  const afterRightTable = doc.lastAutoTable?.finalY ?? y + 30;
  y = Math.max(afterLeftTable, afterRightTable) + 7;

  // Priority Signals Table (top 10 by deaths, severity score, cases)
  y = sectionHeading('05 · Priority Signals', 'Top outbreak alerts requiring verification', y);
  const priorityRows = [...input.records]
    .sort(
      (a, b) =>
        (b.deaths ?? 0) - (a.deaths ?? 0) ||
        b.severityScore - a.severityScore ||
        (b.cases ?? 0) - (a.cases ?? 0)
    )
    .slice(0, 10);

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN },
    head: [['Record ID', 'Wk', 'Location', 'Disease', 'Cases', 'Deaths', 'Tier', 'Status']],
    body:
      priorityRows.length > 0
        ? priorityRows.map(r => [
            sanitizeExecutivePdfText(r.id),
            `W${r.weekNumber}`,
            sanitizeExecutivePdfText(`${r.district}, ${r.state}`),
            sanitizeExecutivePdfText(r.disease),
            fmtNum(r.cases),
            fmtNum(r.deaths),
            r.severity.toUpperCase(),
            sanitizeExecutivePdfText(r.isLateReported ? 'Late (null date)' : r.status),
          ])
        : [['—', '—', 'No matching records', '—', '0', '0', '—', '—']],
    styles: { fontSize: 6.9, cellPadding: 1.8, textColor: INK },
    headStyles: { fillColor: BRAND_DARK, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: SURFACE_ALT },
    columnStyles: {
      4: { halign: 'right' },
      5: { halign: 'right' },
    },
    tableWidth: contentW,
  });
  y = (doc.lastAutoTable?.finalY ?? y + 40) + 7;

  // Analyst Annotations Summary (when present)
  if (input.analystNotes && input.analystNotes.length > 0) {
    y = ensureSpace(32, y);
    y = sectionHeading('06 · Analyst Triage State', 'Local browser annotations in scope (non-official)', y);
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN, right: MARGIN },
      head: [['Record ID', 'Disposition', 'Notes', 'Latest Annotation']],
      body: input.analystNotes.slice(0, 6).map(n => [
        sanitizeExecutivePdfText(n.outbreakId),
        sanitizeExecutivePdfText(n.disposition),
        String(n.noteCount),
        sanitizeExecutivePdfText(
          `${n.latestAuthor}: ${n.latestNote.slice(0, 95)}${n.latestNote.length > 95 ? '...' : ''}`
        ),
      ]),
      styles: { fontSize: 6.9, cellPadding: 1.7, textColor: INK },
      headStyles: { fillColor: MUTED, textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: SURFACE_ALT },
      tableWidth: contentW,
    });
    y = (doc.lastAutoTable?.finalY ?? y + 25) + 7;
  }

  // Data Quality & Governance Box
  y = ensureSpace(34, y);
  y = sectionHeading(
    input.analystNotes && input.analystNotes.length > 0 ? '07 · Governance' : '06 · Governance',
    'Provenance, completeness & methodological boundaries',
    y
  );

  doc.setFillColor(...SURFACE_ALT);
  doc.setDrawColor(...DIVIDER);
  doc.setLineWidth(0.25);
  const govLines = [
    `Source coverage: ${input.audit ? `${input.audit.dateCoverage.reportingPeriod} (${input.audit.recordsExtracted} total records across ${input.audit.uniqueStates} States/UTs and ${input.audit.uniqueDistricts} districts).` : `IDSP 2026 weekly bulletins (${fmtNum(input.records.length)} records in active scope).`}`,
    'Zero fabrication policy: All late-reported records preserve reportingDate as null rather than coercing reporting lag to 0 days or copying onset dates.',
    'Separation of periods: IDSP Week 26 Maharashtra Pilot data is strictly isolated and never pooled into Weeks 1-13 totals. 2011 Census populations are not used for 2026 incidence per 100k.',
    'Co-occurrence caveat: Cross-week district-disease repeats reflect surveillance reporting co-occurrence, not confirmed linked transmission chains without lab genotyping.',
    'Official source status is never overwritten by local analyst triage actions or notes.',
  ];
  doc.roundedRect(MARGIN, y, contentW, 29, 1, 1, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...MUTED);
  let gy = y + 4.8;
  for (const line of govLines) {
    const wrapped = doc.splitTextToSize(sanitizeExecutivePdfText(`•  ${line}`), contentW - 6) as string[];
    doc.text(wrapped, MARGIN + 3, gy);
    gy += wrapped.length * 3.25 + 1.1;
  }

  // Running headers & footers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    if (p > 1) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...MUTED);
      doc.text(
        sanitizeExecutivePdfText(`AarogyNet Executive Intelligence Summary  ·  ${input.scopeLabel}`),
        MARGIN,
        10
      );
      doc.setDrawColor(...DIVIDER);
      doc.setLineWidth(0.2);
      doc.line(MARGIN, 11.8, pw - MARGIN, 11.8);
    }
    doc.setDrawColor(...DIVIDER);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, ph - 11.5, pw - MARGIN, ph - 11.5);
    doc.setFont('courier', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(
      sanitizeExecutivePdfText(`Status: Draft - Awaiting analyst review  ·  ${dateStamp}`),
      MARGIN,
      ph - 7.2
    );
    doc.text(`Page ${p} of ${totalPages}`, pw - MARGIN, ph - 7.2, { align: 'right' });
  }

  return {
    doc,
    filename: buildSafeFilename(input.scopeLabel, generatedAt),
    pageCount: totalPages,
    metrics: {
      alerts: kpis.totalSignals,
      cases: kpis.totalCases,
      deaths: kpis.totalDeaths,
      lateReported: kpis.lateReportedCount,
      statesAffected: kpis.statesAffected,
      districtsAffected: kpis.districtsAffected,
      cfrPercent: kpis.cfrPercent,
      medianLagDays: kpis.medianReportingLagDays,
    },
  };
}

/**
 * Builds and immediately triggers browser download of the Executive PDF Summary.
 */
export function downloadExecutiveSummaryPdf(
  input: ExecutivePdfInput
): { filename: string; pageCount: number; metrics: ExecutivePdfResult['metrics'] } {
  const result = buildExecutiveSummaryPdf(input);
  result.doc.save(result.filename);
  return {
    filename: result.filename,
    pageCount: result.pageCount,
    metrics: result.metrics,
  };
}

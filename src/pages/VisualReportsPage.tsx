import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileJson,
  FileText,
  Palette,
  Printer,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { getOutbreakRecordsSync } from '../services/surveillanceApi';
import {
  getDatasetRegistry,
  ncvbdcJeData,
  week26MhPilot,
} from '../services/researchDataService';
import {
  buildEcosystemHref,
  parseEcosystemParams,
} from '../services/provenanceService';
import {
  CLAIM_CATEGORY_META,
  EDITION_META,
  compileReport,
  type ReadingEdition,
  type ReportConfig,
  type ReportOrientation,
  type ReportScope,
} from '../utils/reportBuilder';
import { downloadReportPdf } from '../utils/reportPdfEngine';
import { ALL_REVIEW_STATUSES, type ReviewStatus } from '../utils/evidenceEngine';
import { OKABE_ITO_HEX, THEME_LIST, getTheme, type ThemeId } from '../theme/designTokens';
import { useTheme } from '../theme/ThemeProvider';
import { formatNumber } from '../utils/format';
import { EditorialPageHeader } from '../components/EditorialPrimitives';

export function VisualReportsPage() {
  const { themeId: globalThemeId, setThemeId: setGlobalThemeId } = useTheme();
  const [searchParams] = useSearchParams();
  const initialCtx = useMemo(() => parseEcosystemParams(searchParams), [searchParams]);
  const outbreaks = getOutbreakRecordsSync();
  const registry = useMemo(() => getDatasetRegistry(), []);

  const initialScope: ReportScope =
    initialCtx.scope ??
    (initialCtx.period === 'w26-pilot'
      ? 'mh-w26-pilot'
      : initialCtx.state === 'Maharashtra'
        ? 'mh-w1-w8'
        : 'india-w1-w8');

  const linkedSignalId = searchParams.get('signal')?.trim() || null;

  const [title, setTitle] = useState(() => {
    if (linkedSignalId) return `Draft Story — Signal ${linkedSignalId}`;
    if (initialCtx.district) return `${initialCtx.district} Public Health Story`;
    if (initialCtx.state) return `${initialCtx.state} Public Health Story`;
    return 'AarogyNet Public Health Story';
  });
  const [scope, setScope] = useState<ReportScope>(initialScope);
  const [stateFilter, setStateFilter] = useState<string>(
    initialCtx.state || (initialScope !== 'india-w1-w8' ? 'Maharashtra' : 'ALL')
  );
  const [districtFilter, setDistrictFilter] = useState<string>(initialCtx.district || 'ALL');
  const [diseaseFilter, setDiseaseFilter] = useState<string>(initialCtx.disease || 'ALL');
  const [edition, setEdition] = useState<ReadingEdition>(initialCtx.edition || 'research');
  const [reportThemeId, setReportThemeId] = useState<ThemeId>(globalThemeId);
  const [orientation, setOrientation] = useState<ReportOrientation>('portrait-plus-landscape-tables');
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>('Draft');
  const [includeWideTable, setIncludeWideTable] = useState(true);
  const [includeEnvironmentalContext, setIncludeEnvironmentalContext] = useState(true);
  const [includeHistoricalJe, setIncludeHistoricalJe] = useState(true);
  const [includeEvidenceOptions, setIncludeEvidenceOptions] = useState(true);
  const [includeGlossary, setIncludeGlossary] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [expandedClaimId, setExpandedClaimId] = useState<string | null>('CLM-OBS-01');

  const states = useMemo(
    () => Array.from(new Set(outbreaks.map(r => r.state))).sort(),
    [outbreaks]
  );

  const districts = useMemo(() => {
    if (scope === 'mh-w26-pilot') {
      return Array.from(new Set(week26MhPilot.records.map(r => r.district_name))).sort();
    }
    const base =
      scope === 'mh-w1-w8'
        ? outbreaks.filter(r => r.state === 'Maharashtra')
        : stateFilter === 'ALL'
          ? outbreaks
          : outbreaks.filter(r => r.state === stateFilter);
    return Array.from(new Set(base.map(r => r.district))).sort();
  }, [scope, stateFilter, outbreaks]);

  const diseases = useMemo(() => {
    const src =
      scope === 'mh-w26-pilot'
        ? week26MhPilot.records.map(r => r.disease_name)
        : outbreaks.map(r => r.disease);
    return Array.from(new Set(src)).sort();
  }, [scope, outbreaks]);

  const config: ReportConfig = useMemo(
    () => ({
      title: title.trim() || 'AarogyNet Outbreak Intelligence Report',
      scope,
      stateFilter: scope === 'india-w1-w8' ? stateFilter : 'Maharashtra',
      districtFilter,
      diseaseFilter,
      edition,
      themeId: reportThemeId,
      orientation,
      reviewStatus,
      includeWideTable,
      includeEnvironmentalContext,
      includeHistoricalJe,
      includeEvidenceOptions,
      includeGlossary,
    }),
    [
      title,
      scope,
      stateFilter,
      districtFilter,
      diseaseFilter,
      edition,
      reportThemeId,
      orientation,
      reviewStatus,
      includeWideTable,
      includeEnvironmentalContext,
      includeHistoricalJe,
      includeEvidenceOptions,
      includeGlossary,
    ]
  );

  const report = useMemo(
    () =>
      compileReport({
        config,
        outbreaks,
        week26Pilot: week26MhPilot,
        jeData: ncvbdcJeData,
        registry,
      }),
    [config, outbreaks, registry]
  );

  const activeTheme = useMemo(() => getTheme(reportThemeId), [reportThemeId]);

  const jeChartRows = useMemo(() => {
    if (!report.historicalJe) return [];
    return report.historicalJe.years.map(year => {
      const row: Record<string, string | number | null> = { year };
      for (const st of report.historicalJe!.states) {
        const pt = st.series.find(p => p.year === year);
        row[st.state] = pt ? pt.cases : null;
      }
      return row;
    });
  }, [report.historicalJe]);

  const handleDownloadPdf = () => {
    try {
      const result = downloadReportPdf(report);
      setStatusMessage(`Exported ${result.filename} (${result.pageCount} pages, vector PDF with high-DPI charts).`);
    } catch (err) {
      setStatusMessage(
        `PDF export error: ${err instanceof Error ? err.message : 'Unable to generate PDF.'}`
      );
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aarogynet-${config.scope}-${config.edition}-report.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Exported structured report JSON.');
  };

  const handleScopeChange = (nextScope: ReportScope) => {
    setScope(nextScope);
    setDistrictFilter('ALL');
    setDiseaseFilter('ALL');
    if (nextScope !== 'india-w1-w8') setStateFilter('Maharashtra');
    else setStateFilter('ALL');
  };

  const proseClass = edition === 'simple' ? 'font-simple-prose text-[15px] leading-relaxed' : 'text-sm leading-relaxed';

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6 lg:py-8">
      <div className="no-print">
        {linkedSignalId && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded border border-[#E5CA99] bg-[#FBF3E4] px-4 py-2.5 text-xs text-[#5C3600]">
            <span>
              <strong>Draft initiated from statistical signal:</strong>{' '}
              <span className="font-mono font-semibold">{linkedSignalId}</span>. Status is set to{' '}
              <strong>Draft</strong> pending epidemiologist review — never publish an unverified
              statistical signal as a confirmed outbreak story.
            </span>
            <Link
              to={`/signals/${encodeURIComponent(linkedSignalId)}`}
              className="font-display font-semibold text-[#5C3600] underline underline-offset-2 hover:text-[#1C242B]"
            >
              Return to signal
            </Link>
          </div>
        )}
        <EditorialPageHeader
          index="03"
          kicker="Story engine"
          meta="13-part narrative · Vector PDF publishing"
          title="Public health story engine"
          description="Build structured outbreak stories in Simple, Student, or Research editions with strictly identical verified figures, epistemic claim labels, and downloadable A4 PDF reports."
          actions={
            <>
              <Link
                to={buildEcosystemHref('atlas', {
                  state: stateFilter !== 'ALL' ? stateFilter : null,
                  district: districtFilter !== 'ALL' ? districtFilter : null,
                  disease: diseaseFilter !== 'ALL' ? diseaseFilter : null,
                })}
                className="an-btn-secondary"
              >
                Open atlas
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                to={buildEcosystemHref('evidence', {
                  state: stateFilter !== 'ALL' ? stateFilter : null,
                  district: districtFilter !== 'ALL' ? districtFilter : null,
                  disease: diseaseFilter !== 'ALL' ? diseaseFilter : null,
                  period: scope === 'mh-w26-pilot' ? 'w26-pilot' : 'w1-w8',
                })}
                className="an-btn-secondary"
              >
                Inspect evidence
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="an-btn-secondary"
              >
                <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                JSON
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="an-btn-secondary"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print A4
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="an-btn-primary"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download PDF
              </button>
            </>
          }
        />
      </div>

      {/* Story Section Jump Stepper */}
      <nav aria-label="Story sections" className="no-print mt-4 flex flex-wrap gap-1.5 text-xs">
        {[
          { id: 'story-cover', label: '01 Cover' },
          { id: 'story-summary', label: '02 Findings' },
          { id: 'story-claims', label: '03 Claim types (6)' },
          { id: 'story-distribution', label: '04 Distribution' },
          { id: 'story-evidence', label: '05 Evidence & sources' },
        ].map(sec => (
          <a
            key={sec.id}
            href={`#${sec.id}`}
            className="rounded border border-[var(--an-divider)] bg-[var(--an-surface)] px-2.5 py-1 font-medium text-[var(--an-ink-muted)] transition-colors hover:border-[var(--an-brand)] hover:text-[var(--an-brand)]"
          >
            {sec.label}
          </a>
        ))}
      </nav>

      {statusMessage && (
        <div
          role="status"
          className="no-print mt-4 rounded border border-[var(--an-teal-border)] bg-[var(--an-teal-tint)] px-3.5 py-2.5 text-xs font-medium text-[var(--an-teal-ink)]"
        >
          {statusMessage}
        </div>
      )}

      {/* Builder Controls + Live Multipage Preview Grid */}
      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[336px_1fr]">
        {/* Left Sidebar Configuration */}
        <aside className="an-panel no-print space-y-4 p-4 lg:sticky lg:top-20 lg:self-start">
          <div className="flex items-center justify-between border-b border-[var(--an-divider)] pb-2.5">
            <h2 className="font-editorial text-sm font-bold text-[var(--an-ink)]">
              Report configuration
            </h2>
            <Link
              to="/palette"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--an-brand)] hover:underline"
            >
              <Palette className="h-3 w-3" aria-hidden="true" />
              Palettes
            </Link>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block font-semibold text-[var(--an-ink)]">
              Report Title
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1.5 font-normal text-[var(--an-ink)]"
              />
            </label>

            <label className="block font-semibold text-[var(--an-ink)]">
              Dataset Scope (Kept Separate)
              <select
                value={scope}
                onChange={e => handleScopeChange(e.target.value as ReportScope)}
                className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1.5 font-normal text-[var(--an-ink)]"
              >
                <option value="india-w1-w8">India — IDSP 2026 Weeks 1–13 (N=529)</option>
                <option value="mh-w1-w8">Maharashtra — IDSP 2026 Weeks 1–13</option>
                <option value="mh-w26-pilot">Maharashtra — Week 26 Pilot (Separate, N=6)</option>
              </select>
            </label>

            {scope === 'india-w1-w8' && (
              <label className="block font-semibold text-[var(--an-ink)]">
                State / UT Filter
                <select
                  value={stateFilter}
                  onChange={e => {
                    setStateFilter(e.target.value);
                    setDistrictFilter('ALL');
                  }}
                  className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1.5 font-normal text-[var(--an-ink)]"
                >
                  <option value="ALL">All States &amp; UTs</option>
                  {states.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="block font-semibold text-[var(--an-ink)]">
                District
                <select
                  value={districtFilter}
                  onChange={e => setDistrictFilter(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2 py-1.5 font-normal text-[var(--an-ink)]"
                >
                  <option value="ALL">All</option>
                  {districts.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>

              <label className="block font-semibold text-[var(--an-ink)]">
                Disease
                <select
                  value={diseaseFilter}
                  onChange={e => setDiseaseFilter(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2 py-1.5 font-normal text-[var(--an-ink)]"
                >
                  <option value="ALL">All</option>
                  {diseases.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
            </div>

            {/* 3 Reading Editions */}
            <div>
              <span className="font-semibold text-[var(--an-ink)]">Reading Edition</span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(['simple', 'student', 'research'] as ReadingEdition[]).map(ed => (
                  <button
                    key={ed}
                    type="button"
                    aria-pressed={edition === ed}
                    onClick={() => setEdition(ed)}
                    className={`rounded border px-2 py-1.5 text-center text-[11px] font-semibold transition-colors ${
                      edition === ed
                        ? 'border-[var(--an-brand)] bg-[var(--an-brand)] text-white'
                        : 'border-[var(--an-divider)] bg-[var(--an-canvas)] text-[var(--an-ink)] hover:border-[var(--an-control-border)]'
                    }`}
                  >
                    {ed === 'simple' ? 'Simple' : ed === 'student' ? 'Student' : 'Research'}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[10px] text-[var(--an-ink-muted)]">
                {EDITION_META[edition].ages} · {EDITION_META[edition].fontNote}
              </p>
            </div>

            <label className="block font-semibold text-[var(--an-ink)]">
              Report Colour Theme
              <select
                value={reportThemeId}
                onChange={e => {
                  const id = e.target.value as ThemeId;
                  setReportThemeId(id);
                  setGlobalThemeId(id);
                }}
                className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1.5 font-normal text-[var(--an-ink)]"
              >
                {THEME_LIST.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>

            <label className="block font-semibold text-[var(--an-ink)]">
              PDF Page Format
              <select
                value={orientation}
                onChange={e => setOrientation(e.target.value as ReportOrientation)}
                className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1.5 font-normal text-[var(--an-ink)]"
              >
                <option value="portrait-plus-landscape-tables">A4 Portrait + Landscape Wide Tables</option>
                <option value="portrait">A4 Portrait Only</option>
              </select>
            </label>

            <label className="block font-semibold text-[var(--an-ink)]">
              Human Review Status
              <select
                value={reviewStatus}
                onChange={e => setReviewStatus(e.target.value as ReviewStatus)}
                className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1.5 font-normal text-[var(--an-ink)]"
              >
                {ALL_REVIEW_STATUSES.map(st => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </label>

            <fieldset className="space-y-1.5 border-t border-[var(--an-divider)] pt-3">
              <legend className="font-semibold text-[var(--an-ink)]">Optional Sections</legend>
              <label className="flex items-center gap-2 font-normal text-[var(--an-ink)]">
                <input type="checkbox" checked={includeHistoricalJe} onChange={e => setIncludeHistoricalJe(e.target.checked)} />
                NCVBDC JE Trend (2018–2026P)
              </label>
              <label className="flex items-center gap-2 font-normal text-[var(--an-ink)]">
                <input type="checkbox" checked={includeEnvironmentalContext} onChange={e => setIncludeEnvironmentalContext(e.target.checked)} />
                Environmental &amp; WASH Context
              </label>
              <label className="flex items-center gap-2 font-normal text-[var(--an-ink)]">
                <input type="checkbox" checked={includeEvidenceOptions} onChange={e => setIncludeEvidenceOptions(e.target.checked)} />
                Evidence-Based Response Options
              </label>
              <label className="flex items-center gap-2 font-normal text-[var(--an-ink)]">
                <input type="checkbox" checked={includeGlossary} onChange={e => setIncludeGlossary(e.target.checked)} />
                Edition-Matched Glossary
              </label>
              <label className="flex items-center gap-2 font-normal text-[var(--an-ink)]">
                <input type="checkbox" checked={includeWideTable} onChange={e => setIncludeWideTable(e.target.checked)} />
                Annex A: Record Data Table
              </label>
            </fieldset>
          </div>
        </aside>

        {/* Right: Live Multipage Web Report Preview */}
        <div className="space-y-5">
          {/* Page 1: Cover Preview */}
          <article id="story-cover" className="an-panel overflow-hidden">
            <div
              className="p-7 md:p-10"
              style={{
                backgroundColor: activeTheme.palette.reportCoverBg,
                color: activeTheme.palette.reportCoverInk,
              }}
            >
              <div
                className="font-mono text-[11px] font-medium tracking-wide"
                style={{ color: activeTheme.palette.reportCoverMuted }}
              >
                AarogyNet · Scientific intelligence publication · Cover
              </div>
              <h2 className="mt-3 font-editorial text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.08] tracking-[-0.025em]">
                {config.title}
              </h2>
              <p className="mt-2.5 text-sm" style={{ color: activeTheme.palette.reportCoverMuted }}>
                {report.scopeLabel} · {report.periodLabel}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px]" style={{ color: activeTheme.palette.reportCoverMuted }}>
                <span>{report.narrative.editionLabel} ({report.narrative.audienceLabel})</span>
                <span>·</span>
                <span>Theme: {activeTheme.name}</span>
                <span>·</span>
                <span>Status: {reviewStatus}</span>
              </div>
            </div>
            <div className="h-1" style={{ backgroundColor: activeTheme.palette.accent }} />

            <div className="p-6">
              <div className="grid grid-cols-2 divide-y divide-[var(--an-divider)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="px-4 py-2 first:pl-0">
                  <div className="text-xs font-medium text-[var(--an-ink-muted)]">Outbreak alerts</div>
                  <div className="an-kpi-value mt-1 text-3xl" style={{ color: activeTheme.palette.brand }}>
                    {formatNumber(report.metrics.alertCount)}
                  </div>
                </div>
                <div className="px-4 py-2">
                  <div className="text-xs font-medium text-[var(--an-ink-muted)]">Reported cases</div>
                  <div className="an-kpi-value mt-1 text-3xl text-[var(--an-ink)]">
                    {formatNumber(report.metrics.totalCases)}
                  </div>
                </div>
                <div className="px-4 py-2">
                  <div className="text-xs font-medium text-[var(--an-ink-muted)]">Reported deaths</div>
                  <div className="an-kpi-value mt-1 text-3xl text-[var(--an-crimson-ink)]">
                    {formatNumber(report.metrics.totalDeaths)}
                  </div>
                </div>
                <div className="px-4 py-2">
                  <div className="text-xs font-medium text-[var(--an-ink-muted)]">Districts</div>
                  <div className="an-kpi-value mt-1 text-3xl text-[var(--an-ink)]">
                    {formatNumber(report.metrics.districtsCount)}
                  </div>
                </div>
              </div>

              {report.nonAggregableWarning && (
                <div className="mt-4 flex items-start gap-2 rounded border border-[var(--an-amber-border)] bg-[var(--an-amber-tint)] p-3 text-xs text-[var(--an-amber-ink)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{report.nonAggregableWarning}</span>
                </div>
              )}
            </div>
          </article>

          {/* Page 2: Executive Summary, Why It Matters, Findings, Trend Chart */}
          <article id="story-summary" className="an-panel print-page-break space-y-5 p-6 md:p-7">
            <div className="flex items-baseline justify-between border-b border-[var(--an-ink)] pb-2">
              <h3 className="font-editorial text-lg font-bold text-[var(--an-ink)]">
                01. Executive summary &amp; key findings
              </h3>
              <span className="font-mono text-[11px] text-[var(--an-ink-muted)]">
                {report.narrative.editionLabel}
              </span>
            </div>

            <div className="rounded border border-[var(--an-brand-tint)] bg-[var(--an-brand-tint)]/70 p-4">
              <div className="font-mono text-[11px] font-medium text-[var(--an-brand)]">
                Why this topic matters
              </div>
              <p className={`mt-1 text-[var(--an-ink)] ${proseClass}`}>
                {report.narrative.whyThisMatters}
              </p>
            </div>

            <div className={`space-y-2.5 text-[var(--an-ink)] ${proseClass}`}>
              {report.narrative.executiveSummary.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>

            <ul className={`list-disc space-y-1.5 pl-5 text-[var(--an-ink)] ${proseClass}`}>
              {report.narrative.keyFindings.map((k, i) => (
                <li key={i}>{k}</li>
              ))}
            </ul>

            <div className="border-t border-[var(--an-divider)] pt-4">
              <h4 className="font-display text-base font-bold text-[var(--an-ink)]">
                02. Temporal Volume (Cases &amp; Alert Count)
              </h4>
              <div className="mt-3 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={report.weeklySeries} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid stroke={activeTheme.palette.divider} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: activeTheme.palette.inkMuted }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: activeTheme.palette.inkMuted }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: activeTheme.palette.inkMuted }} />
                    <Tooltip contentStyle={{ fontSize: '12px', borderColor: activeTheme.palette.divider }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar yAxisId="left" dataKey="cases" name="Reported Cases" fill={activeTheme.palette.brand} isAnimationActive={false} />
                    <Line yAxisId="right" type="monotone" dataKey="alerts" name="Alerts (N)" stroke={OKABE_ITO_HEX[3]} strokeWidth={2.5} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className={`space-y-2 border-t border-[var(--an-divider)] pt-4 text-[var(--an-ink-muted)] ${proseClass}`}>
              {report.narrative.interpretation.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </article>

          {/* Claim-Type Explanation Engine (6 Epistemic Categories) */}
          <article id="story-claims" className="an-panel print-page-break space-y-4 p-6 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--an-ink)] pb-2">
              <div>
                <h3 className="font-editorial text-lg font-bold text-[var(--an-ink)]">
                  Claim-type explanation engine
                </h3>
                <p className="text-xs text-[var(--an-ink-muted)]">
                  Explicitly separates observed facts, deterministic calculations, comparisons, scientific interpretations, hypotheses, and unknowns (correlation does not imply causation).
                </p>
              </div>
            </div>
            <div className="space-y-2.5">
              {report.claims.map(claim => {
                const meta = CLAIM_CATEGORY_META[claim.category];
                const isOpen = expandedClaimId === claim.id;
                return (
                  <div
                    key={claim.id}
                    className="rounded border p-3.5"
                    style={{ borderColor: meta.border, backgroundColor: meta.bg }}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedClaimId(isOpen ? null : claim.id)}
                      aria-expanded={isOpen}
                      className="flex w-full items-start justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <span
                          className="inline-flex items-center rounded-sm border bg-white/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide"
                          style={{ color: meta.color, borderColor: meta.border }}
                        >
                          {meta.label}
                        </span>
                        <p className={`mt-1.5 text-[var(--an-ink)] ${proseClass}`}>
                          {claim.statement}
                        </p>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="mt-1 h-4 w-4 shrink-0 text-[var(--an-ink-muted)]" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-[var(--an-ink-muted)]" aria-hidden="true" />
                      )}
                    </button>
                    {isOpen && (
                      <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-black/10 pt-2.5 text-[11.5px] text-[var(--an-ink-muted)] sm:grid-cols-2">
                        <div>
                          <strong className="text-[var(--an-ink)]">Basis:</strong> {claim.basis}
                        </div>
                        <div>
                          <strong className="text-[var(--an-ink)]">Causation &amp; Epistemic Note:</strong> {claim.causationNote}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </article>

          {/* Page 3: Disease & Geographic Tables */}
          <article id="story-distribution" className="an-panel print-page-break space-y-5 p-6 md:p-7">
            <h3 className="border-b border-[var(--an-ink)] pb-2 font-editorial text-lg font-bold text-[var(--an-ink)]">
              03. Disease &amp; geographic distribution
            </h3>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={report.diseaseBreakdown.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid stroke={activeTheme.palette.divider} strokeDasharray="3 3" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: activeTheme.palette.inkMuted }} />
                  <YAxis type="category" dataKey="disease" width={150} tick={{ fontSize: 11, fill: activeTheme.palette.ink }} />
                  <Tooltip contentStyle={{ fontSize: '12px', borderColor: activeTheme.palette.divider }} />
                  <Bar dataKey="alerts" name="Alerts" fill={activeTheme.palette.accent} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--an-ink)] text-xs font-semibold text-[var(--an-ink-muted)]">
                    <th className="py-2 pr-3">State / UT</th>
                    <th className="px-3 py-2 text-right">Alerts</th>
                    <th className="px-3 py-2 text-right">Districts</th>
                    <th className="px-3 py-2 text-right">Cases</th>
                    <th className="px-3 py-2 text-right">Deaths</th>
                    <th className="py-2 pl-3 text-right">Late / null date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--an-divider)]">
                  {report.stateBreakdown.slice(0, 14).map(s => (
                    <tr key={s.state}>
                      <td className="px-3 py-2 font-semibold text-[var(--an-ink)]">{s.state}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(s.alerts)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(s.districts)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(s.cases)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(s.deaths)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">{formatNumber(s.lateAlerts)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          {/* Optional Historical JE Preview */}
          {report.historicalJe && (
            <article className="an-panel print-page-break space-y-3 p-6 md:p-7">
              <h3 className="border-b border-[var(--an-ink)] pb-2 font-editorial text-lg font-bold text-[var(--an-ink)]">
                04. Historical context — NCVBDC JE (2018–2026P)
              </h3>
              <p className="text-xs text-[var(--an-ink-muted)]">{report.historicalJe.referenceNote}</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={jeChartRows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid stroke={activeTheme.palette.divider} strokeDasharray="3 3" />
                    <XAxis dataKey="year" tick={{ fontSize: 11, fill: activeTheme.palette.inkMuted }} />
                    <YAxis tick={{ fontSize: 11, fill: activeTheme.palette.inkMuted }} />
                    <Tooltip contentStyle={{ fontSize: '12px', borderColor: activeTheme.palette.divider }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    {report.historicalJe.states.map((st, idx) => (
                      <Line
                        key={st.state}
                        type="monotone"
                        dataKey={st.state}
                        name={st.state === 'West Bengal' ? 'West Bengal (null gaps)' : st.state}
                        stroke={OKABE_ITO_HEX[idx % 6]}
                        strokeWidth={st.state === 'Maharashtra' ? 2.8 : 2}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>
          )}

          {/* Evidence, Limitations, Glossary & References */}
          <article id="story-evidence" className="an-panel print-page-break space-y-5 p-6 md:p-7">
            {includeEvidenceOptions && (
              <div>
                <h3 className="border-b border-[var(--an-ink)] pb-2 font-editorial text-lg font-bold text-[var(--an-ink)]">
                  05. Evidence-based response options ({report.narrative.editionLabel})
                </h3>
                <div className="mt-3 space-y-2.5">
                  {report.responseOptions.map(opt => (
                    <div key={opt.id} className="rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] p-3.5">
                      <div className="font-display text-xs font-bold text-[var(--an-brand)]">{opt.category}</div>
                      <p className={`mt-1 text-[var(--an-ink)] ${proseClass}`}>
                        {edition === 'simple'
                          ? opt.simpleAction
                          : edition === 'student'
                            ? opt.studentAction
                            : opt.researchAction}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--an-ink-muted)]">{opt.evidenceBasis}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h3 className="border-b border-[var(--an-divider)] pb-2 font-display text-lg font-bold text-[var(--an-ink)]">
                Limitations &amp; Data Quality Disclosures
              </h3>
              <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--an-ink)]">
                {report.narrative.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>

            {report.glossary.length > 0 && (
              <div>
                <h3 className="border-b border-[var(--an-divider)] pb-2 font-display text-lg font-bold text-[var(--an-ink)]">
                  Glossary ({report.narrative.editionLabel})
                </h3>
                <dl className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {report.glossary.map(g => (
                    <div key={g.term} className="rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] p-3">
                      <dt className="font-display text-xs font-bold text-[var(--an-ink)]">{g.term}</dt>
                      <dd className={`mt-1 text-[var(--an-ink-muted)] ${edition === 'simple' ? 'font-simple-prose text-xs leading-relaxed' : 'text-xs leading-relaxed'}`}>
                        {edition === 'simple' ? g.simple : edition === 'student' ? g.student : g.research}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            <div>
              <h3 className="border-b border-[var(--an-divider)] pb-2 font-display text-lg font-bold text-[var(--an-ink)]">
                Verified Data Sources &amp; Official Links
              </h3>
              <ul className="mt-2.5 space-y-2 text-xs">
                {report.sources.map(src => (
                  <li key={src.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--an-divider)] pb-2">
                    <div>
                      <span className="font-mono text-[10px] font-semibold text-[var(--an-brand)]">{src.id}</span>{' '}
                      <span className="font-semibold text-[var(--an-ink)]">{src.title}</span>
                      <div className="text-[11px] text-[var(--an-ink-muted)]">{src.organization} · {src.referencePeriod}</div>
                    </div>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--an-brand)] hover:underline"
                    >
                      Source <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {includeWideTable && (
              <div className="flex items-center gap-2 rounded border border-[var(--an-divider)] bg-[var(--an-sidebar)] p-3 text-xs text-[var(--an-ink-muted)]">
                <FileText className="h-4 w-4 shrink-0 text-[var(--an-brand)]" aria-hidden="true" />
                <span>
                  PDF export includes <strong>Annex A</strong> ({Math.min(report.rows.length, 100)} of {report.rows.length} records formatted as{' '}
                  {orientation === 'portrait-plus-landscape-tables' ? 'A4 Landscape wide table' : 'A4 Portrait table'}).
                </span>
              </div>
            )}
          </article>
        </div>
      </div>
    </div>
  );
}

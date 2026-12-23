import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileDown,
  Filter,
  MessageSquarePlus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getExtractionAudit,
  getOutbreakRecordsSync,
  getWeeklySummaries,
} from '../services/surveillanceApi';
import { getDatasetRegistry, week26MhPilot } from '../services/researchDataService';
import { DataStatusBadge } from '../components/DataStatusBadge';
import { computeKpis, filterOutbreaks } from '../utils/analytics';
import { generateExplainableInsights } from '../utils/intelligence';
import {
  DISPOSITION_META,
  formatIsoDateIST,
  formatNumber,
  formatPercent,
  SEVERITY_META,
} from '../utils/format';
import {
  downloadExecutiveSummaryPdf,
  type ExecutiveAnalystNoteSummary,
} from '../utils/executivePdfEngine';
import { useAnalystState } from '../hooks/useAnalystState';
import {
  DispositionLabel,
  ProvenanceNote,
  SeverityLabel,
} from '../components/SeverityTag';
import { GlossaryTooltip } from '../components/Tooltip';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ExplainableInsightPanel } from '../components/ExplainableInsightPanel';
import { EditorialPageHeader } from '../components/EditorialPrimitives';
import type { EnrichedOutbreakRecord, TriageFilters } from '../types/surveillance';

const DEFAULT_FILTERS: TriageFilters = {
  search: '',
  week: 'all',
  state: 'all',
  district: 'all',
  disease: 'all',
  status: 'all',
  severity: 'all',
  reportingMode: 'all',
  disposition: 'all',
};

type SortKey =
  | 'severity'
  | 'id'
  | 'state'
  | 'district'
  | 'disease'
  | 'cases'
  | 'deaths'
  | 'startDateIso'
  | 'reportingDateIso'
  | 'status';

const PAGE_SIZE = 20;

export function OverviewPage() {
  const allRecords = getOutbreakRecordsSync();
  const weeklySummaries = getWeeklySummaries();
  const audit = getExtractionAudit();
  const {
    state: analystState,
    setDisposition,
    addNote,
    saveFilterPreset,
    deleteFilterPreset,
    logExport,
  } = useAnalystState();

  const [filters, setFilters] = useState<TriageFilters>(DEFAULT_FILTERS);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>('severity');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [presetName, setPresetName] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);

  const [ackTarget, setAckTarget] = useState<EnrichedOutbreakRecord | null>(null);
  const [noteTarget, setNoteTarget] = useState<EnrichedOutbreakRecord | null>(null);
  const [noteText, setNoteText] = useState('');
  const [pdfJustExported, setPdfJustExported] = useState(false);

  // Distinct dropdown options
  const stateOptions = useMemo(
    () => [...new Set(allRecords.map(r => r.state))].sort(),
    [allRecords]
  );
  const districtOptions = useMemo(() => {
    const base =
      filters.state === 'all'
        ? allRecords
        : allRecords.filter(r => r.state === filters.state);
    return [...new Set(base.map(r => r.district))].sort();
  }, [allRecords, filters.state]);
  const diseaseOptions = useMemo(
    () => [...new Set(allRecords.map(r => r.disease))].sort(),
    [allRecords]
  );
  const statusOptions = useMemo(
    () => [...new Set(allRecords.map(r => r.status))].sort(),
    [allRecords]
  );

  // Apply filters
  const filtered = useMemo(
    () => filterOutbreaks(allRecords, filters, analystState.records),
    [allRecords, filters, analystState.records]
  );

  const kpis = useMemo(() => computeKpis(filtered), [filtered]);
  const insights = useMemo(
    () => generateExplainableInsights(filtered, { maxItems: 4 }),
    [filtered]
  );

  // Weekly chart data reflects current filter (or full dataset if single week selected, still show all 8 for context)
  const weeklyChartData = useMemo(() => {
    return weeklySummaries.map(w => {
      const subset = filtered.filter(r => r.weekNumber === w.weekNumber);
      return {
        label: `Wk ${w.weekNumber}`,
        weekNumber: w.weekNumber,
        alerts: subset.length,
        cases: subset.reduce((s, r) => s + (r.cases ?? 0), 0),
        deaths: subset.reduce((s, r) => s + (r.deaths ?? 0), 0),
        period: w.periodLabel ?? '',
      };
    });
  }, [filtered, weeklySummaries]);

  const [chartMetric, setChartMetric] = useState<'alerts' | 'cases'>('alerts');

  // Sort
  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'severity':
          cmp =
            SEVERITY_META[a.severity].rank - SEVERITY_META[b.severity].rank ||
            a.severityScore - b.severityScore ||
            (a.deaths ?? 0) - (b.deaths ?? 0);
          break;
        case 'cases':
          cmp = (a.cases ?? -1) - (b.cases ?? -1);
          break;
        case 'deaths':
          cmp = (a.deaths ?? -1) - (b.deaths ?? -1);
          break;
        case 'startDateIso':
          cmp = (a.startDateIso ?? '').localeCompare(b.startDateIso ?? '');
          break;
        case 'reportingDateIso':
          cmp = (a.reportingDateIso ?? '').localeCompare(b.reportingDateIso ?? '');
          break;
        default:
          cmp = String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? ''));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const updateFilter = <K extends keyof TriageFilters>(key: K, value: TriageFilters[K]) => {
    setPage(1);
    setFilters(prev => {
      if (key === 'state') {
        return { ...prev, state: value, district: 'all' };
      }
      return { ...prev, [key]: value };
    });
  };

  const handleReset = () => {
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'state' || key === 'district' || key === 'disease' || key === 'id' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const activeFilterCount = Object.entries(filters).filter(
    ([k, v]) => v !== DEFAULT_FILTERS[k as keyof TriageFilters]
  ).length;

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 opacity-45" aria-hidden="true" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#1E4D6B]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#1E4D6B]" aria-hidden="true" />
    );
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    saveFilterPreset(presetName, filters);
    setPresetName('');
    setSavingPreset(false);
  };

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTarget || !noteText.trim()) return;
    addNote(noteTarget.id, noteText);
    setNoteText('');
    setNoteTarget(null);
  };

  const handleExportExecutivePdf = () => {
    const scopeParts: string[] = [];
    if (filters.state !== 'all') scopeParts.push(filters.state);
    if (filters.district !== 'all') scopeParts.push(filters.district);
    scopeParts.push(filters.week !== 'all' ? `IDSP Wk ${filters.week}` : 'IDSP Wk 1–13');
    if (filters.disease !== 'all') scopeParts.push(filters.disease);
    const scopeLabel = scopeParts.length > 1 ? scopeParts.join(' · ') : `All India · ${scopeParts[0]}`;

    const activeFilterBits: string[] = [];
    if (filters.search.trim()) activeFilterBits.push(`Search: "${filters.search.trim()}"`);
    if (filters.week !== 'all') activeFilterBits.push(`Week ${filters.week}`);
    if (filters.state !== 'all') activeFilterBits.push(`State: ${filters.state}`);
    if (filters.district !== 'all') activeFilterBits.push(`District: ${filters.district}`);
    if (filters.disease !== 'all') activeFilterBits.push(`Disease: ${filters.disease}`);
    if (filters.status !== 'all') activeFilterBits.push(`Status: ${filters.status}`);
    if (filters.severity !== 'all') activeFilterBits.push(`Severity: ${filters.severity}`);
    if (filters.reportingMode !== 'all') activeFilterBits.push(`Reporting: ${filters.reportingMode}`);
    if (filters.disposition !== 'all') activeFilterBits.push(`Triage: ${filters.disposition}`);

    const filteredIds = new Set(filtered.map(r => r.id));
    const analystNotes: ExecutiveAnalystNoteSummary[] = [];
    for (const [id, rec] of Object.entries(analystState.records)) {
      if (!filteredIds.has(id)) continue;
      if (rec.disposition === 'unreviewed' && rec.notes.length === 0) continue;
      const latest = rec.notes[rec.notes.length - 1];
      analystNotes.push({
        outbreakId: id,
        disposition: DISPOSITION_META[rec.disposition]?.label ?? rec.disposition,
        noteCount: rec.notes.length,
        latestNote: latest?.text ?? '',
        latestAuthor: latest?.authorLabel ?? 'Local analyst',
      });
    }

    const res = downloadExecutiveSummaryPdf({
      scopeLabel,
      filterSummary:
        activeFilterBits.length > 0
          ? activeFilterBits.join(' | ')
          : 'Unfiltered national dataset (IDSP Weeks 1–13, 2026)',
      records: filtered,
      weeklySummaries,
      audit,
      insights,
      analystNotes,
    });

    logExport(
      `Exported executive PDF summary (${res.metrics.alerts} alerts, ${res.pageCount} pages): ${res.filename}`
    );
    setPdfJustExported(true);
    window.setTimeout(() => setPdfJustExported(false), 2000);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6 lg:py-8">
      <EditorialPageHeader
        index="00"
        kicker="National surveillance desk"
        meta={`IDSP Wk 1–13 · ${audit.dateCoverage.reportingPeriod}`}
        title="Overview & signal triage"
        description={`Consolidated triage queue of ${formatNumber(audit.recordsExtracted)} outbreak alerts across ${audit.uniqueStates} States/UTs and ${audit.uniqueDistricts} districts. Analyst actions are stored locally and never modify official government status.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setSidebarOpen(v => !v)}
              className="an-btn-secondary"
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              {sidebarOpen ? 'Hide filters' : 'Show filters'}
              {activeFilterCount > 0 && (
                <span className="font-mono text-[11px] font-semibold text-[var(--an-brand)]">
                  ({activeFilterCount})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleExportExecutivePdf}
              disabled={filtered.length === 0}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[var(--an-brand)] bg-[#E6EFF4] px-[0.85rem] py-[0.45rem] font-display text-xs font-semibold text-[#14354A] transition-colors duration-150 hover:bg-[#1E4D6B] hover:text-white active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45"
            >
              {pdfJustExported ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {pdfJustExported ? 'PDF exported' : 'Export executive PDF'}
            </button>
            <Link to="/atlas" className="an-btn-primary">
              Open digital atlas
            </Link>
          </>
        }
      />

      {/* Editorial KPI Hairline Strip — honest separation of Observed, Derived, Unavailable */}
      <section
        aria-label="Key surveillance metrics"
        className="an-panel mt-5 grid grid-cols-2 gap-px overflow-hidden bg-[var(--an-divider)] md:grid-cols-4 xl:grid-cols-7"
      >
        <div className="bg-[var(--an-surface)] p-4">
          <span className="text-xs font-medium text-[var(--an-ink-muted)]">Outbreak signals</span>
          <div className="an-kpi-value mt-1.5 text-[28px] text-[var(--an-ink)]">
            {formatNumber(kpis.totalSignals)}
          </div>
          <div className="mt-1.5">
            <ProvenanceNote kind="observed" text="IDSP observed" />
          </div>
        </div>

        <div className="bg-[var(--an-surface)] p-4">
          <span className="text-xs font-medium text-[var(--an-ink-muted)]">Reported cases</span>
          <div className="an-kpi-value mt-1.5 text-[28px] text-[var(--an-ink)]">
            {formatNumber(kpis.totalCases)}
          </div>
          <div className="mt-1.5">
            <ProvenanceNote kind="observed" text={`${kpis.statesAffected} States/UTs`} />
          </div>
        </div>

        <div className="bg-[var(--an-surface)] p-4">
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-[var(--an-ink-muted)]">Reported deaths</span>
            <GlossaryTooltip
              term="Case Fatality Ratio (CFR)"
              definition="Derived as reported deaths divided by reported cases in the filtered set. Does not adjust for under-ascertainment or delayed mortality updates."
            />
          </div>
          <div
            className={`an-kpi-value mt-1.5 text-[28px] ${
              kpis.totalDeaths > 0 ? 'text-[var(--an-crimson-ink)]' : 'text-[var(--an-ink)]'
            }`}
          >
            {formatNumber(kpis.totalDeaths)}
          </div>
          <div className="mt-1.5">
            <ProvenanceNote kind="observed" text={`CFR ${formatPercent(kpis.cfrPercent, 2)}`} />
          </div>
        </div>

        <div className="bg-[var(--an-surface)] p-4">
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-[var(--an-ink-muted)]">Late-reported</span>
            <GlossaryTooltip
              term="Late-Reported Outbreak"
              definition="Records published under the PDF's 'Disease Outbreaks of Previous Weeks Reported Late' table. Source PDF omits the reporting date column for these rows."
            />
          </div>
          <div className="an-kpi-value mt-1.5 text-[28px] text-[var(--an-amber-ink)]">
            {formatNumber(kpis.lateReportedCount)}
          </div>
          <div className="mt-1.5">
            <ProvenanceNote kind="observed" text="No reporting date" />
          </div>
        </div>

        <div className="bg-[var(--an-surface)] p-4">
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-[var(--an-ink-muted)]">Repeat clusters</span>
            <GlossaryTooltip
              term="Repeat District–Disease Pairs"
              definition="Number of unique (State, District, Disease) combinations appearing 2 or more times in the filtered period. Analytical signal only — not confirmed transmission linkage."
            />
          </div>
          <div className="an-kpi-value mt-1.5 text-[28px] text-[var(--an-research-ink)]">
            {formatNumber(kpis.repeatClusterPairs)}
          </div>
          <div className="mt-1.5">
            <ProvenanceNote kind="derived" text="Derived metric" />
          </div>
        </div>

        <div className="bg-[var(--an-surface)] p-4">
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-[var(--an-ink-muted)]">Median lag</span>
            <GlossaryTooltip
              term="Reporting Lag"
              definition="Calendar days between Date of Start of Outbreak and Date of Reporting. Calculated only for regular-table records where both dates exist."
            />
          </div>
          <div className="an-kpi-value mt-1.5 text-[28px] text-[var(--an-brand)]">
            {kpis.medianReportingLagDays !== null
              ? `${kpis.medianReportingLagDays}d`
              : 'N/A'}
          </div>
          <div className="mt-1.5">
            <ProvenanceNote
              kind="derived"
              text={
                kpis.avgReportingLagDays !== null
                  ? `Mean ${kpis.avgReportingLagDays.toFixed(1)}d`
                  : 'No paired dates'
              }
            />
          </div>
        </div>

        <div className="hatch-pattern-bg col-span-2 p-4 xl:col-span-1">
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-[var(--an-ink-muted)]">Completeness</span>
            <GlossaryTooltip
              term="Reporting Completeness & Lead Time"
              definition="Not available in the attached 2026 IDSP PDF. Computing reporting completeness requires district-level denominator rosters of all expected reporting units, and detection lead time requires pre-alert timestamps."
            />
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-[var(--an-ink-muted)]">
            Not available
          </div>
          <div className="mt-1.5">
            <ProvenanceNote kind="unavailable" text="No denominator" />
          </div>
        </div>
      </section>

      {/* Main Content Grid: Optional Filter Sidebar + Chart & Table */}
      <div className={`mt-5 grid grid-cols-1 gap-5 ${sidebarOpen ? 'lg:grid-cols-[236px_1fr]' : ''}`}>
        {/* Collapsible Filter Sidebar */}
        {sidebarOpen && (
          <aside aria-label="Triage filters" className="an-panel self-start p-4">
            <div className="flex items-center justify-between border-b border-[var(--an-divider)] pb-2.5">
              <h2 className="font-editorial text-sm font-bold text-[var(--an-ink)]">
                Filters
              </h2>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E4D6B] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset all
                </button>
              )}
            </div>

            <div className="mt-3 space-y-3">
              <div>
                <label htmlFor="filter-week" className="block text-[11px] font-semibold text-[#4A5560]">
                  Time Period (IDSP Week)
                </label>
                <select
                  id="filter-week"
                  value={filters.week}
                  onChange={e => updateFilter('week', e.target.value)}
                  className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
                >
                  <option value="all">All weeks (Wk 1–13)</option>
                  {weeklySummaries.map(w => (
                    <option key={w.weekNumber} value={String(w.weekNumber)}>
                      Week {w.weekNumber} ({w.extractedCount} alerts)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter-state" className="block text-[11px] font-semibold text-[#4A5560]">
                  State / UT
                </label>
                <select
                  id="filter-state"
                  value={filters.state}
                  onChange={e => updateFilter('state', e.target.value)}
                  className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
                >
                  <option value="all">All States/UTs ({stateOptions.length})</option>
                  {stateOptions.map(s => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter-district" className="block text-[11px] font-semibold text-[#4A5560]">
                  District
                </label>
                <select
                  id="filter-district"
                  value={filters.district}
                  onChange={e => updateFilter('district', e.target.value)}
                  className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
                >
                  <option value="all">All Districts ({districtOptions.length})</option>
                  {districtOptions.map(d => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter-disease" className="block text-[11px] font-semibold text-[#4A5560]">
                  Disease / Illness
                </label>
                <select
                  id="filter-disease"
                  value={filters.disease}
                  onChange={e => updateFilter('disease', e.target.value)}
                  className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
                >
                  <option value="all">All Diseases ({diseaseOptions.length})</option>
                  {diseaseOptions.map(d => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter-severity" className="block text-[11px] font-semibold text-[#4A5560]">
                  Derived Severity Tier
                </label>
                <select
                  id="filter-severity"
                  value={filters.severity}
                  onChange={e => updateFilter('severity', e.target.value)}
                  className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
                >
                  <option value="all">All Tiers</option>
                  <option value="critical">Critical</option>
                  <option value="elevated">Elevated</option>
                  <option value="watchlist">Watchlist</option>
                  <option value="baseline">Baseline</option>
                </select>
              </div>

              <div>
                <label htmlFor="filter-status" className="block text-[11px] font-semibold text-[#4A5560]">
                  Official IDSP Status
                </label>
                <select
                  id="filter-status"
                  value={filters.status}
                  onChange={e => updateFilter('status', e.target.value)}
                  className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
                >
                  <option value="all">All Official Statuses</option>
                  {statusOptions.map(st => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter-reporting" className="block text-[11px] font-semibold text-[#4A5560]">
                  Reporting Table
                </label>
                <select
                  id="filter-reporting"
                  value={filters.reportingMode}
                  onChange={e => updateFilter('reportingMode', e.target.value)}
                  className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
                >
                  <option value="all">Regular &amp; late-reported</option>
                  <option value="on_time">Regular weekly table only</option>
                  <option value="late">Late-reported table only</option>
                </select>
              </div>

              <div>
                <label htmlFor="filter-disposition" className="block text-[11px] font-semibold text-[#4A5560]">
                  Analyst Review State
                </label>
                <select
                  id="filter-disposition"
                  value={filters.disposition}
                  onChange={e => updateFilter('disposition', e.target.value)}
                  className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
                >
                  <option value="all">All Review States</option>
                  <option value="unreviewed">Unreviewed</option>
                  <option value="acknowledged">Acknowledged</option>
                  <option value="escalated">Escalated</option>
                  <option value="false_positive">False positive</option>
                </select>
              </div>
            </div>

            {/* Saved Filter Presets */}
            <div className="mt-5 border-t border-[#DDD8CE] pt-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1C242B]">
                  <Bookmark className="h-3 w-3 text-[#1E4D6B]" aria-hidden="true" />
                  Saved Filters
                </span>
                <button
                  type="button"
                  onClick={() => setSavingPreset(v => !v)}
                  className="text-[11px] font-semibold text-[#1E4D6B] hover:underline"
                >
                  {savingPreset ? 'Cancel' : 'Save current'}
                </button>
              </div>

              {savingPreset && (
                <form onSubmit={handleSavePreset} className="mt-2 flex gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={e => setPresetName(e.target.value)}
                    placeholder="Preset name..."
                    aria-label="Filter preset name"
                    className="min-w-0 flex-1 rounded border border-[#6E7780] bg-white px-2 py-1 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded bg-[#1E4D6B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#14354A]"
                  >
                    Save
                  </button>
                </form>
              )}

              <ul className="mt-2 space-y-1.5">
                {analystState.savedFilters.length === 0 ? (
                  <li className="text-xs text-[#4A5560]">No saved presets yet.</li>
                ) : (
                  analystState.savedFilters.map(preset => (
                    <li
                      key={preset.id}
                      className="flex items-center justify-between gap-1 rounded border border-[#DDD8CE] bg-[#F7F6F2] px-2 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setFilters(preset.filters);
                          setPage(1);
                        }}
                        className="min-w-0 flex-1 truncate text-left text-xs font-medium text-[#1C242B] hover:text-[#1E4D6B]"
                      >
                        {preset.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFilterPreset(preset.id)}
                        aria-label={`Delete preset ${preset.name}`}
                        className="shrink-0 rounded p-0.5 text-[#4A5560] hover:text-[#881C24]"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </aside>
        )}

        {/* Right Column: Weekly Trend Chart + Triage Queue Table */}
        <div className="min-w-0 space-y-5">
          {/* Compact Weekly Spark-Bar Chart */}
          <section aria-label="Weekly observed trend" className="an-panel p-4 lg:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-editorial text-base font-bold text-[var(--an-ink)]">
                  Weekly surveillance volume
                </h2>
                <p className="text-xs text-[var(--an-ink-muted)]">
                  Observed counts · Click any week bar to isolate that reporting window.
                </p>
              </div>
              <div className="inline-flex shrink-0 rounded border border-[#6E7780] bg-[#F7F6F2] p-0.5">
                <button
                  type="button"
                  onClick={() => setChartMetric('alerts')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                    chartMetric === 'alerts'
                      ? 'bg-[#1E4D6B] text-white'
                      : 'text-[#4A5560] hover:text-[#1C242B]'
                  }`}
                >
                  Alerts
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('cases')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                    chartMetric === 'cases'
                      ? 'bg-[#1E4D6B] text-white'
                      : 'text-[#4A5560] hover:text-[#1C242B]'
                  }`}
                >
                  Cases
                </button>
              </div>
            </div>
            <div className="mt-3 h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DDD8CE" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#4A5560' }}
                    axisLine={{ stroke: '#DDD8CE' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#4A5560' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #6E7780',
                      borderRadius: '4px',
                      fontSize: '12px',
                    }}
                    formatter={(val) => [
                      formatNumber(Number(val ?? 0)),
                      chartMetric === 'alerts' ? 'Reported Alerts' : 'Reported Cases',
                    ]}
                    labelFormatter={(label, payload) => {
                      const period = payload?.[0]?.payload?.period;
                      return period ? `${label} · ${period}` : String(label);
                    }}
                  />
                  <Bar
                    dataKey={chartMetric}
                    fill="#1E4D6B"
                    radius={[2, 2, 0, 0]}
                    cursor="pointer"
                    onClick={(entry) => {
                      const wkNum = (entry?.payload as { weekNumber?: number } | undefined)?.weekNumber;
                      if (!wkNum) return;
                      const wkStr = String(wkNum);
                      updateFilter('week', filters.week === wkStr ? 'all' : wkStr);
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <ExplainableInsightPanel insights={insights} defaultExpandedFirst={false} />

          {/* Searchable, Sortable, Paginated Triage Queue Table */}
          <section aria-label="Outbreak triage queue" className="an-panel overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[var(--an-divider)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-editorial text-base font-bold text-[var(--an-ink)]">
                  Signal triage queue
                </h2>
                <p className="text-xs text-[var(--an-ink-muted)]">
                  Showing {sorted.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, sorted.length)} of {formatNumber(sorted.length)} matching signals
                  {activeFilterCount > 0 ? ' (filtered)' : ''}
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--an-ink-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={filters.search}
                  onChange={e => updateFilter('search', e.target.value)}
                  placeholder="Search ID, district, disease, lab..."
                  aria-label="Search triage queue"
                  className="w-full rounded border border-[var(--an-control-border)] bg-[var(--an-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--an-ink)] placeholder:text-[var(--an-ink-subtle)] focus:bg-white"
                />
              </div>
            </div>

            {sorted.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="font-editorial text-base font-semibold text-[var(--an-ink)]">
                  No outbreak records match the current filters.
                </p>
                <p className="mt-1 text-xs text-[var(--an-ink-muted)]">
                  Try broadening the week, state, disease, or search term to restore results.
                </p>
                <button
                  type="button"
                  onClick={handleReset}
                  className="an-btn-primary mt-4"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset filters
                </button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--an-ink)] bg-[var(--an-canvas)]/70 text-[11px] font-semibold text-[var(--an-ink-muted)]">
                        <th className="px-2 py-2.5">
                          <button
                            type="button"
                            onClick={() => handleSort('severity')}
                            className="inline-flex items-center gap-1 hover:text-[var(--an-ink)]"
                          >
                            Severity {renderSortIcon('severity')}
                          </button>
                        </th>
                        <th className="px-2 py-2.5">
                          <button
                            type="button"
                            onClick={() => handleSort('id')}
                            className="inline-flex items-center gap-1 hover:text-[#1C242B]"
                          >
                            ID {renderSortIcon('id')}
                          </button>
                        </th>
                        <th className="px-2 py-2.5">
                          <button
                            type="button"
                            onClick={() => handleSort('state')}
                            className="inline-flex items-center gap-1 hover:text-[#1C242B]"
                          >
                            Location {renderSortIcon('state')}
                          </button>
                        </th>
                        <th className="px-2 py-2.5">
                          <button
                            type="button"
                            onClick={() => handleSort('disease')}
                            className="inline-flex items-center gap-1 hover:text-[#1C242B]"
                          >
                            Disease {renderSortIcon('disease')}
                          </button>
                        </th>
                        <th className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort('cases')}
                            className="inline-flex items-center gap-1 hover:text-[#1C242B]"
                          >
                            Cases {renderSortIcon('cases')}
                          </button>
                        </th>
                        <th className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort('deaths')}
                            className="inline-flex items-center gap-1 hover:text-[#1C242B]"
                          >
                            Deaths {renderSortIcon('deaths')}
                          </button>
                        </th>
                        <th className="px-2 py-2.5">
                          <button
                            type="button"
                            onClick={() => handleSort('startDateIso')}
                            className="inline-flex items-center gap-1 hover:text-[#1C242B]"
                          >
                            Onset {renderSortIcon('startDateIso')}
                          </button>
                        </th>
                        <th className="px-2 py-2.5">
                          <button
                            type="button"
                            onClick={() => handleSort('reportingDateIso')}
                            className="inline-flex items-center gap-1 hover:text-[#1C242B]"
                          >
                            Reported {renderSortIcon('reportingDateIso')}
                          </button>
                        </th>
                        <th className="px-2 py-2.5">Status</th>
                        <th className="px-2 py-2.5">Review</th>
                        <th className="px-2 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDD8CE]">
                      {pageRows.map(rec => {
                        const aRec = analystState.records[rec.id];
                        const disp = aRec?.disposition ?? 'unreviewed';
                        const noteCount = aRec?.notes.length ?? 0;
                        return (
                          <tr
                            key={rec.id}
                            className="transition-colors hover:bg-[#E6EFF4]/35"
                          >
                            <td className="px-2 py-2 whitespace-nowrap">
                              <SeverityLabel tier={rec.severity} showScore={rec.severityScore} />
                            </td>
                            <td className="px-2 py-2 font-mono text-[11px] font-medium text-[#1E4D6B] whitespace-nowrap">
                              <Link
                                to={`/investigation/${encodeURIComponent(rec.id)}`}
                                className="hover:underline"
                              >
                                {rec.id}
                              </Link>
                              {rec.isLateReported && (
                                <span className="ml-1 text-[9px] font-sans font-semibold text-[#8A5300]">
                                  LATE
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-2">
                              <div className="font-medium text-[#1C242B] leading-tight">{rec.district}</div>
                              <div className="text-[11px] text-[#4A5560] leading-tight">{rec.state}</div>
                            </td>
                            <td className="max-w-[140px] px-2 py-2 font-medium text-[#1C242B] leading-tight">
                              {rec.disease}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[#1C242B] whitespace-nowrap">
                              {rec.cases !== null ? formatNumber(rec.cases) : 'N/A'}
                            </td>
                            <td
                              className={`px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap ${
                                rec.deaths && rec.deaths > 0
                                  ? 'font-bold text-[#881C24]'
                                  : 'text-[#4A5560]'
                              }`}
                            >
                              {rec.deaths !== null ? formatNumber(rec.deaths) : 'N/A'}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2 text-[11px] text-[#1C242B]">
                              {formatIsoDateIST(rec.startDateIso)}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2 text-[11px] text-[#4A5560]">
                              {rec.reportingDateIso ? (
                                formatIsoDateIST(rec.reportingDateIso)
                              ) : (
                                <span className="italic text-[#8A5300]">Not recorded</span>
                              )}
                            </td>
                            <td className="px-2 py-2 text-[11px] text-[#1C242B] leading-tight">
                              {rec.status}
                            </td>
                            <td className="px-2 py-2 whitespace-nowrap">
                              <DispositionLabel disposition={disp} />
                              {noteCount > 0 && (
                                <span className="ml-1 font-mono text-[10px] text-[#4A5560]">
                                  ({noteCount})
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <Link
                                  to={`/investigation/${encodeURIComponent(rec.id)}`}
                                  title="Open investigation brief"
                                  aria-label={`Inspect ${rec.id}`}
                                  className="rounded border border-[#DDD8CE] bg-white p-1 text-[#1E4D6B] hover:border-[#1E4D6B] hover:bg-[#E6EFF4]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => setAckTarget(rec)}
                                  title="Acknowledge locally"
                                  aria-label={`Acknowledge ${rec.id}`}
                                  className="rounded border border-[#DDD8CE] bg-white p-1 text-[#2B6A5B] hover:border-[#2B6A5B] hover:bg-[#ECF4F1]"
                                >
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNoteTarget(rec);
                                    setNoteText('');
                                  }}
                                  title="Add analyst note"
                                  aria-label={`Add note to ${rec.id}`}
                                  className="rounded border border-[#DDD8CE] bg-white p-1 text-[#4A5560] hover:border-[#1E4D6B] hover:text-[#1E4D6B]"
                                >
                                  <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination bar */}
                <div className="flex flex-col items-center justify-between gap-2 border-t border-[#DDD8CE] bg-[#EFECE6]/45 px-4 py-2.5 sm:flex-row">
                  <span className="text-xs text-[#4A5560]">
                    Page <span className="font-mono font-semibold text-[#1C242B]">{safePage}</span> of{' '}
                    <span className="font-mono font-semibold text-[#1C242B]">{totalPages}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded border border-[#6E7780] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C242B] hover:bg-[#EFECE6] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded border border-[#6E7780] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C242B] hover:bg-[#EFECE6] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      {/* Compact Maharashtra Pilot & Verified Reference Strip (strictly separate from Wk 1–13 KPIs) */}
      <section
        aria-label="Maharashtra pilot and verified government research baselines"
        className="an-panel mt-5 p-4 lg:p-5"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-medium text-[var(--an-brand)]">
                Research integration · Audit cutoff Dec 2026
              </span>
              <DataStatusBadge status="Partially verified" compact />
            </div>
            <h2 className="mt-1 font-editorial text-base font-bold text-[var(--an-ink)]">
              Maharashtra pilot &amp; verified reference registry
            </h2>
            <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">
              Separate from Weeks 1–13 above: <strong>{week26MhPilot.records.length}</strong> extracted Maharashtra records from IDSP Week 26 ({week26MhPilot.reportingWindow}), NCVBDC JE/Dengue &amp; MCCD death audit, Census 2011 / LGD crosswalk, IMD/NASA POWER weather, WASH &amp; healthcare baselines across{' '}
              <strong>{getDatasetRegistry().length}</strong> registered official sources.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link to="/environment" className="an-btn-primary">
              Open MH &amp; environment
            </Link>
            <Link to="/data-quality?tab=registry" className="an-btn-secondary">
              Source registry ({getDatasetRegistry().length})
            </Link>
          </div>
        </div>
      </section>

      {/* Confirm Acknowledge Dialog */}
      <ConfirmDialog
        open={Boolean(ackTarget)}
        title="Acknowledge Outbreak Signal"
        description={
          ackTarget
            ? `Record your analyst acknowledgement for ${ackTarget.id} (${ackTarget.disease}, ${ackTarget.district})? This updates only your local browser review queue and does NOT alter the official IDSP status ("${ackTarget.status}").`
            : ''
        }
        confirmLabel="Acknowledge Locally"
        tone="brand"
        onClose={() => setAckTarget(null)}
        onConfirm={() => {
          if (ackTarget) setDisposition(ackTarget.id, 'acknowledged');
          setAckTarget(null);
        }}
      />

      {/* Quick Analyst Note Modal */}
      {noteTarget && (
        <div
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#1C242B]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-note-title"
          onClick={() => setNoteTarget(null)}
        >
          <form
            onSubmit={handleNoteSubmit}
            onClick={e => e.stopPropagation()}
            className="w-full max-w-md rounded border border-[#DDD8CE] bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="quick-note-title" className="font-serif text-base font-bold text-[#1C242B]">
                  Add Analyst Note
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-[#4A5560]">
                  {noteTarget.id} · {noteTarget.district}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                aria-label="Close note dialog"
                className="rounded p-1 text-[#4A5560] hover:bg-[#EFECE6]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <label htmlFor="quick-note-text" className="mt-3 block text-xs font-semibold text-[#1C242B]">
              Note (stored in local browser state only)
            </label>
            <textarea
              id="quick-note-text"
              rows={4}
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              placeholder="Document follow-up check, lab confirmation request, or local observation..."
              className="mt-1.5 w-full rounded border border-[#6E7780] bg-white px-3 py-2 text-xs text-[#1C242B]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="rounded border border-[#6E7780] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C242B] hover:bg-[#EFECE6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!noteText.trim()}
                className="rounded bg-[#1E4D6B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#14354A] disabled:opacity-45"
              >
                Save Note
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

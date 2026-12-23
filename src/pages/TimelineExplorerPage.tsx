import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Info,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getOutbreakRecordsSync,
  getWeeklySummaries,
} from '../services/surveillanceApi';
import {
  buildTimelineWeekSnapshot,
  generateExplainableInsights,
} from '../utils/intelligence';
import { formatIsoDateIST, formatNumber } from '../utils/format';
import { ProvenanceNote, SeverityLabel } from '../components/SeverityTag';
import { ExplainableInsightPanel } from '../components/ExplainableInsightPanel';
import { EditorialPageHeader } from '../components/EditorialPrimitives';

export function TimelineExplorerPage() {
  const allRecords = getOutbreakRecordsSync();
  const weeklySummaries = getWeeklySummaries();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialWeek = (() => {
    const p = Number(searchParams.get('week'));
    return Number.isInteger(p) && p >= 1 && p <= 13 ? p : 13;
  })();

  const [mode, setMode] = useState<'week' | 'range'>('week');
  const [activeWeek, setActiveWeek] = useState<number>(initialWeek);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [dateFrom, setDateFrom] = useState<string>('2025-12-29');
  const [dateTo, setDateTo] = useState<string>('2026-03-29');
  const [reportingFilter, setReportingFilter] = useState<'all' | 'on_time' | 'late'>('all');

  useEffect(() => {
    const p = Number(searchParams.get('week'));
    if (Number.isInteger(p) && p >= 1 && p <= 13 && p !== activeWeek) {
      setActiveWeek(p);
      setMode('week');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Controlled calm playback across Weeks 1–13
  useEffect(() => {
    if (!isPlaying) return;
    if (activeWeek >= 13) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setActiveWeek(w => {
        const next = Math.min(13, w + 1);
        setSearchParams({ week: String(next) }, { replace: true });
        return next;
      });
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [isPlaying, activeWeek, setSearchParams]);

  const selectWeek = (wk: number) => {
    const clamped = Math.max(1, Math.min(13, wk));
    setIsPlaying(false);
    setMode('week');
    setActiveWeek(clamped);
    setSearchParams({ week: String(clamped) }, { replace: true });
  };

  const weekOverviewChart = useMemo(
    () =>
      weeklySummaries.map(s => ({
        weekNumber: s.weekNumber,
        label: `Wk ${s.weekNumber}`,
        onTime: s.onTimeCount,
        late: s.lateReportedCount,
        cases: s.totalCases,
        period: s.periodLabel ?? '',
      })),
    [weeklySummaries]
  );

  const weekSnapshot = useMemo(
    () => buildTimelineWeekSnapshot(allRecords, weeklySummaries, activeWeek),
    [allRecords, weeklySummaries, activeWeek]
  );

  const activeRecords = useMemo(() => {
    let base =
      mode === 'week'
        ? allRecords.filter(r => r.weekNumber === activeWeek)
        : allRecords.filter(r => {
            if (!r.startDateIso) return false;
            return r.startDateIso >= dateFrom && r.startDateIso <= dateTo;
          });
    if (reportingFilter === 'on_time') base = base.filter(r => !r.isLateReported);
    if (reportingFilter === 'late') base = base.filter(r => r.isLateReported);
    return base.sort((a, b) => b.severityScore - a.severityScore || (b.cases ?? 0) - (a.cases ?? 0));
  }, [allRecords, mode, activeWeek, dateFrom, dateTo, reportingFilter]);

  const rangeTotals = useMemo(() => {
    const cases = activeRecords.reduce((s, r) => s + (r.cases ?? 0), 0);
    const deaths = activeRecords.reduce((s, r) => s + (r.deaths ?? 0), 0);
    const onTime = activeRecords.filter(r => !r.isLateReported).length;
    const late = activeRecords.filter(r => r.isLateReported).length;
    return {
      alerts: activeRecords.length,
      cases,
      deaths,
      onTime,
      late,
      states: new Set(activeRecords.map(r => r.state)).size,
      districts: new Set(activeRecords.map(r => `${r.state}::${r.district}`)).size,
    };
  }, [activeRecords]);

  const diseaseBreakdown = useMemo(() => {
    const map = new Map<string, { disease: string; alerts: number; cases: number }>();
    for (const r of activeRecords) {
      const cur = map.get(r.disease) ?? { disease: r.disease, alerts: 0, cases: 0 };
      cur.alerts += 1;
      cur.cases += r.cases ?? 0;
      map.set(r.disease, cur);
    }
    return [...map.values()].sort((a, b) => b.alerts - a.alerts || b.cases - a.cases).slice(0, 8);
  }, [activeRecords]);

  const stateBreakdown = useMemo(() => {
    const map = new Map<string, { state: string; alerts: number; cases: number }>();
    for (const r of activeRecords) {
      const cur = map.get(r.state) ?? { state: r.state, alerts: 0, cases: 0 };
      cur.alerts += 1;
      cur.cases += r.cases ?? 0;
      map.set(r.state, cur);
    }
    return [...map.values()].sort((a, b) => b.cases - a.cases || b.alerts - a.alerts).slice(0, 8);
  }, [activeRecords]);

  const insights = useMemo(
    () =>
      generateExplainableInsights(activeRecords, {
        periodLabel:
          mode === 'week'
            ? `IDSP Week ${activeWeek} (${weekSnapshot.periodLabel})`
            : `Onset ${formatIsoDateIST(dateFrom)} – ${formatIsoDateIST(dateTo)}`,
        maxItems: 2,
      }),
    [activeRecords, mode, activeWeek, weekSnapshot.periodLabel, dateFrom, dateTo]
  );

  const handleReset = () => {
    setIsPlaying(false);
    setMode('week');
    setActiveWeek(8);
    setReportingFilter('all');
    setDateFrom('2025-12-29');
    setDateTo('2026-02-22');
    setSearchParams({ week: '8' }, { replace: true });
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <EditorialPageHeader
        index="04"
        kicker="Temporal surveillance · IDSP Weeks 1–13 (2026)"
        title="Outbreak timeline explorer"
        description="Step week by week or inspect a custom onset date range to examine reporting shifts, on-time versus late-reported tables, and district–disease co-occurrences."
        actions={
          <>
            <div className="inline-flex rounded border border-[#6E7780] bg-[#EFECE6] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setMode('week');
                }}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  mode === 'week' ? 'bg-[#1E4D6B] text-white' : 'text-[#4A5560] hover:text-[#1C242B]'
                }`}
              >
                By reporting week
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setMode('range');
                }}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  mode === 'range' ? 'bg-[#1E4D6B] text-white' : 'text-[#4A5560] hover:text-[#1C242B]'
                }`}
              >
                Onset date range
              </button>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="an-btn-secondary inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </>
        }
      />

      {/* Week Scrubber or Custom Date Range */}
      <section aria-label="Timeline controls" className="an-panel mt-5 p-4">
        {mode === 'week' ? (
          <div className="space-y-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={activeWeek <= 1}
                  onClick={() => selectWeek(activeWeek - 1)}
                  aria-label="Previous reporting week"
                  className="an-btn-secondary inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isPlaying && activeWeek === 13) setActiveWeek(1);
                    setIsPlaying(p => !p);
                  }}
                  className="an-btn-primary inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      {activeWeek === 13 ? 'Replay Wk 1–13' : 'Step playback'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={activeWeek >= 13}
                  onClick={() => selectWeek(activeWeek + 1)}
                  aria-label="Next reporting week"
                  className="an-btn-secondary inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <div className="ml-2">
                  <span className="font-[var(--font-editorial)] text-base font-bold text-[#1C242B]">
                    Week {activeWeek}
                  </span>
                  <span className="ml-2 font-mono text-xs text-[#4A5560]">
                    {weekSnapshot.periodLabel}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="timeline-table-filter" className="text-[11px] font-semibold text-[#4A5560]">
                  Table:
                </label>
                <select
                  id="timeline-table-filter"
                  value={reportingFilter}
                  onChange={e => setReportingFilter(e.target.value as 'all' | 'on_time' | 'late')}
                  className="rounded border border-[#6E7780] bg-white px-2.5 py-1 text-xs text-[#1C242B]"
                >
                  <option value="all">Regular &amp; Late-Reported</option>
                  <option value="on_time">Regular Weekly Table Only</option>
                  <option value="late">Late-Reported Table Only</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] text-[#4A5560]">Wk 1</span>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={activeWeek}
                onChange={e => selectWeek(Number(e.target.value))}
                aria-label="Select IDSP reporting week"
                className="flex-1 accent-[#1E4D6B]"
              />
              <span className="font-mono text-[11px] text-[#4A5560]">Wk 8</span>
            </div>

            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekOverviewChart} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DDD8CE" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={{ stroke: '#DDD8CE' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #6E7780',
                      fontSize: '12px',
                    }}
                    labelFormatter={(lbl, payload) => {
                      const period = payload?.[0]?.payload?.period;
                      return period ? `${lbl} · ${period}` : String(lbl);
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="onTime"
                    name="Regular Table"
                    stackId="a"
                    fill="#1E4D6B"
                    cursor="pointer"
                    onClick={entry => {
                      const wk = (entry?.payload as { weekNumber?: number } | undefined)?.weekNumber;
                      if (wk) selectWeek(wk);
                    }}
                  >
                    {weekOverviewChart.map(entry => (
                      <Cell
                        key={`on-${entry.weekNumber}`}
                        fill={entry.weekNumber === activeWeek ? '#1E4D6B' : '#9EB6C6'}
                      />
                    ))}
                  </Bar>
                  <Bar
                    dataKey="late"
                    name="Late-reported table"
                    stackId="a"
                    fill="#E6A23C"
                    radius={[2, 2, 0, 0]}
                    cursor="pointer"
                    onClick={entry => {
                      const wk = (entry?.payload as { weekNumber?: number } | undefined)?.weekNumber;
                      if (wk) selectWeek(wk);
                    }}
                  >
                    {weekOverviewChart.map(entry => (
                      <Cell
                        key={`late-${entry.weekNumber}`}
                        fill={entry.weekNumber === activeWeek ? '#C6821E' : '#E5CA99'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label htmlFor="onset-from" className="block text-[11px] font-semibold text-[#4A5560]">
                Onset Start Date (From)
              </label>
              <input
                id="onset-from"
                type="date"
                value={dateFrom}
                min="2025-11-01"
                max={dateTo}
                onChange={e => setDateFrom(e.target.value)}
                className="mt-1 rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
              />
            </div>
            <div>
              <label htmlFor="onset-to" className="block text-[11px] font-semibold text-[#4A5560]">
                Onset Start Date (To)
              </label>
              <input
                id="onset-to"
                type="date"
                value={dateTo}
                min={dateFrom}
                max="2026-02-28"
                onChange={e => setDateTo(e.target.value)}
                className="mt-1 rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
              />
            </div>
            <div>
              <label htmlFor="range-table-filter" className="block text-[11px] font-semibold text-[#4A5560]">
                Reporting Table
              </label>
              <select
                id="range-table-filter"
                value={reportingFilter}
                onChange={e => setReportingFilter(e.target.value as 'all' | 'on_time' | 'late')}
                className="mt-1 rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
              >
                <option value="all">Regular &amp; Late-Reported</option>
                <option value="on_time">Regular Weekly Table Only</option>
                <option value="late">Late-Reported Table Only</option>
              </select>
            </div>
            <p className="text-xs text-[#4A5560]">
              Filters all {allRecords.length} records by reported <strong>Outbreak Start Date</strong> (earliest in source: 15 Nov 2025).
            </p>
          </div>
        )}
      </section>

      {/* Hairline-Divided Period KPI Strip */}
      <section aria-label="Selected period metrics" className="an-panel mt-5 overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-y divide-[#DDD8CE] md:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
          <div className="p-4">
            <span className="text-[11px] font-medium text-[#4A5560]">Alerts</span>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1C242B]">
              {rangeTotals.alerts}
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#4A5560]">
              {mode === 'week' && weekSnapshot.prevAlertsDelta !== null
                ? `${weekSnapshot.prevAlertsDelta >= 0 ? '+' : ''}${weekSnapshot.prevAlertsDelta} vs Wk ${activeWeek - 1}`
                : 'IDSP observed'}
            </div>
          </div>

          <div className="p-4">
            <span className="text-[11px] font-medium text-[#4A5560]">Reported cases</span>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1C242B]">
              {formatNumber(rangeTotals.cases)}
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#4A5560]">
              {mode === 'week' && weekSnapshot.prevCasesPctDelta !== null
                ? `${weekSnapshot.prevCasesPctDelta >= 0 ? '+' : ''}${weekSnapshot.prevCasesPctDelta}% vs Wk ${activeWeek - 1}`
                : 'IDSP observed'}
            </div>
          </div>

          <div className="p-4">
            <span className="text-[11px] font-medium text-[#4A5560]">Reported deaths</span>
            <div
              className={`an-kpi-value mt-1.5 text-2xl font-bold ${
                rangeTotals.deaths > 0 ? 'text-[var(--an-crimson-ink)]' : 'text-[#1C242B]'
              }`}
            >
              {rangeTotals.deaths}
            </div>
            <div className="mt-1"><ProvenanceNote kind="observed" text="PDF row sum" /></div>
          </div>

          <div className="p-4">
            <span className="text-[11px] font-medium text-[#4A5560]">Regular table</span>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1E4D6B]">
              {rangeTotals.onTime}
            </div>
            <div className="mt-1"><ProvenanceNote kind="observed" text="Has report date" /></div>
          </div>

          <div className="p-4">
            <span className="text-[11px] font-medium text-[#4A5560]">Late-reported</span>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[var(--an-amber-ink)]">
              {rangeTotals.late}
            </div>
            <div className="mt-1"><ProvenanceNote kind="observed" text="No report date" /></div>
          </div>

          <div className="p-4">
            <span className="text-[11px] font-medium text-[#4A5560]">Geography</span>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1C242B]">
              {rangeTotals.states} <span className="text-sm font-normal text-[#4A5560]">ST</span>
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#4A5560]">
              {rangeTotals.districts} active districts
            </div>
          </div>
        </div>
      </section>

      {/* Explainable insights for the active slice */}
      <div className="mt-4">
        <ExplainableInsightPanel
          insights={insights}
          title={
            mode === 'week'
              ? `Explainable Period Summary — Week ${activeWeek}`
              : 'Explainable Period Summary — Custom Onset Range'
          }
          subtitle="Descriptive observations derived strictly from the active time slice."
        />
      </div>

      {/* Disease & State Shift Charts */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="an-panel p-4">
          <h2 className="font-[var(--font-editorial)] text-base font-bold text-[#1C242B]">
            Top diseases (alerts)
          </h2>
          <p className="text-xs text-[#4A5560]">Leading conditions reported during the active period.</p>
          <div className="mt-3 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={diseaseBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#DDD8CE" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: '#4A5560' }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="disease"
                  width={135}
                  tick={{ fontSize: 10, fill: '#1C242B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #6E7780', fontSize: '12px' }} />
                <Bar dataKey="alerts" name="Alerts" fill="#1E4D6B" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="an-panel p-4">
          <h2 className="font-[var(--font-editorial)] text-base font-bold text-[#1C242B]">
            Top states / UTs (reported cases)
          </h2>
          <p className="text-xs text-[#4A5560]">Absolute reported cases — not population-adjusted rates.</p>
          <div className="mt-3 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stateBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#DDD8CE" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: '#4A5560' }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="state"
                  width={120}
                  tick={{ fontSize: 10, fill: '#1C242B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #6E7780', fontSize: '12px' }} />
                <Bar dataKey="cases" name="Cases" fill="#247C73" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Repeat District-Disease Co-occurrences in Week Mode */}
      {mode === 'week' && (
        <section aria-label="Cross-week repeat co-occurrences" className="an-panel mt-5 p-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-[var(--font-editorial)] text-base font-bold text-[#1C242B]">
                Repeat district–disease co-occurrences ({weekSnapshot.repeatCoOccurrences.length})
              </h2>
              <p className="text-xs text-[#4A5560]">
                District and disease combinations appearing in Week {activeWeek} that also appeared in an earlier week.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded border border-[var(--an-amber-border)] bg-[var(--an-amber-tint)] px-2.5 py-1 text-[11px] font-medium text-[var(--an-amber-ink)]">
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              Unlinked co-occurrences — verify sub-district details
            </span>
          </div>

          {weekSnapshot.repeatCoOccurrences.length === 0 ? (
            <p className="mt-3 text-xs text-[#4A5560]">
              {activeWeek === 1
                ? 'Week 1 is the opening baseline bulletin in this dataset — no prior weeks exist for comparison.'
                : 'No district–disease combinations in this week appeared in earlier weeks.'}
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {weekSnapshot.repeatCoOccurrences.map(item => (
                <div
                  key={`${item.state}-${item.district}-${item.disease}`}
                  className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-3 text-xs"
                >
                  <div className="font-semibold text-[#1C242B]">{item.disease}</div>
                  <div className="text-[#4A5560]">
                    {item.district}, {item.state}
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] text-[#3B5B78]">
                    Prior weeks: {item.priorWeekNumbers.map(w => `Wk ${w}`).join(', ')}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {item.currentWeekIds.map(id => (
                      <Link
                        key={id}
                        to={`/investigation/${encodeURIComponent(id)}`}
                        className="font-mono text-[10px] font-semibold text-[#1E4D6B] underline underline-offset-2"
                      >
                        {id}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Records Table */}
      <section aria-label="Records in selected timeline period" className="an-panel mt-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD8CE] px-4 py-3">
          <div>
            <h2 className="font-[var(--font-editorial)] text-base font-bold text-[#1C242B]">
              Source records ({activeRecords.length})
            </h2>
            <p className="text-xs text-[#4A5560]">
              Sorted by derived triage severity score descending. Click any ID for full provenance and field notes.
            </p>
          </div>
          {mode === 'week' && weekSnapshot.statesSubmitted !== null && (
            <div className="font-mono text-[11px] text-[#4A5560]">
              Cover sheet: {weekSnapshot.statesSubmitted} States/UTs reported ({weekSnapshot.nilReports ?? 0} NIL)
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DDD8CE] bg-[#EFECE6]/70 text-[11px] font-semibold text-[#4A5560]">
                <th className="px-3 py-2.5">Severity</th>
                <th className="px-3 py-2.5">Unique ID</th>
                <th className="px-3 py-2.5">Location</th>
                <th className="px-3 py-2.5">Disease</th>
                <th className="px-3 py-2.5 text-right">Cases</th>
                <th className="px-3 py-2.5 text-right">Deaths</th>
                <th className="px-3 py-2.5">Onset</th>
                <th className="px-3 py-2.5">Reported</th>
                <th className="px-3 py-2.5">Table</th>
                <th className="px-3 py-2.5 text-right">Brief</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD8CE]">
              {activeRecords.map(r => (
                <tr key={r.id} className="hover:bg-[#E6EFF4]/35">
                  <td className="px-3 py-2 whitespace-nowrap">
                    <SeverityLabel tier={r.severity} showScore={r.severityScore} />
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] font-medium text-[#1E4D6B] whitespace-nowrap">
                    <Link to={`/investigation/${encodeURIComponent(r.id)}`} className="hover:underline">
                      {r.id}
                    </Link>
                  </td>
                  <td className="px-3 py-2">
                    <span className="font-medium text-[#1C242B]">{r.district}</span>
                    <span className="text-[#4A5560]">, {r.state}</span>
                  </td>
                  <td className="px-3 py-2 font-medium text-[#1C242B]">{r.disease}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(r.cases)}</td>
                  <td className={`px-3 py-2 text-right font-mono tabular-nums ${(r.deaths ?? 0) > 0 ? 'font-bold text-[var(--an-crimson-ink)]' : 'text-[#4A5560]'}`}>
                    {formatNumber(r.deaths)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-[11px]">{formatIsoDateIST(r.startDateIso)}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-[11px] text-[#4A5560]">
                    {r.reportingDateIso ? formatIsoDateIST(r.reportingDateIso) : <span className="italic text-[var(--an-amber-ink)]">Not recorded</span>}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-[11px]">
                    {r.isLateReported ? (
                      <span className="font-semibold text-[var(--an-amber-ink)]">Late table</span>
                    ) : (
                      <span className="text-[var(--an-teal-ink)]">Regular</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Link
                      to={`/investigation/${encodeURIComponent(r.id)}`}
                      aria-label={`Open brief for ${r.id}`}
                      className="inline-flex rounded border border-[#DDD8CE] bg-white p-1 text-[#1E4D6B] hover:border-[#1E4D6B]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Calendar, Database, Layers } from 'lucide-react';
import { getOutbreakRecordsSync, getWeeklySummaries } from '../services/surveillanceApi';
import {
  dengueMortalityAudit,
  ncvbdcJeData,
  week26MhPilot,
} from '../services/researchDataService';
import { OKABE_ITO_HEX } from '../theme/designTokens';
import { useTheme } from '../theme/ThemeProvider';
import { formatNumber } from '../utils/format';
import { EditorialPageHeader } from '../components/EditorialPrimitives';
import idspHistoricalComparison from '../data/standardized/idsp-historical-comparison.json';

export function HistoricalIntelligencePage() {
  const { theme } = useTheme();
  const records = getOutbreakRecordsSync();
  const weekly = getWeeklySummaries();
  const [selectedState, setSelectedState] = useState<string>('ALL');

  const states = useMemo(
    () => Array.from(new Set(records.map(r => r.state))).sort(),
    [records]
  );

  // Build JE chart rows preserving null gaps strictly (West Bengal 2020–2026)
  const jeChartRows = useMemo(() => {
    return ncvbdcJeData.years.map(year => {
      const row: Record<string, string | number | null> = { year };
      for (const st of ncvbdcJeData.states) {
        const pt = st.series.find(p => p.year === year);
        row[st.state] = pt ? pt.cases : null;
      }
      return row;
    });
  }, []);

  // Build district recurrence & reporting-lag shift across W1–W8
  const districtRecurrence = useMemo(() => {
    const filtered = selectedState === 'ALL' ? records : records.filter(r => r.state === selectedState);
    const map = new Map<string, { state: string; district: string; weeks: Set<number>; alerts: number; cases: number; diseases: Set<string>; lags: number[] }>();
    for (const r of filtered) {
      const key = `${r.state}::${r.district}`;
      const entry = map.get(key) ?? {
        state: r.state,
        district: r.district,
        weeks: new Set<number>(),
        alerts: 0,
        cases: 0,
        diseases: new Set<string>(),
        lags: [],
      };
      entry.weeks.add(r.weekNumber);
      entry.alerts += 1;
      entry.cases += r.cases ?? 0;
      entry.diseases.add(r.disease);
      if (r.reportingLagDays !== null && r.reportingLagDays >= 0) {
        entry.lags.push(r.reportingLagDays);
      }
      map.set(key, entry);
    }
    return Array.from(map.values())
      .map(v => ({
        state: v.state,
        district: v.district,
        weeksCount: v.weeks.size,
        alerts: v.alerts,
        cases: v.cases,
        diseaseList: Array.from(v.diseases).slice(0, 3).join(', '),
        avgLag: v.lags.length ? Math.round((v.lags.reduce((a, b) => a + b, 0) / v.lags.length) * 10) / 10 : null,
      }))
      .sort((a, b) => b.weeksCount - a.weeksCount || b.alerts - a.alerts)
      .slice(0, 12);
  }, [records, selectedState]);

  const weeklyLagTrend = useMemo(() => {
    return weekly.map(w => {
      const weekRecs = records.filter(r => r.weekNumber === w.weekNumber);
      const lags = weekRecs.map(r => r.reportingLagDays).filter((v): v is number => v !== null && v >= 0);
      const sorted = [...lags].sort((a, b) => a - b);
      const medianLag =
        sorted.length === 0
          ? null
          : sorted.length % 2 === 0
            ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
            : sorted[Math.floor(sorted.length / 2)];
      return {
        week: `Wk ${w.weekNumber}`,
        alerts: w.extractedCount,
        lateAlerts: w.lateReportedCount,
        medianLag,
        cases: w.totalCases,
      };
    });
  }, [weekly, records]);

  const mhW1W8 = useMemo(() => {
    const mh = records.filter(r => r.state === 'Maharashtra');
    return {
      alerts: mh.length,
      cases: mh.reduce((s, r) => s + (r.cases ?? 0), 0),
      deaths: mh.reduce((s, r) => s + (r.deaths ?? 0), 0),
      districts: new Set(mh.map(r => r.district)).size,
    };
  }, [records]);

  const mhW26 = useMemo(() => {
    const recs = week26MhPilot.records;
    return {
      alerts: recs.length,
      cases: recs.reduce((s, r) => s + r.reported_cases, 0),
      deaths: recs.reduce((s, r) => s + r.reported_deaths, 0),
      districts: new Set(recs.map(r => r.district_name)).size,
    };
  }, []);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <EditorialPageHeader
        index="09"
        kicker="Longitudinal comparison · Observed archives kept separate"
        title="Historical outbreak intelligence"
        description="Multi-year Japanese Encephalitis trends (2018–2026P), IDSP cumulative 2022–2026 vector-chart comparison (through Week 13), dengue mortality reconciliation benchmarks, seasonal reporting-lag shifts, and district recurrence across IDSP 2026 Weeks 1–13."
        meta={
          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#4A5560]">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Verified cutoff: Dec 2026
          </span>
        }
      />

      {/* Explicit Incompatibility Notice */}
      <section className="mt-5 rounded border border-[var(--an-amber-border)] bg-[var(--an-amber-tint)] p-4 text-xs text-[var(--an-amber-ink)]">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--an-amber-ink)]" aria-hidden="true" />
          <div className="space-y-1 leading-relaxed">
            <strong>Surveillance definition &amp; non-aggregation rules:</strong>{' '}
            (1) IDSP Weeks 1–13 (winter/early-spring baseline, Dec 2025–Mar 2026) and the Week 26 Maharashtra Pilot (early monsoon, Jun 2026) are <strong>never summed</strong>.{' '}
            (2) Partial-year 2026 provisional dengue/JE counts cannot be ranked directly against full calendar years.{' '}
            (3) Blank West Bengal JE cells (2020–2026) remain strictly <span className="font-mono">null</span> (<span className="font-mono">NOT_REPORTED</span>).
          </div>
        </div>
      </section>

      {/* Non-Aggregable Period Comparison: Wk 1–13 vs Wk 26 MH */}
      <section className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="an-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold text-[var(--an-brand)]">
              Cohort A · Winter / early-spring baseline (separate)
            </span>
            <span className="font-mono text-[10px] text-[var(--an-teal-ink)]">Verified source</span>
          </div>
          <h2 className="mt-1 font-[var(--font-editorial)] text-base font-bold text-[var(--an-ink)]">
            Maharashtra — IDSP 2026 Weeks 1–13
          </h2>
          <p className="text-xs text-[var(--an-ink-muted)]">29 Dec 2025 – 29 Mar 2026</p>
          <div className="mt-4 grid grid-cols-4 divide-x divide-[var(--an-divider)] border-t border-[var(--an-divider)] pt-3">
            <div className="pr-2">
              <div className="text-[10px] text-[var(--an-ink-muted)]">Alerts</div>
              <div className="an-kpi-value text-xl font-bold text-[var(--an-ink)]">{mhW1W8.alerts}</div>
            </div>
            <div className="px-2">
              <div className="text-[10px] text-[var(--an-ink-muted)]">Districts</div>
              <div className="an-kpi-value text-xl font-bold text-[var(--an-ink)]">{mhW1W8.districts}</div>
            </div>
            <div className="px-2">
              <div className="text-[10px] text-[var(--an-ink-muted)]">Cases</div>
              <div className="an-kpi-value text-xl font-bold text-[var(--an-ink)]">{formatNumber(mhW1W8.cases)}</div>
            </div>
            <div className="pl-2">
              <div className="text-[10px] text-[var(--an-ink-muted)]">Deaths</div>
              <div className="an-kpi-value text-xl font-bold text-[var(--an-ink)]">{mhW1W8.deaths}</div>
            </div>
          </div>
        </div>

        <div className="an-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold text-[var(--an-amber-ink)]">
              Cohort B · Early monsoon pilot (separate)
            </span>
            <span className="font-mono text-[10px] text-[var(--an-amber-ink)]">Partially verified</span>
          </div>
          <h2 className="mt-1 font-[var(--font-editorial)] text-base font-bold text-[var(--an-ink)]">
            Maharashtra — IDSP 2026 Week 26
          </h2>
          <p className="text-xs text-[var(--an-ink-muted)]">{week26MhPilot.reportingWindow}</p>
          <div className="mt-4 grid grid-cols-4 divide-x divide-[var(--an-divider)] border-t border-[var(--an-divider)] pt-3">
            <div className="pr-2">
              <div className="text-[10px] text-[var(--an-ink-muted)]">Extracted</div>
              <div className="an-kpi-value text-xl font-bold text-[var(--an-ink)]">{mhW26.alerts}</div>
            </div>
            <div className="px-2">
              <div className="text-[10px] text-[var(--an-ink-muted)]">Districts</div>
              <div className="an-kpi-value text-xl font-bold text-[var(--an-ink)]">{mhW26.districts}</div>
            </div>
            <div className="px-2">
              <div className="text-[10px] text-[var(--an-ink-muted)]">Cases</div>
              <div className="an-kpi-value text-xl font-bold text-[var(--an-ink)]">{formatNumber(mhW26.cases)}</div>
            </div>
            <div className="pl-2">
              <div className="text-[10px] text-[var(--an-ink-muted)]">Deaths</div>
              <div className="an-kpi-value text-xl font-bold text-[var(--an-ink)]">{mhW26.deaths}</div>
            </div>
          </div>
          <p className="mt-2.5 text-[11px] text-[var(--an-amber-ink)]">
            Note: Headline reports 43 alerts nationally vs chart sum 58; ID 1042 absent between 1041 and 1043.
          </p>
        </div>
      </section>

      {/* Multi-Year NCVBDC JE Trend (Null Gaps Preserved) */}
      <section className="an-panel mt-6 p-5">
        <div className="flex flex-col gap-2 border-b border-[var(--an-divider)] pb-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-[var(--font-editorial)] text-base font-bold text-[var(--an-ink)]">
              Multi-year Japanese Encephalitis cases (2018 – Jul 2026P)
            </h2>
            <p className="text-xs text-[var(--an-ink-muted)]">
              {ncvbdcJeData.referenceNote}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-[var(--an-brand)]">
            <Database className="h-3 w-3" aria-hidden="true" />
            NCVBDC-JE-2018-2026
          </span>
        </div>

        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={jeChartRows} margin={{ top: 10, right: 20, left: 4, bottom: 8 }}>
              <CartesianGrid stroke={theme.palette.divider} strokeDasharray="3 3" />
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: theme.palette.inkMuted }} />
              <YAxis tick={{ fontSize: 11, fill: theme.palette.inkMuted }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: theme.palette.divider,
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              {ncvbdcJeData.states.map((st, idx) => (
                <Line
                  key={st.state}
                  type="monotone"
                  dataKey={st.state}
                  name={st.state === 'West Bengal' ? 'West Bengal (gaps = null)' : st.state}
                  stroke={OKABE_ITO_HEX[idx % 6]}
                  strokeWidth={st.state === 'Maharashtra' ? 2.8 : 2}
                  dot={{ r: 3 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Dengue Historical Benchmarks & MCCD vs NCVBDC Audit */}
      <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="an-panel p-5">
          <h2 className="font-[var(--font-editorial)] text-base font-bold text-[var(--an-ink)]">
            Vector-borne historical benchmarks (partial vs full years)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">
            Always verify reference window length before comparing bars.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--an-divider)] bg-[var(--an-sidebar)] text-[11px] font-semibold text-[var(--an-ink-muted)]">
                  <th className="px-3 py-2">Benchmark</th>
                  <th className="px-3 py-2">Window</th>
                  <th className="px-3 py-2 text-right">Cases</th>
                  <th className="px-3 py-2 text-right">Deaths</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--an-divider)]">
                {dengueMortalityAudit.historicalBenchmarks.map(b => (
                  <tr key={b.label}>
                    <td className="px-3 py-2 font-semibold text-[var(--an-ink)]">{b.label}</td>
                    <td className="px-3 py-2 text-[11px] text-[var(--an-ink-muted)]">{b.period}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(b.cases)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                      {b.deaths !== null ? formatNumber(b.deaths) : 'NOT REPORTED'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="an-panel p-5">
          <h2 className="font-[var(--font-editorial)] text-base font-bold text-[var(--an-ink)]">
            2023 dengue mortality reconciliation (NCVBDC vs MCCD)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--an-amber-ink)]">
            {dengueMortalityAudit.mortalityAudit2023.warning}
          </p>
          <div className="mt-3 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dengueMortalityAudit.mortalityAudit2023.rows}
                margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid stroke={theme.palette.divider} strokeDasharray="3 3" />
                <XAxis dataKey="region" tick={{ fontSize: 11, fill: theme.palette.inkMuted }} />
                <YAxis tick={{ fontSize: 11, fill: theme.palette.inkMuted }} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: theme.palette.divider }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="ncvbdcDeaths" name="NCVBDC Programme" fill={theme.palette.brand} isAnimationActive={false} />
                <Bar dataKey="mccdDeaths" name="MCCD Certified" fill={OKABE_ITO_HEX[3]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Weekly Reporting Lag Shifts + District Recurrence */}
      <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded border border-[var(--an-divider)] bg-[var(--an-surface)] p-5">
          <h2 className="font-display text-base font-bold text-[var(--an-ink)]">
            Weekly Alert Volume vs Late-Reported Records (W1–W13)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">
            Late-reported rows omit printed reporting dates (kept null, never counted as 0-day lag).
          </p>
          <div className="mt-3 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyLagTrend} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid stroke={theme.palette.divider} strokeDasharray="3 3" />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: theme.palette.inkMuted }} />
                <YAxis tick={{ fontSize: 11, fill: theme.palette.inkMuted }} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: theme.palette.divider }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="alerts" name="Total Alerts" fill={theme.palette.brand} isAnimationActive={false} />
                <Bar dataKey="lateAlerts" name="Late / Null Date" fill="#B8730A" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded border border-[var(--an-divider)] bg-[var(--an-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--an-ink)]">
                Recurring District Reporting (Co-Occurrence)
              </h2>
              <p className="text-xs text-[var(--an-ink-muted)]">
                Districts appearing across multiple weeks (not confirmed lab linkage).
              </p>
            </div>
            <select
              aria-label="Filter recurring districts by state"
              value={selectedState}
              onChange={e => setSelectedState(e.target.value)}
              className="rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1 text-xs text-[var(--an-ink)]"
            >
              <option value="ALL">All States / UTs</option>
              {states.map(st => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--an-divider)] bg-[var(--an-sidebar)] text-[10px] font-semibold uppercase tracking-wide text-[var(--an-ink-muted)]">
                  <th className="px-2.5 py-2">District</th>
                  <th className="px-2.5 py-2 text-right">Weeks</th>
                  <th className="px-2.5 py-2 text-right">Alerts</th>
                  <th className="px-2.5 py-2 text-right">Cases</th>
                  <th className="px-2.5 py-2 text-right">Avg Lag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--an-divider)]">
                {districtRecurrence.map(d => (
                  <tr key={`${d.state}-${d.district}`}>
                    <td className="px-2.5 py-2">
                      <div className="font-semibold text-[var(--an-ink)]">{d.district}</div>
                      <div className="text-[10px] text-[var(--an-ink-muted)]">{d.state} · {d.diseaseList}</div>
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-[var(--an-brand)]">
                      {d.weeksCount}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums">{d.alerts}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums">{formatNumber(d.cases)}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                      {d.avgLag !== null ? `${d.avgLag}d` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* IDSP 2022–2026 Cumulative Comparison (Vector-Bar Geometry through Week 13) */}
      {(() => {
        const wk13Snap = idspHistoricalComparison.weeklySnapshots.find(s => s.weekNumber === 13);
        if (!wk13Snap) return null;
        return (
          <section className="mt-6 rounded border border-[var(--an-divider)] bg-[var(--an-surface)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[var(--an-ink)]">
                  IDSP Cumulative Outbreaks by Year (2022–2026, through Week 13)
                </h2>
                <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">
                  Measured geometrically from embedded Page 2 PDF vector stacked bars (±1 alert rounding tolerance; no numeric table printed in source PDF). Week 13 2026 values reconcile with extracted Weeks 1–13 tables (delta = 0 across all 10 shown diseases).
                </p>
              </div>
              <span className="rounded border border-[var(--an-amber-border)] bg-[var(--an-amber-tint)] px-2.5 py-1 font-mono text-[10px] text-[var(--an-amber-ink)]">
                pdf_vector_bar_geometry (±1)
              </span>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--an-divider)] bg-[var(--an-sidebar)] text-[10px] font-semibold uppercase tracking-wide text-[var(--an-ink-muted)]">
                    <th className="px-2.5 py-2">Disease (IDSP Chart Row)</th>
                    <th className="px-2.5 py-2 text-right">2022</th>
                    <th className="px-2.5 py-2 text-right">2023</th>
                    <th className="px-2.5 py-2 text-right">2024</th>
                    <th className="px-2.5 py-2 text-right">2025</th>
                    <th className="px-2.5 py-2 text-right">2026 (Wk 1–13)</th>
                    <th className="px-2.5 py-2 text-right">Table Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--an-divider)]">
                  {wk13Snap.diseasesShown.map(row => {
                    const check = idspHistoricalComparison.week13CrossCheckAgainstTable.find(
                      c => c.diseaseNormalized === row.diseaseNormalized
                    );
                    return (
                      <tr key={row.diseaseNormalized}>
                        <td className="px-2.5 py-2 font-medium text-[var(--an-ink)]">
                          {row.diseaseNormalized}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                          {row.countsEstimated['2022']}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                          {row.countsEstimated['2023']}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                          {row.countsEstimated['2024']}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                          {row.countsEstimated['2025']}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums text-[var(--an-brand)]">
                          {row.countsEstimated['2026']}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--an-teal-ink)]">
                          {check ? `${check.extractedW1ToW13TableCount} (Δ${check.delta})` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })()}

      <div className="mt-5 flex items-center gap-2 text-[11px] text-[var(--an-ink-muted)]">
        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          Seasonality note: Dengue/chikungunya historically peak post-monsoon (August–October). Winter and early-spring Weeks 1–13 capture heightened chickenpox, measles, food poisoning, and waterborne clusters.
        </span>
      </div>
    </div>
  );
}

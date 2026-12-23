import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Info } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getOutbreakRecordsSync } from '../services/surveillanceApi';
import { buildWeeklyForecast } from '../utils/analytics';
import { formatNumber, formatPercent } from '../utils/format';
import { ProvenanceNote } from '../components/SeverityTag';
import { GlossaryTooltip } from '../components/Tooltip';
import { EditorialPageHeader } from '../components/EditorialPrimitives';

export function ForecastPage() {
  const allRecords = getOutbreakRecordsSync();

  const [disease, setDisease] = useState<string>('all');
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [metric, setMetric] = useState<'cases' | 'outbreaks'>('cases');
  const [horizon, setHorizon] = useState<number>(4);

  const diseaseOptions = useMemo(
    () => [...new Set(allRecords.map(r => r.disease))].sort(),
    [allRecords]
  );
  const stateOptions = useMemo(
    () => [...new Set(allRecords.map(r => r.state))].sort(),
    [allRecords]
  );

  const scopedRecords = useMemo(() => {
    return allRecords.filter(r => {
      if (disease !== 'all' && r.disease !== disease) return false;
      if (stateFilter !== 'all' && r.state !== stateFilter) return false;
      return true;
    });
  }, [allRecords, disease, stateFilter]);

  const result = useMemo(
    () => buildWeeklyForecast(scopedRecords, horizon, metric),
    [scopedRecords, horizon, metric]
  );

  const chartData = useMemo(() => {
    return result.points.map(p => ({
      ...p,
      observedVal: metric === 'cases' ? p.observedCases : p.observedOutbreaks,
      intervalBand:
        p.lowerBound !== null && p.upperBound !== null
          ? ([p.lowerBound, p.upperBound] as [number, number])
          : null,
    }));
  }, [result.points, metric]);

  // Illustrative resource planning table anchored to forecast cases (explicitly marked simulated assumptions)
  const resourceRows = useMemo(() => {
    if (!result.sufficientData || metric !== 'cases') return [];
    return result.points
      .filter(p => p.isForecast && p.forecastCases !== null)
      .map(p => {
        const cases = p.forecastCases ?? 0;
        return {
          weekLabel: p.weekLabel,
          projectedCases: cases,
          interval: `${formatNumber(p.lowerBound)} – ${formatNumber(p.upperBound)}`,
          isolationBeds: Math.max(0, Math.round(cases * 0.12)), // illustrative 12% isolation assumption
          icuBeds: Math.max(0, Math.round(cases * 0.025)), // illustrative 2.5% critical care assumption
          diagnosticKits: Math.max(0, Math.round(cases * 1.35)), // illustrative 1.35 kits/case testing assumption
          rrtTeams: Math.max(1, Math.ceil(cases / 250)), // illustrative 1 team / 250 cases
        };
      });
  }, [result, metric]);

  const observedTotal = scopedRecords.reduce(
    (s, r) => s + (metric === 'cases' ? (r.cases ?? 0) : 1),
    0
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <EditorialPageHeader
        index="06"
        kicker="Time-series projection · Strictly illustrative"
        title="Forecast & demand"
        description="Compares observed IDSP weekly aggregates (Weeks 1–13, solid line) against a damped linear trend projection (dashed line with 80% residual interval). Sparse series are honestly suppressed rather than extrapolated."
      />

      {/* Explicit Illustrative Notice */}
      <div className="mt-5 flex items-start gap-2.5 rounded border border-[var(--an-amber-border)] bg-[var(--an-amber-tint)] px-4 py-3 text-xs leading-relaxed text-[var(--an-amber-ink)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>Methodological boundary:</strong> Only 13 weekly observations exist across the combined 2026 IDSP PDFs (29 Dec 2025 – 29 Mar 2026). No seasonal multi-year baseline, hospital bed registry, or diagnostic inventory is provided. All forward values and resource-demand estimates are <strong>illustrative projections</strong>, not validated epidemiological forecasts.
        </p>
      </div>

      {/* Controls */}
      <section aria-label="Forecast controls" className="an-panel mt-4 grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="fc-disease" className="block text-[11px] font-semibold text-[#4A5560]">
            Disease / Illness
          </label>
          <select
            id="fc-disease"
            value={disease}
            onChange={e => setDisease(e.target.value)}
            className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
          >
            <option value="all">All Diseases (National aggregate)</option>
            {diseaseOptions.map(d => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="fc-state" className="block text-[11px] font-semibold text-[#4A5560]">
            State / UT
          </label>
          <select
            id="fc-state"
            value={stateFilter}
            onChange={e => setStateFilter(e.target.value)}
            className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
          >
            <option value="all">All States / UTs</option>
            {stateOptions.map(s => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[#4A5560]">Series Metric</label>
          <div className="mt-1 flex rounded border border-[#6E7780] bg-[#F7F6F2] p-0.5">
            <button
              type="button"
              onClick={() => setMetric('cases')}
              className={`flex-1 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                metric === 'cases' ? 'bg-[#1E4D6B] text-white' : 'text-[#4A5560] hover:text-[#1C242B]'
              }`}
            >
              Cases
            </button>
            <button
              type="button"
              onClick={() => setMetric('outbreaks')}
              className={`flex-1 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                metric === 'outbreaks' ? 'bg-[#1E4D6B] text-white' : 'text-[#4A5560] hover:text-[#1C242B]'
              }`}
            >
              Outbreaks
            </button>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[#4A5560]">Forecast Horizon</label>
          <div className="mt-1 flex rounded border border-[#6E7780] bg-[#F7F6F2] p-0.5">
            {[2, 4, 6].map(wk => (
              <button
                key={wk}
                type="button"
                onClick={() => setHorizon(wk)}
                className={`flex-1 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                  horizon === wk ? 'bg-[#1E4D6B] text-white' : 'text-[#4A5560] hover:text-[#1C242B]'
                }`}
              >
                {wk} wks
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Hairline-Divided Model Fit Metrics */}
      <section aria-label="Model fit metrics" className="an-panel mt-5 overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-y divide-[#DDD8CE] lg:grid-cols-4 lg:divide-y-0">
          <div className="p-4">
            <span className="text-[11px] font-medium text-[#4A5560]">Observed total (W1–W13)</span>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1C242B]">
              {formatNumber(observedTotal)}
            </div>
            <div className="mt-1">
              <ProvenanceNote kind="observed" text={`${scopedRecords.length} records`} />
            </div>
          </div>

          <div className="p-4">
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-medium text-[#4A5560]">Trend slope / week</span>
              <GlossaryTooltip
                term="OLS Trend Slope"
                definition="Average weekly change across Weeks 1–13 fitted by ordinary least squares before damping (φ=0.75 per forward week)."
              />
            </div>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1E4D6B]">
              {result.sufficientData
                ? `${result.trendSlopePerWeek >= 0 ? '+' : ''}${formatNumber(result.trendSlopePerWeek)}`
                : 'N/A'}
            </div>
            <div className="mt-1">
              <ProvenanceNote kind={result.sufficientData ? 'derived' : 'unavailable'} />
            </div>
          </div>

          <div className="p-4">
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-medium text-[#4A5560]">Backtest MAE</span>
              <GlossaryTooltip
                term="Rolling 1-Step Backtest MAE"
                definition="Mean Absolute Error across Weeks 5–8 using only prior weeks to fit the linear trend. Evaluated on only 4 holdout points — treat as diagnostic only."
              />
            </div>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1C242B]">
              {result.backtestMae !== null ? formatNumber(result.backtestMae) : 'N/A'}
            </div>
            <div className="mt-1">
              <ProvenanceNote kind={result.backtestMae !== null ? 'derived' : 'unavailable'} text="W5–W8 holdout" />
            </div>
          </div>

          <div className="p-4">
            <span className="text-[11px] font-medium text-[#4A5560]">Backtest MAPE</span>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1C242B]">
              {result.backtestMape !== null ? formatPercent(result.backtestMape, 1) : 'N/A'}
            </div>
            <div className="mt-1">
              <ProvenanceNote kind={result.backtestMape !== null ? 'derived' : 'unavailable'} text="Diagnostic only" />
            </div>
          </div>
        </div>
      </section>

      {/* Honest Suppression Banner OR Chart */}
      <section aria-label="Forecast visualization" className="an-panel mt-5 p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-[var(--font-editorial)] text-lg font-bold text-[#1C242B]">
              {metric === 'cases' ? 'Weekly reported cases' : 'Weekly outbreak alerts'} — observed vs illustrative projection
            </h2>
            <p className="text-xs text-[#4A5560]">{result.methodLabel}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#4A5560]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-5 bg-[#1E4D6B]" /> Observed (W1–W13)
            </span>
            {result.sufficientData && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <svg width="20" height="4" aria-hidden="true">
                    <line x1="0" y1="2" x2="20" y2="2" stroke="#8A5300" strokeWidth="2" strokeDasharray="4 3" />
                  </svg>
                  Illustrative forecast (*)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-4 rounded-sm bg-[#DFC7A0]/55 border border-[#DFC7A0]" /> 80% interval
                </span>
              </>
            )}
          </div>
        </div>

        {!result.sufficientData && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded border border-[var(--an-amber-border)] bg-[var(--an-amber-tint)] p-3.5 text-xs text-[var(--an-amber-ink)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <strong className="block">Forecast suppressed for sparse selection</strong>
              <span className="mt-0.5 block">{result.reason}</span>
            </div>
          </div>
        )}

        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DDD8CE" vertical={false} />
              <XAxis
                dataKey="weekLabel"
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
              />
              {result.sufficientData && (
                <ReferenceLine
                  x="Wk 8"
                  stroke="#6E7780"
                  strokeDasharray="3 3"
                  label={{
                    value: 'Forecast starts',
                    position: 'insideTopRight',
                    fontSize: 10,
                    fill: '#4A5560',
                  }}
                />
              )}
              {result.sufficientData && (
                <Area
                  type="monotone"
                  dataKey="intervalBand"
                  name="80% Residual Interval"
                  fill="#DFC7A0"
                  fillOpacity={0.35}
                  stroke="none"
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}
              <Line
                type="monotone"
                dataKey="observedVal"
                name={metric === 'cases' ? 'Observed Cases' : 'Observed Outbreaks'}
                stroke="#1E4D6B"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#1E4D6B' }}
                connectNulls={false}
                isAnimationActive={false}
              />
              {result.sufficientData && (
                <Line
                  type="monotone"
                  dataKey="forecastCases"
                  name="Illustrative Forecast"
                  stroke="#8A5300"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={{ r: 3.5, fill: '#FFFFFF', stroke: '#8A5300', strokeWidth: 2 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-[11px] text-[#4A5560]">{result.reason}</p>
      </section>

      {/* Illustrative Resource Demand Table */}
      <section aria-label="Illustrative resource demand planning" className="an-panel mt-5 p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-[var(--font-editorial)] text-lg font-bold text-[#1C242B]">
              Illustrative resource demand scenario
            </h2>
            <p className="text-xs text-[#4A5560]">
              Derived using planning ratios applied to projected cases. Actual bed counts, ICU occupancy, and kit stocks are <strong>not available</strong> in the source PDF.
            </p>
          </div>
          <ProvenanceNote kind="illustrative" text="Illustrative assumptions only" />
        </div>

        {resourceRows.length === 0 ? (
          <p className="mt-4 rounded border border-dashed border-[#DDD8CE] bg-[#F7F6F2] p-4 text-xs text-[#4A5560]">
            Select &ldquo;Cases&rdquo; with a sufficiently populated disease/state series (at least 4 active weeks and 10+ total cases) to view illustrative demand ratios.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDD8CE] bg-[#EFECE6]/70 text-[11px] font-semibold text-[#4A5560]">
                  <th className="px-3 py-2.5">Forecast week</th>
                  <th className="px-3 py-2.5 text-right">Projected cases*</th>
                  <th className="px-3 py-2.5 text-right">80% interval*</th>
                  <th className="px-3 py-2.5 text-right">Isolation beds (12%)*</th>
                  <th className="px-3 py-2.5 text-right">ICU monitoring (2.5%)*</th>
                  <th className="px-3 py-2.5 text-right">Diagnostic kits (1.35×)*</th>
                  <th className="px-3 py-2.5 text-right">RRT teams (1/250)*</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD8CE]">
                {resourceRows.map(row => (
                  <tr key={row.weekLabel} className="hover:bg-[#F7F6F2]">
                    <td className="px-3 py-2.5 font-mono font-semibold text-[var(--an-amber-ink)]">
                      {row.weekLabel}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1C242B]">
                      {formatNumber(row.projectedCases)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#4A5560]">
                      {row.interval}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1C242B]">
                      {formatNumber(row.isolationBeds)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1C242B]">
                      {formatNumber(row.icuBeds)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1C242B]">
                      {formatNumber(row.diagnosticKits)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1C242B]">
                      {formatNumber(row.rrtTeams)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Institutional Forecasting Roadmap Prerequisite */}
      <section className="an-panel-research mt-5 p-4 text-xs text-[#1C242B]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-mono text-[10px] font-semibold text-[var(--an-research-ink)]">
              10-week institutional modelling prerequisite
            </div>
            <p className="mt-1 leading-relaxed text-[#4A5560]">
              Validated seasonal forecasting (SARIMA / DLNM / climate-linked models) requires <strong>≥ 5 years of harmonized monthly district series</strong> alongside gridded rainfall/temperature (IMD Pune / NASA POWER) and verified reporting-completeness denominators. The 8-week IDSP curve above remains strictly illustrative.
            </p>
          </div>
          <Link
            to="/environment"
            className="an-btn-secondary inline-flex shrink-0 items-center justify-center rounded px-3 py-1.5 text-xs font-semibold"
          >
            Inspect research baselines
          </Link>
        </div>
      </section>
    </div>
  );
}

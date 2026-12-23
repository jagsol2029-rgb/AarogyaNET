import { useMemo, useState } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getOutbreakRecordsSync } from '../services/surveillanceApi';
import { runCounterfactualScenario } from '../utils/analytics';
import { formatNumber } from '../utils/format';
import { ProvenanceNote } from '../components/SeverityTag';
import { EditorialPageHeader } from '../components/EditorialPrimitives';
import type { ScenarioParams } from '../types/surveillance';

const DEFAULT_PARAMS: ScenarioParams = {
  interventionDelayDays: 3,
  testingExpansionPct: 20,
  capacityBufferPct: 15,
  staffingReadinessPct: 90,
  advisoryAdherencePct: 25,
  mobilityReductionPct: 10,
};

const SCENARIO_PRESETS: { id: string; label: string; desc: string; params: ScenarioParams }[] = [
  {
    id: 'baseline',
    label: 'Current Baseline',
    desc: 'Moderate defaults',
    params: DEFAULT_PARAMS,
  },
  {
    id: 'rapid',
    label: 'Rapid Containment',
    desc: 'Fast RRT + high adherence',
    params: {
      interventionDelayDays: 1,
      testingExpansionPct: 45,
      capacityBufferPct: 35,
      staffingReadinessPct: 110,
      advisoryAdherencePct: 50,
      mobilityReductionPct: 25,
    },
  },
  {
    id: 'testing',
    label: 'Expanded Testing',
    desc: 'Lab surge priority',
    params: {
      interventionDelayDays: 2,
      testingExpansionPct: 60,
      capacityBufferPct: 25,
      staffingReadinessPct: 100,
      advisoryAdherencePct: 30,
      mobilityReductionPct: 5,
    },
  },
  {
    id: 'delayed',
    label: 'Delayed Response',
    desc: 'Late mobilization stress test',
    params: {
      interventionDelayDays: 12,
      testingExpansionPct: 5,
      capacityBufferPct: 5,
      staffingReadinessPct: 70,
      advisoryAdherencePct: 10,
      mobilityReductionPct: 0,
    },
  },
];

const SLIDER_SPECS: {
  key: keyof ScenarioParams;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  helper: string;
}[] = [
  {
    key: 'interventionDelayDays',
    label: 'Intervention Delay',
    min: 0,
    max: 14,
    step: 1,
    unit: 'days',
    helper: 'Days before rapid-response measures begin ramping up.',
  },
  {
    key: 'testingExpansionPct',
    label: 'Testing Expansion',
    min: 0,
    max: 60,
    step: 5,
    unit: '%',
    helper: 'Additional lab/diagnostic screening relative to Week 8 baseline.',
  },
  {
    key: 'capacityBufferPct',
    label: 'Healthcare Capacity Buffer',
    min: 0,
    max: 50,
    step: 5,
    unit: '%',
    helper: 'Surge isolation/bed buffer assumed available during peak weeks.',
  },
  {
    key: 'staffingReadinessPct',
    label: 'Staffing Readiness',
    min: 50,
    max: 120,
    step: 5,
    unit: '%',
    helper: 'Available field/hospital staffing relative to Week 8 baseline load.',
  },
  {
    key: 'advisoryAdherencePct',
    label: 'Public Advisory Adherence',
    min: 0,
    max: 60,
    step: 5,
    unit: '%',
    helper: 'Assumed community adherence to hygiene, water-safety, and isolation advisories.',
  },
  {
    key: 'mobilityReductionPct',
    label: 'Mobility Reduction',
    min: 0,
    max: 40,
    step: 5,
    unit: '%',
    helper: 'Illustrative reduction in high-density gathering contact rates.',
  },
];

export function ScenariosPage() {
  const allRecords = getOutbreakRecordsSync();
  const [anchorState, setAnchorState] = useState<string>('all');
  const [params, setParams] = useState<ScenarioParams>(DEFAULT_PARAMS);

  const stateOptions = useMemo(
    () => [...new Set(allRecords.map(r => r.state))].sort(),
    [allRecords]
  );

  // Anchor counterfactual to the latest observed IDSP week (Week 13)
  const latestWeekNumber = useMemo(
    () => Math.max(1, ...allRecords.map(r => r.weekNumber)),
    [allRecords]
  );
  const anchorCases = useMemo(() => {
    const latestRows = allRecords.filter(
      r => r.weekNumber === latestWeekNumber && (anchorState === 'all' || r.state === anchorState)
    );
    return latestRows.reduce((s, r) => s + (r.cases ?? 0), 0);
  }, [allRecords, anchorState, latestWeekNumber]);

  const result = useMemo(
    () => runCounterfactualScenario(anchorCases, params),
    [anchorCases, params]
  );

  // Add illustrative ±20% sensitivity envelope around scenario path
  const chartSeries = useMemo(
    () =>
      result.series.map(pt => {
        const low = Math.max(0, Math.round(pt.scenarioCases * 0.8));
        const high = Math.round(pt.scenarioCases * 1.2);
        return {
          ...pt,
          uncertaintyBand: [low, high] as [number, number],
          lowBand: low,
          highBand: high,
        };
      }),
    [result.series]
  );

  const updateParam = (key: keyof ScenarioParams, value: number) => {
    setParams(prev => ({ ...prev, [key]: value }));
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <EditorialPageHeader
        index="07"
        kicker="Counterfactual simulation · Illustrative assumptions"
        title="What-if scenarios"
        description="Adjust illustrative response parameters anchored to observed Week 8 reported cases to compare a baseline path against a counterfactual intervention curve over 6 projected weeks."
        actions={
          <>
            <select
              aria-label="Anchor state"
              value={anchorState}
              onChange={e => setAnchorState(e.target.value)}
              className="rounded border border-[#6E7780] bg-white px-3 py-1.5 text-xs text-[#1C242B]"
            >
              <option value="all">National anchor (Wk 8)</option>
              {stateOptions.map(s => (
                <option key={s} value={s}>
                  {s} anchor (Wk 8)
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setParams(DEFAULT_PARAMS)}
              className="an-btn-secondary inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset sliders
            </button>
          </>
        }
      />

      {/* Required Explicit Disclaimer */}
      <div className="mt-5 flex items-start gap-2.5 rounded border border-[var(--an-amber-border)] bg-[var(--an-amber-tint)] px-4 py-3 text-xs leading-relaxed text-[var(--an-amber-ink)]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          These are illustrative counterfactual scenarios based on selected assumptions, not clinical prescriptions or guaranteed outcomes. Observed anchor: Week 8 reported cases ={' '}
          <strong className="font-mono">{formatNumber(anchorCases)}</strong>
          {anchorCases < 10 ? ' (floored to 10 internally for relative scaling display).' : '.'}
        </p>
      </div>

      {/* Named Planning Presets */}
      <section aria-label="Scenario presets" className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {SCENARIO_PRESETS.map(preset => {
          const isActive = JSON.stringify(preset.params) === JSON.stringify(params);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setParams(preset.params)}
              className={`rounded border px-3.5 py-2.5 text-left transition-colors ${
                isActive
                  ? 'border-[#1E4D6B] bg-[#E6EFF4] text-[#1C242B]'
                  : 'border-[#DDD8CE] bg-white text-[#1C242B] hover:border-[#1E4D6B]'
              }`}
            >
              <div className="text-xs font-bold">{preset.label}</div>
              <div className="mt-0.5 text-[11px] text-[#4A5560]">{preset.desc}</div>
            </button>
          );
        })}
      </section>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[340px_1fr]">
        {/* Controls Panel */}
        <section aria-label="Scenario sliders" className="an-panel space-y-4 p-5 self-start">
          <div className="flex items-center justify-between border-b border-[#DDD8CE] pb-2.5">
            <h2 className="text-xs font-semibold text-[#1C242B]">
              Response parameters
            </h2>
            <ProvenanceNote kind="illustrative" text="Simulated" />
          </div>

          {SLIDER_SPECS.map(spec => (
            <div key={spec.key}>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={`slider-${spec.key}`} className="font-semibold text-[#1C242B]">
                  {spec.label}
                </label>
                <span className="font-mono font-semibold tabular-nums text-[#1E4D6B]">
                  {params[spec.key]} {spec.unit}
                </span>
              </div>
              <input
                id={`slider-${spec.key}`}
                type="range"
                min={spec.min}
                max={spec.max}
                step={spec.step}
                value={params[spec.key]}
                onChange={e => updateParam(spec.key, Number(e.target.value))}
                className="mt-1.5 w-full accent-[#1E4D6B]"
              />
              <p className="mt-0.5 text-[11px] text-[#4A5560]">{spec.helper}</p>
            </div>
          ))}
        </section>

        {/* Results Column */}
        <div className="space-y-5 min-w-0">
          {/* Hairline-Divided KPI Comparison Strip */}
          <div className="an-panel overflow-hidden">
            <div className="grid grid-cols-2 divide-x divide-y divide-[#DDD8CE] lg:grid-cols-4 lg:divide-y-0">
              <div className="p-4">
                <span className="text-[11px] font-medium text-[#4A5560]">6-wk baseline sum*</span>
                <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1C242B]">
                  {formatNumber(result.cumulativeBaseline)}
                </div>
                <div className="mt-1">
                  <ProvenanceNote kind="illustrative" text="Unmitigated ref." />
                </div>
              </div>

              <div className="p-4">
                <span className="text-[11px] font-medium text-[#4A5560]">6-wk scenario sum*</span>
                <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1E4D6B]">
                  {formatNumber(result.cumulativeScenario)}
                </div>
                <div className="mt-1">
                  <ProvenanceNote kind="illustrative" text="Adjusted path" />
                </div>
              </div>

              <div className="p-4">
                <span className="text-[11px] font-medium text-[#4A5560]">Net case delta*</span>
                <div
                  className={`an-kpi-value mt-1.5 text-2xl font-bold ${
                    result.cumulativeDelta <= 0 ? 'text-[var(--an-teal-ink)]' : 'text-[var(--an-crimson-ink)]'
                  }`}
                >
                  {result.cumulativeDelta > 0 ? '+' : ''}
                  {formatNumber(result.cumulativeDelta)}
                </div>
                <div className="mt-1">
                  <ProvenanceNote
                    kind="illustrative"
                    text={`${result.reductionPct >= 0 ? '−' : '+'}${Math.abs(result.reductionPct)}% vs base`}
                  />
                </div>
              </div>

              <div className="p-4">
                <span className="text-[11px] font-medium text-[#4A5560]">Projected peak*</span>
                <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1C242B]">
                  {formatNumber(result.peakScenario)}
                </div>
                <div className="mt-1">
                  <ProvenanceNote
                    kind="illustrative"
                    text={`Base peak ${formatNumber(result.peakBaseline)}`}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Comparison Chart */}
          <section aria-label="Baseline vs scenario chart" className="an-panel p-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-[var(--font-editorial)] text-base font-bold text-[#1C242B]">
                  Baseline vs counterfactual weekly case path
                </h2>
                <p className="text-xs text-[#4A5560]">
                  Solid slate = baseline anchor wave · Dashed blue = selected intervention scenario.
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-[#4A5560]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-5 bg-[#4A5560]" /> Baseline*
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <svg width="20" height="4" aria-hidden="true">
                    <line x1="0" y1="2" x2="20" y2="2" stroke="#1E4D6B" strokeWidth="2.5" strokeDasharray="5 3" />
                  </svg>
                  Scenario*
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-4 rounded-sm border border-[#9EB6C6] bg-[#E6EFF4]" />
                  ±20% Sensitivity*
                </span>
              </div>
            </div>

            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartSeries} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DDD8CE" vertical={false} />
                  <XAxis dataKey="weekLabel" tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={{ stroke: '#DDD8CE' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #6E7780',
                      borderRadius: '4px',
                      fontSize: '12px',
                    }}
                    formatter={(val, name) => {
                      if (name === '±20% Sensitivity Band*' && Array.isArray(val)) {
                        return [`${formatNumber(Number(val[0]))} – ${formatNumber(Number(val[1]))}`, name];
                      }
                      return [formatNumber(Number(val ?? 0)), String(name)];
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="uncertaintyBand"
                    name="±20% Sensitivity Band*"
                    fill="#1E4D6B"
                    fillOpacity={0.12}
                    stroke="#9EB6C6"
                    strokeOpacity={0.5}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="baselineCases"
                    name="Baseline Cases*"
                    stroke="#4A5560"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#4A5560' }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="scenarioCases"
                    name="Scenario Cases*"
                    stroke="#1E4D6B"
                    strokeWidth={2.5}
                    strokeDasharray="6 4"
                    dot={{ r: 3.5, fill: '#FFFFFF', stroke: '#1E4D6B', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* 6-Week Comparison Table */}
          <section aria-label="Weekly comparison table" className="an-panel p-5">
            <h2 className="font-[var(--font-editorial)] text-base font-bold text-[#1C242B]">
              Week-by-week counterfactual comparison
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DDD8CE] bg-[#EFECE6]/70 text-[11px] font-semibold text-[#4A5560]">
                    <th className="px-3 py-2.5">Week</th>
                    <th className="px-3 py-2.5 text-right">Baseline cases*</th>
                    <th className="px-3 py-2.5 text-right">Scenario cases*</th>
                    <th className="px-3 py-2.5 text-right">Delta</th>
                    <th className="px-3 py-2.5 text-right">Illustrative ICU (2.5%)*</th>
                    <th className="px-3 py-2.5 text-right">Staff load gap index*</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD8CE]">
                  {result.series.map(pt => (
                    <tr key={pt.weekLabel} className="hover:bg-[#F7F6F2]">
                      <td className="px-3 py-2.5 font-mono font-semibold text-[#1C242B]">
                        {pt.weekLabel}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#4A5560]">
                        {formatNumber(pt.baselineCases)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#1E4D6B]">
                        {formatNumber(pt.scenarioCases)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums font-semibold ${
                          pt.deltaCases <= 0 ? 'text-[var(--an-teal-ink)]' : 'text-[var(--an-crimson-ink)]'
                        }`}
                      >
                        {pt.deltaCases > 0 ? '+' : ''}
                        {formatNumber(pt.deltaCases)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1C242B]">
                        {formatNumber(pt.icuNeedIllustrative)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                          pt.staffGapIndex > 0 ? 'font-semibold text-[var(--an-terracotta-ink)]' : 'text-[var(--an-teal-ink)]'
                        }`}
                      >
                        {pt.staffGapIndex > 0 ? `+${pt.staffGapIndex}` : pt.staffGapIndex} pts
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-[#4A5560]">
              <strong>Assumptions:</strong> Multipliers are deterministic sensitivity coefficients (delay penalty +2.2%/day, testing up to −16.8%, advisory adherence up to −20.4%, mobility reduction up to −16.8%, capacity buffer up to −5%), bounded to [0.35×, 1.55×] baseline load. Positive Staff Load Gap Index indicates projected demand index exceeds the selected staffing readiness percentage.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

import { useState, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  EvidenceQualityProfile,
  Signal,
  SignalReviewRecord,
  SignalReviewStatus,
  TimeSeriesPoint,
} from '../../types/signals';
import type { WeeklySummary } from '../../types/surveillance';
import {
  CLASSIFICATION_META,
  SIGNAL_REVIEW_STATUS_META,
} from '../../utils/signalEngine';
import { DimensionStatusLabel, EvidenceQualityTag } from './SignalBadges';

export function ChartFrame({
  title,
  description,
  units,
  period,
  source,
  methodNote,
  ariaLabel,
  rightControl,
  children,
}: {
  title: string;
  description: string;
  units: string;
  period: string;
  source: string;
  methodNote?: string;
  ariaLabel: string;
  rightControl?: ReactNode;
  children: ReactNode;
}) {
  return (
    <figure className="an-panel flex flex-col p-4" aria-label={ariaLabel}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-bold text-[var(--an-ink)]">{title}</h3>
          <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">{description}</p>
        </div>
        {rightControl && <div className="shrink-0">{rightControl}</div>}
      </div>

      <div className="mt-4 w-full">{children}</div>

      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[var(--an-divider)] pt-2.5 text-[11px] text-[var(--an-ink-subtle)]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-mono">Units: {units}</span>
          <span aria-hidden="true">·</span>
          <span>{period}</span>
          <span aria-hidden="true">·</span>
          <span>Source: {source}</span>
        </div>
        {methodNote && <span className="text-[11px] text-[var(--an-ink-muted)]">{methodNote}</span>}
      </figcaption>
    </figure>
  );
}

export function WeeklySignalActivityChart({
  series,
  periodLabel,
}: {
  series: TimeSeriesPoint[];
  periodLabel: string;
}) {
  const baseline = series[series.length - 1]?.baselineMean ?? null;
  const watchLimit = series[series.length - 1]?.upperWatchLimit ?? null;
  const elevLimit = series[series.length - 1]?.upperElevatedLimit ?? null;

  return (
    <ChartFrame
      title="Weekly surveillance activity vs control limits"
      description="National IDSP 2026 weekly alert counts plotted against prior-week baseline mean and Shewhart upper limits."
      units="alerts / week"
      period={periodLabel}
      source="IDSP Weekly PDFs (529 records)"
      methodNote="Guarded SD = max(√CL, sample SD)"
      ariaLabel="Bar and line chart showing weekly outbreak alerts compared to baseline mean and control limits"
    >
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={series} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
            <XAxis
              dataKey="periodLabel"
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
                border: '1px solid #DDD8CE',
                borderRadius: 4,
                fontSize: 12,
              }}
              formatter={(value, name) => {
                const labelMap: Record<string, string> = {
                  value: 'Observed alerts',
                  movingAverage: 'Lagged MA(3)',
                  baselineMean: 'Wk 1–7 mean',
                  upperWatchLimit: 'Watch limit (+1.5σ)',
                  upperElevatedLimit: 'Elevated limit (+2.5σ)',
                };
                return [value ?? 'Missing', labelMap[String(name)] ?? String(name)];
              }}
            />
            <Bar
              dataKey="value"
              name="value"
              fill="#1E4D6B"
              radius={[3, 3, 0, 0]}
              maxBarSize={42}
            />
            <Line
              type="monotone"
              dataKey="movingAverage"
              name="movingAverage"
              stroke="#247C73"
              strokeWidth={2}
              dot={{ r: 3, fill: '#247C73' }}
              connectNulls={false}
            />
            {baseline !== null && (
              <ReferenceLine
                y={baseline}
                stroke="#4A5560"
                strokeDasharray="4 4"
                label={{ value: `Mean ${baseline}`, position: 'insideTopLeft', fontSize: 10, fill: '#4A5560' }}
              />
            )}
            {watchLimit !== null && (
              <ReferenceLine
                y={watchLimit}
                stroke="#E6A23C"
                strokeDasharray="4 3"
                label={{ value: `Watch ${watchLimit}`, position: 'insideTopLeft', fontSize: 10, fill: '#7A4800' }}
              />
            )}
            {elevLimit !== null && (
              <ReferenceLine
                y={elevLimit}
                stroke="#C65D3A"
                strokeDasharray="6 3"
                label={{ value: `Elevated ${elevLimit}`, position: 'insideTopLeft', fontSize: 10, fill: '#8F3719' }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--an-ink-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#1E4D6B]" aria-hidden="true" /> Observed alerts
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-[#247C73]" aria-hidden="true" /> Lagged MA(3)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 border-t border-dashed border-[#E6A23C]" aria-hidden="true" /> Watch (+1.5σ)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 border-t border-dashed border-[#C65D3A]" aria-hidden="true" /> Elevated (+2.5σ)
        </span>
      </div>
    </ChartFrame>
  );
}

export function DiseaseDistributionChart({ signals }: { signals: Signal[] }) {
  const counts = new Map<string, number>();
  for (const s of signals) {
    counts.set(s.disease, (counts.get(s.disease) ?? 0) + 1);
  }
  const data = Array.from(counts.entries())
    .map(([disease, count]) => ({
      disease: disease.length > 22 ? `${disease.slice(0, 20)}…` : disease,
      fullDisease: disease,
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return (
    <ChartFrame
      title="Signals by disease category"
      description="Count of detected statistical signals across syndromes and aggregate streams."
      units="signals"
      period="Active run"
      source="Early Signal Engine"
      ariaLabel="Horizontal bar chart showing detected signals grouped by disease category"
    >
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={false} tickLine={false} />
            <YAxis
              type="category"
              dataKey="disease"
              width={132}
              tick={{ fontSize: 11, fill: '#1C242B' }}
              axisLine={{ stroke: '#DDD8CE' }}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #DDD8CE', borderRadius: 4, fontSize: 12 }}
              formatter={(value) => [value, 'Detected signals']}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDisease ?? ''}
            />
            <Bar dataKey="count" fill="#247C73" radius={[0, 3, 3, 0]} maxBarSize={20} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  );
}

export function ClassificationBreakdownChart({
  signals,
  reviews,
}: {
  signals: Signal[];
  reviews: Record<string, SignalReviewRecord>;
}) {
  const clsCounts = [
    { key: 'elevated', label: CLASSIFICATION_META.elevated.label, count: signals.filter(s => s.classification === 'elevated').length, color: '#C65D3A' },
    { key: 'watchlist', label: CLASSIFICATION_META.watchlist.label, count: signals.filter(s => s.classification === 'watchlist').length, color: '#E6A23C' },
    { key: 'informational', label: CLASSIFICATION_META.informational.label, count: signals.filter(s => s.classification === 'informational').length, color: '#1E4D6B' },
  ];

  const reviewBuckets = new Map<SignalReviewStatus, number>();
  for (const s of signals) {
    const st: SignalReviewStatus = reviews[s.signalId]?.status ?? 'new';
    reviewBuckets.set(st, (reviewBuckets.get(st) ?? 0) + 1);
  }
  const total = Math.max(1, signals.length);

  return (
    <ChartFrame
      title="Detection vs human review status"
      description="Statistical classification is kept strictly separate from human analyst review decisions."
      units="signals"
      period="Current session"
      source="Engine + local review state"
      ariaLabel="Breakdown comparing statistical signal classifications against human review statuses"
    >
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 text-[11px] font-display font-semibold text-[var(--an-ink-muted)]">
            Statistical detection classification (automated)
          </div>
          <div className="space-y-2">
            {clsCounts.map(item => (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--an-ink)]">{item.label}</span>
                  <span className="font-mono tabular-nums text-[var(--an-ink-muted)]">
                    {item.count} ({Math.round((item.count / total) * 100)}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-sm bg-[var(--an-stone)]">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${(item.count / total) * 100}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-[var(--an-divider)] pt-3">
          <div className="mb-2 text-[11px] font-display font-semibold text-[var(--an-ink-muted)]">
            Human review status (local demo workflow)
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(Object.keys(SIGNAL_REVIEW_STATUS_META) as SignalReviewStatus[]).map(st => {
              const count = reviewBuckets.get(st) ?? 0;
              const m = SIGNAL_REVIEW_STATUS_META[st];
              return (
                <div
                  key={st}
                  className="rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] px-2.5 py-2"
                >
                  <div className="text-[11px] font-medium" style={{ color: m.color }}>
                    {m.label}
                  </div>
                  <div className="mt-0.5 font-editorial text-lg font-bold tabular-nums text-[var(--an-ink)]">
                    {count}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ChartFrame>
  );
}

export function ReportingCompletenessChart({
  weeklySummaries,
}: {
  weeklySummaries: WeeklySummary[];
}) {
  const data = weeklySummaries.map(w => ({
    label: `Wk ${w.weekNumber}`,
    onTime: w.onTimeCount,
    lateMissingDate: w.lateReportedCount,
    completenessPct:
      w.extractedCount > 0
        ? Math.round((w.onTimeCount / w.extractedCount) * 1000) / 10
        : 0,
  }));

  return (
    <ChartFrame
      title="Weekly reporting date completeness"
      description="On-time records contain printed reporting dates; late-reported rows omit reporting dates (kept as null)."
      units="records"
      period="IDSP Wk 1–13, 2026"
      source="IDSP PDF Extraction Audit"
      ariaLabel="Stacked bar chart comparing on-time and late-reported records lacking reporting dates across weeks 1 to 13"
    >
      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={{ stroke: '#DDD8CE' }} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #DDD8CE', borderRadius: 4, fontSize: 12 }}
              formatter={(value, name) => [
                value,
                name === 'onTime' ? 'Paired onset + report date' : 'Late-reported (null report date)',
              ]}
            />
            <Bar dataKey="onTime" stackId="a" fill="#247C73" maxBarSize={36} />
            <Bar dataKey="lateMissingDate" stackId="a" fill="#E6A23C" radius={[3, 3, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[var(--an-ink-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#247C73]" aria-hidden="true" /> Paired dates (on-time)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#E6A23C]" aria-hidden="true" /> Late-reported (null report date)
        </span>
      </div>
    </ChartFrame>
  );
}

export function TemporalControlChart({
  title,
  description,
  series,
  units,
  source,
  onSelectPeriod,
}: {
  title: string;
  description: string;
  series: TimeSeriesPoint[];
  units: string;
  source: string;
  onSelectPeriod?: (periodKey: string) => void;
}) {
  const [chartMode, setChartMode] = useState<'shewhart' | 'cusum' | 'ewma'>('shewhart');
  const last = series[series.length - 1];

  const modeSelector = (
    <div className="inline-flex items-center gap-1 rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] p-0.5">
      {(
        [
          { id: 'shewhart', label: 'Shewhart + MA' },
          { id: 'cusum', label: 'CUSUM' },
          { id: 'ewma', label: 'EWMA' },
        ] as const
      ).map(opt => (
        <button
          key={opt.id}
          type="button"
          onClick={() => setChartMode(opt.id)}
          className={`rounded-sm px-2.5 py-1 font-display text-[11px] font-semibold transition-colors whitespace-nowrap ${
            chartMode === opt.id
              ? 'bg-[var(--an-brand)] text-white'
              : 'text-[var(--an-ink-muted)] hover:text-[var(--an-ink)]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );

  return (
    <ChartFrame
      title={title}
      description={description}
      units={units}
      period={series.length ? `${series[0].periodLabel} – ${series[series.length - 1].periodLabel}` : 'Unavailable'}
      source={source}
      methodNote="Missing periods render as line gaps (never interpolated to zero)"
      ariaLabel={`${title} using ${chartMode.toUpperCase()} control chart`}
      rightControl={modeSelector}
    >
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          {chartMode === 'shewhart' ? (
            <ComposedChart
              data={series}
              margin={{ top: 12, right: 18, left: -10, bottom: 4 }}
              onClick={state => {
                const label = state?.activeLabel;
                if (label !== undefined && onSelectPeriod) {
                  const found = series.find(pt => pt.periodLabel === String(label));
                  if (found) onSelectPeriod(found.periodKey);
                }
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
              <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={{ stroke: '#DDD8CE' }} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #DDD8CE', borderRadius: 4, fontSize: 12 }}
                formatter={(val, name) => {
                  const labels: Record<string, string> = {
                    value: 'Observed',
                    movingAverage: 'Lagged MA',
                    baselineMean: 'Baseline mean',
                    upperWatchLimit: 'Watch UCL',
                    upperElevatedLimit: 'Elevated UCL',
                  };
                  return [val === null || val === undefined ? 'NOT_REPORTED (null)' : val, labels[String(name)] ?? String(name)];
                }}
              />
              <Bar dataKey="value" fill="#1E4D6B" maxBarSize={38} radius={[3, 3, 0, 0]} />
              <Line
                type="monotone"
                dataKey="movingAverage"
                stroke="#247C73"
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls={false}
              />
              {last?.baselineMean !== null && last?.baselineMean !== undefined && (
                <ReferenceLine y={last.baselineMean} stroke="#4A5560" strokeDasharray="4 4" />
              )}
              {last?.upperWatchLimit !== null && last?.upperWatchLimit !== undefined && (
                <ReferenceLine y={last.upperWatchLimit} stroke="#E6A23C" strokeDasharray="4 3" />
              )}
              {last?.upperElevatedLimit !== null && last?.upperElevatedLimit !== undefined && (
                <ReferenceLine y={last.upperElevatedLimit} stroke="#C65D3A" strokeDasharray="6 3" />
              )}
            </ComposedChart>
          ) : chartMode === 'cusum' ? (
            <ComposedChart data={series} margin={{ top: 12, right: 18, left: -10, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
              <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={{ stroke: '#DDD8CE' }} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #DDD8CE', borderRadius: 4, fontSize: 12 }}
                formatter={(val, name) => [
                  val === null || val === undefined ? 'Gap (null)' : val,
                  name === 'cusumUpper' ? 'Upper CUSUM statistic' : 'Decision threshold (h)',
                ]}
              />
              <Line
                type="monotone"
                dataKey="cusumUpper"
                stroke="#7161A8"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#7161A8' }}
                connectNulls={false}
              />
              {last?.cusumThreshold !== null && last?.cusumThreshold !== undefined && (
                <ReferenceLine
                  y={last.cusumThreshold}
                  stroke="#C65D3A"
                  strokeDasharray="6 3"
                  label={{ value: `h = ${last.cusumThreshold}`, position: 'insideTopRight', fontSize: 10, fill: '#8F3719' }}
                />
              )}
            </ComposedChart>
          ) : (
            <ComposedChart data={series} margin={{ top: 12, right: 18, left: -10, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
              <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={{ stroke: '#DDD8CE' }} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#4A5560' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #DDD8CE', borderRadius: 4, fontSize: 12 }}
                formatter={(val, name) => [
                  val === null || val === undefined ? 'Gap (null)' : val,
                  name === 'ewmaValue' ? 'EWMA smoothed' : name === 'ewmaUcl' ? 'EWMA UCL' : 'Observed',
                ]}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#9BA4AC"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                dot={{ r: 2.5 }}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="ewmaValue"
                stroke="#1E4D6B"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#1E4D6B' }}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="ewmaUcl"
                stroke="#C65D3A"
                strokeWidth={1.75}
                strokeDasharray="5 3"
                dot={false}
                connectNulls={false}
              />
            </ComposedChart>
          )}
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  );
}

export function EvidenceQualityProfileCard({
  profile,
}: {
  profile: EvidenceQualityProfile;
}) {
  return (
    <div className="an-panel p-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--an-divider)] pb-3">
        <div>
          <h4 className="font-display text-sm font-bold text-[var(--an-ink)]">
            Evidence-quality profile (7 dimensions)
          </h4>
          <p className="mt-0.5 max-w-xl text-xs text-[var(--an-ink-muted)]">
            {profile.overallRationale}
          </p>
        </div>
        <EvidenceQualityTag label={profile.overallLabel} />
      </div>

      <dl className="mt-3 divide-y divide-[var(--an-divider)]">
        {profile.dimensions.map(dim => (
          <div key={dim.id} className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-12 sm:items-start sm:gap-3">
            <dt className="font-display text-xs font-semibold text-[var(--an-ink)] sm:col-span-4">
              {dim.label}
            </dt>
            <dd className="sm:col-span-8">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <DimensionStatusLabel status={dim.status} />
                <span aria-hidden="true" className="text-[var(--an-divider)]">
                  ·
                </span>
                <span className="font-mono text-[11px] text-[var(--an-ink)]">{dim.valueText}</span>
              </div>
              <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--an-ink-muted)]">
                {dim.rationale}
              </p>
            </dd>
          </div>
        ))}
      </dl>

      <p className="mt-3 border-t border-[var(--an-divider)] pt-2.5 text-[11px] leading-relaxed text-[var(--an-ink-subtle)]">
        {profile.calculationNote}
      </p>
    </div>
  );
}

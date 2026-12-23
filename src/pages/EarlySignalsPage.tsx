import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  ChevronRight,
  ExternalLink,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  getDistrictCentroids,
  getOutbreakRecordsSync,
  getWeeklySummaries,
} from '../services/surveillanceApi';
import {
  maharashtraPopulationLgd,
  ncvbdcJeData,
  week26MhPilot,
} from '../services/researchDataService';
import { EditorialPageHeader } from '../components/EditorialPrimitives';
import {
  EmptySignalState,
  EvidenceQualityTag,
  ObservatoryNoticeBanner,
  SignalClassificationTag,
  SignalReviewTag,
} from '../components/signals/SignalBadges';
import {
  ClassificationBreakdownChart,
  DiseaseDistributionChart,
  ReportingCompletenessChart,
  TemporalControlChart,
  WeeklySignalActivityChart,
} from '../components/signals/SignalCharts';
import { SignalMap } from '../components/signals/SignalMap';
import { SignalInvestigationPanel } from '../components/signals/SignalInvestigationPanel';
import {
  ALL_SIGNAL_REVIEW_STATUSES,
  analyzeTimeSeries,
  applySignalReviewTransition,
  CLASSIFICATION_META,
  DEFAULT_SIGNAL_THRESHOLDS,
  DETECTION_METHOD_META,
  loadSignalReviews,
  runEarlySignalDetection,
  saveSignalReviews,
  SIGNAL_REVIEW_STATUS_META,
} from '../utils/signalEngine';
import type {
  DetectionMethodId,
  EvidenceQualityLabel,
  Signal,
  SignalClassification,
  SignalReviewRecord,
  SignalReviewStatus,
  SignalThresholds,
} from '../types/signals';
import { formatIsoDateIST, formatTimestampIST } from '../utils/format';

type ObservatoryTab =
  | 'overview'
  | 'active'
  | 'geography'
  | 'temporal'
  | 'investigation'
  | 'methods'
  | 'history'
  | 'quality';

const TABS: Array<{ id: ObservatoryTab; label: string }> = [
  { id: 'overview', label: 'Signal Overview' },
  { id: 'active', label: 'Active Signals' },
  { id: 'geography', label: 'Geographic Intelligence' },
  { id: 'temporal', label: 'Temporal Analysis' },
  { id: 'investigation', label: 'Signal Investigation' },
  { id: 'methods', label: 'Detection Methods' },
  { id: 'history', label: 'Signal History' },
  { id: 'quality', label: 'Data Quality' },
];

type SortKey = 'deviation' | 'classification' | 'disease' | 'geography' | 'review' | 'date';

function isValidTab(t: string | null): t is ObservatoryTab {
  return TABS.some(tab => tab.id === t);
}

export function EarlySignalsPage() {
  const { signalId: routeSignalId } = useParams<{ signalId?: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const outbreaks = useMemo(() => getOutbreakRecordsSync(), []);
  const weeklySummaries = useMemo(() => getWeeklySummaries(), []);
  const centroids = useMemo(() => getDistrictCentroids(), []);

  // Configurable thresholds (pure deterministic client-side controls)
  const [thresholds, setThresholds] = useState<SignalThresholds>(DEFAULT_SIGNAL_THRESHOLDS);
  const [thresholdsOpen, setThresholdsOpen] = useState(false);

  // Local demonstration human review state (clearly flagged as browser-only / unauthenticated)
  const [reviews, setReviews] = useState<Record<string, SignalReviewRecord>>(() =>
    loadSignalReviews()
  );

  useEffect(() => {
    saveSignalReviews(reviews);
  }, [reviews]);

  // Run statistical detection engine deterministically
  const detection = useMemo(
    () =>
      runEarlySignalDetection({
        outbreaks,
        weeklySummaries,
        centroids,
        jeData: ncvbdcJeData,
        week26Pilot: week26MhPilot,
        mhCensus2011Districts: maharashtraPopulationLgd.districts,
        thresholds,
      }),
    [outbreaks, weeklySummaries, centroids, thresholds]
  );

  // URL-synced tab & selected signal
  const rawTab = searchParams.get('tab');
  const activeTab: ObservatoryTab = routeSignalId
    ? 'investigation'
    : isValidTab(rawTab)
      ? rawTab
      : 'overview';

  const selectedSignalId =
    routeSignalId || searchParams.get('signal') || detection.signals[0]?.signalId || null;

  const selectedSignal: Signal | undefined = useMemo(
    () => detection.signals.find(s => s.signalId === selectedSignalId) ?? detection.signals[0],
    [detection.signals, selectedSignalId]
  );

  const setTab = (nextTab: ObservatoryTab, sigId?: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    if (sigId) next.set('signal', sigId);
    if (routeSignalId) {
      navigate(`/signals?${next.toString()}`);
    } else {
      setSearchParams(next, { replace: false });
    }
  };

  const openSignalInvestigation = (sigId: string) => {
    setTab('investigation', sigId);
  };

  // URL-synced filters for Active Signals & Geography
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [diseaseFilter, setDiseaseFilter] = useState(() => searchParams.get('disease') || 'all');
  const [stateFilter, setStateFilter] = useState(() => searchParams.get('state') || 'all');
  const [methodFilter, setMethodFilter] = useState(() => searchParams.get('method') || 'all');
  const [classFilter, setClassFilter] = useState(() => searchParams.get('classification') || 'all');
  const [reviewFilter, setReviewFilter] = useState(() => searchParams.get('review') || 'all');
  const [qualityFilter, setQualityFilter] = useState(() => searchParams.get('quality') || 'all');
  const [sortKey, setSortKey] = useState<SortKey>('classification');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Filter options from real detected signals
  const diseaseOptions = useMemo(
    () => Array.from(new Set(detection.signals.map(s => s.disease))).sort(),
    [detection.signals]
  );
  const stateOptions = useMemo(
    () => Array.from(new Set(detection.signals.map(s => s.state))).sort(),
    [detection.signals]
  );
  const qualityOptions: EvidenceQualityLabel[] = [
    'Strong statistical support',
    'Moderate evidence',
    'Limited evidence',
    'Insufficient data',
  ];

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    diseaseFilter !== 'all' ||
    stateFilter !== 'all' ||
    methodFilter !== 'all' ||
    classFilter !== 'all' ||
    reviewFilter !== 'all' ||
    qualityFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setDiseaseFilter('all');
    setStateFilter('all');
    setMethodFilter('all');
    setClassFilter('all');
    setReviewFilter('all');
    setQualityFilter('all');
  };

  const filteredSignals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const arr = detection.signals.filter(s => {
      if (diseaseFilter !== 'all' && s.disease !== diseaseFilter) return false;
      if (stateFilter !== 'all' && s.state !== stateFilter) return false;
      if (
        methodFilter !== 'all' &&
        s.detectionMethod !== methodFilter &&
        !s.supportingMethods.includes(methodFilter as DetectionMethodId)
      ) {
        return false;
      }
      if (classFilter !== 'all' && s.classification !== classFilter) return false;
      const revStatus: SignalReviewStatus = reviews[s.signalId]?.status ?? 'new';
      if (reviewFilter !== 'all' && revStatus !== reviewFilter) return false;
      if (qualityFilter !== 'all' && s.evidenceQuality.overallLabel !== qualityFilter) return false;
      if (q) {
        const hay = `${s.signalId} ${s.indicatorLabel} ${s.disease} ${s.state} ${s.district ?? ''} ${s.explanation.plainSummary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const clsRank: Record<SignalClassification, number> = {
      elevated: 3,
      watchlist: 2,
      informational: 1,
    };

    arr.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'classification') {
        cmp = clsRank[a.classification] - clsRank[b.classification];
        if (cmp === 0) cmp = (a.zScore ?? -999) - (b.zScore ?? -999);
      } else if (sortKey === 'deviation') {
        cmp = (a.zScore ?? -999) - (b.zScore ?? -999);
      } else if (sortKey === 'disease') {
        cmp = a.disease.localeCompare(b.disease);
      } else if (sortKey === 'geography') {
        const ga = `${a.state} ${a.district ?? ''}`;
        const gb = `${b.state} ${b.district ?? ''}`;
        cmp = ga.localeCompare(gb);
      } else if (sortKey === 'review') {
        const ra = reviews[a.signalId]?.status ?? 'new';
        const rb = reviews[b.signalId]?.status ?? 'new';
        cmp = ra.localeCompare(rb);
      } else if (sortKey === 'date') {
        cmp = a.reportingPeriodEnd.localeCompare(b.reportingPeriodEnd);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return arr;
  }, [
    detection.signals,
    reviews,
    searchQuery,
    diseaseFilter,
    stateFilter,
    methodFilter,
    classFilter,
    reviewFilter,
    qualityFilter,
    sortKey,
    sortDir,
  ]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'disease' || key === 'geography' ? 'asc' : 'desc');
    }
  };

  // Review counts supported by actual session state
  const reviewCounts = useMemo(() => {
    let awaiting = 0;
    let underReview = 0;
    let validated = 0;
    for (const s of detection.signals) {
      const st = reviews[s.signalId]?.status ?? 'new';
      if (st === 'new' || st === 'awaiting_review') awaiting += 1;
      else if (st === 'under_review') underReview += 1;
      else if (st === 'validated_observation') validated += 1;
    }
    return { awaiting, underReview, validated };
  }, [detection.signals, reviews]);

  // National weekly series for Overview chart
  const nationalWeeklySeries = useMemo(() => {
    const raw = weeklySummaries.map(w => ({
      periodKey: `W${w.weekNumber}`,
      periodLabel: `Wk ${w.weekNumber}`,
      value: w.extractedCount,
      lateReportedCount: w.lateReportedCount,
      recordCount: w.extractedCount,
    }));
    return analyzeTimeSeries(raw, thresholds);
  }, [weeklySummaries, thresholds]);

  // Temporal Analysis series picker (real datasets only!)
  const [temporalSeriesId, setTemporalSeriesId] = useState<string>('idsp:all');
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string | null>(null);

  const temporalOptions = useMemo(() => {
    const topDiseases = ['Chickenpox', 'Measles', 'Suspected Food Poisoning', 'Acute Gastroenteritis', 'Acute Diarrhoeal Disease', 'Hepatitis A', 'Jaundice'];
    const topStates = ['Kerala', 'Tamil Nadu', 'Maharashtra', 'Odisha', 'Madhya Pradesh', 'Gujarat', 'Chhattisgarh', 'Andhra Pradesh'];
    const jeStates = ncvbdcJeData.states.map(s => s.state);
    return {
      diseases: topDiseases.filter(d => outbreaks.some(r => r.disease === d)),
      states: topStates.filter(st => outbreaks.some(r => r.state === st)),
      jeStates,
    };
  }, [outbreaks]);

  const temporalAnalysis = useMemo(() => {
    if (temporalSeriesId.startsWith('je:')) {
      const stName = temporalSeriesId.slice(3);
      const stObj = ncvbdcJeData.states.find(s => s.state === stName);
      const raw = (stObj?.series ?? []).map(pt => ({
        periodKey: pt.year,
        periodLabel: pt.year.replace(' Jul', ''),
        value: pt.cases,
        isProvisional: Boolean(pt.provisional),
        recordCount: pt.cases ?? 0,
      }));
      return {
        title: `Japanese Encephalitis annual cases — ${stName}`,
        description:
          'NCVBDC multi-year series (2018–2025 full years). 2026(P) partial year through July is excluded from baseline limits; blank cells (e.g., West Bengal 2020–2026) remain null.',
        units: 'annual cases',
        source: 'NCVBDC / MoHFW (2018–2026(P))',
        series: analyzeTimeSeries(raw, thresholds),
        matchingRecords: [] as typeof outbreaks,
        isJe: true,
      };
    }

    let subset = outbreaks;
    let title = 'IDSP 2026 weekly alerts — All diseases (National)';
    let description = 'Observed weekly alert counts across India with Weeks 1–7 reference baseline and statistical control limits.';

    if (temporalSeriesId.startsWith('disease:')) {
      const d = temporalSeriesId.slice(8);
      subset = outbreaks.filter(r => r.disease === d);
      title = `IDSP 2026 weekly alerts — ${d}`;
      description = `Observed weekly ${d} alerts across all reporting states (Weeks 1–13).`;
    } else if (temporalSeriesId.startsWith('state:')) {
      const st = temporalSeriesId.slice(6);
      subset = outbreaks.filter(r => r.state === st);
      title = `IDSP 2026 weekly alerts — ${st}`;
      description = `Observed weekly alerts reported by ${st} (raw counts — not population-adjusted).`;
    }

    const raw = weeklySummaries.map(w => {
      const rows = subset.filter(r => r.weekNumber === w.weekNumber);
      return {
        periodKey: `W${w.weekNumber}`,
        periodLabel: `Wk ${w.weekNumber}`,
        value: rows.length,
        lateReportedCount: rows.filter(r => r.isLateReported).length,
        recordCount: rows.length,
      };
    });

    const selectedWeekNum = selectedPeriodKey?.startsWith('W')
      ? Number(selectedPeriodKey.slice(1))
      : 8;

    return {
      title,
      description,
      units: 'alerts / week',
      source: 'IDSP 2026 Weekly PDFs',
      series: analyzeTimeSeries(raw, thresholds),
      matchingRecords: subset.filter(r => r.weekNumber === selectedWeekNum),
      isJe: false,
    };
  }, [temporalSeriesId, outbreaks, weeklySummaries, thresholds, selectedPeriodKey]);

  const handleSaveReview = (params: {
    signalId: string;
    nextStatus: SignalReviewStatus;
    outcome: string;
    notes: string;
    reviewerReference: string;
  }) => {
    setReviews(prev => applySignalReviewTransition(prev, params));
  };

  // Flatten all local review events for Signal History tab
  const allReviewEvents = useMemo(
    () =>
      Object.values(reviews)
        .flatMap(r => r.history)
        .sort((a, b) => b.reviewTimestamp.localeCompare(a.reviewTimestamp)),
    [reviews]
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6 lg:py-8">
      <EditorialPageHeader
        index="02"
        kicker="Early Signal Observatory"
        title="Early Signal Observatory"
        description="Transparent statistical monitoring across India's verified IDSP 2026 surveillance extracts and multi-year NCVBDC baselines — designed to surface unusual patterns, explain uncertainty, and guide human investigation."
        meta={`Static extract through ${formatIsoDateIST(detection.summary.mostRecentReportingDate)} · ${detection.summary.totalSourceRecords} records`}
        actions={
          <button
            type="button"
            onClick={() => setThresholdsOpen(v => !v)}
            aria-expanded={thresholdsOpen}
            className="an-btn-secondary"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Detection thresholds
          </button>
        }
      />

      {/* Persistent non-negotiable notice & data status strip */}
      <div className="mt-5 space-y-3">
        <ObservatoryNoticeBanner />

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-[var(--an-divider)] pb-3 text-xs text-[var(--an-ink-muted)]">
          <span>
            <strong className="font-semibold text-[var(--an-ink)]">Data freshness:</strong> Static verified PDF extract
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--an-ink)]">Last update:</strong>{' '}
            <span className="font-mono">{formatIsoDateIST(detection.summary.mostRecentReportingDate)}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--an-ink)]">Reporting period:</strong> 29 Dec 2025 – 29 Mar 2026 (Wk 1–13) + JE 2018–2026(P)
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--an-ink)]">Coverage:</strong> 30 states/UTs · 266 districts
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setTab('methods')}
            className="font-display font-semibold text-[var(--an-brand)] underline-offset-2 hover:underline"
          >
            Methodology &amp; limits
          </button>
        </div>
      </div>

      {/* Collapsible configurable threshold drawer */}
      {thresholdsOpen && (
        <section
          aria-label="Configurable detection thresholds"
          className="an-panel mt-4 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--an-divider)] pb-2.5">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--an-ink)]">
                Configurable statistical thresholds
              </h2>
              <p className="text-xs text-[var(--an-ink-muted)]">
                Changes re-run all statistical methods immediately in memory without altering source records.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setThresholds(DEFAULT_SIGNAL_THRESHOLDS)}
              className="an-btn-secondary"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset defaults
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs">
              <span className="flex justify-between font-medium text-[var(--an-ink)]">
                <span>Watchlist σ</span>
                <span className="font-mono">{thresholds.watchlistSigma.toFixed(1)}σ</span>
              </span>
              <input
                type="range"
                min={1.0}
                max={2.5}
                step={0.1}
                value={thresholds.watchlistSigma}
                onChange={e =>
                  setThresholds(t => ({ ...t, watchlistSigma: Number(e.target.value) }))
                }
                className="mt-1.5 w-full accent-[var(--an-brand)]"
              />
            </label>
            <label className="text-xs">
              <span className="flex justify-between font-medium text-[var(--an-ink)]">
                <span>Elevated σ</span>
                <span className="font-mono">{thresholds.elevatedSigma.toFixed(1)}σ</span>
              </span>
              <input
                type="range"
                min={2.0}
                max={4.0}
                step={0.1}
                value={thresholds.elevatedSigma}
                onChange={e =>
                  setThresholds(t => ({ ...t, elevatedSigma: Number(e.target.value) }))
                }
                className="mt-1.5 w-full accent-[var(--an-brand)]"
              />
            </label>
            <label className="text-xs">
              <span className="flex justify-between font-medium text-[var(--an-ink)]">
                <span>MA window</span>
                <span className="font-mono">{thresholds.movingAverageWindow} periods</span>
              </span>
              <input
                type="range"
                min={2}
                max={5}
                step={1}
                value={thresholds.movingAverageWindow}
                onChange={e =>
                  setThresholds(t => ({ ...t, movingAverageWindow: Number(e.target.value) }))
                }
                className="mt-1.5 w-full accent-[var(--an-brand)]"
              />
            </label>
            <label className="text-xs">
              <span className="flex justify-between font-medium text-[var(--an-ink)]">
                <span>CUSUM h</span>
                <span className="font-mono">{thresholds.cusumH.toFixed(1)}σ</span>
              </span>
              <input
                type="range"
                min={2.5}
                max={6.0}
                step={0.5}
                value={thresholds.cusumH}
                onChange={e =>
                  setThresholds(t => ({ ...t, cusumH: Number(e.target.value) }))
                }
                className="mt-1.5 w-full accent-[var(--an-brand)]"
              />
            </label>
            <label className="text-xs">
              <span className="flex justify-between font-medium text-[var(--an-ink)]">
                <span>EWMA λ</span>
                <span className="font-mono">{thresholds.ewmaLambda.toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={0.15}
                max={0.7}
                step={0.05}
                value={thresholds.ewmaLambda}
                onChange={e =>
                  setThresholds(t => ({ ...t, ewmaLambda: Number(e.target.value) }))
                }
                className="mt-1.5 w-full accent-[var(--an-brand)]"
              />
            </label>
          </div>
        </section>
      )}

      {/* Workflow tabs (Observe -> Detect -> Explain -> Investigate -> Validate -> Communicate) */}
      <nav
        aria-label="Early Signal Observatory sections"
        className="mt-5 flex gap-1 overflow-x-auto border-b border-[var(--an-divider)] pb-px"
      >
        {TABS.map(tab => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 font-display text-xs font-semibold transition-colors ${
                active
                  ? 'border-[var(--an-brand)] text-[var(--an-brand)]'
                  : 'border-transparent text-[var(--an-ink-muted)] hover:border-[var(--an-divider)] hover:text-[var(--an-ink)]'
              }`}
            >
              {tab.label}
              {tab.id === 'active' && (
                <span className="ml-1.5 font-mono text-[11px] tabular-nums opacity-80">
                  {detection.summary.totalSignals}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: Signal Overview */}
      {activeTab === 'overview' && (
        <section className="mt-6 space-y-6" aria-label="Signal Overview dashboard">
          {/* Supported KPI strip */}
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            {[
              {
                label: 'Detected signals',
                value: String(detection.summary.totalSignals),
                sub: `${detection.summary.byClassification.elevated} elevated · ${detection.summary.byClassification.watchlist} watchlist`,
              },
              {
                label: 'Awaiting review',
                value: String(reviewCounts.awaiting),
                sub: 'New or queued (local)',
              },
              {
                label: 'Under investigation',
                value: String(reviewCounts.underReview),
                sub: 'Active review (local)',
              },
              {
                label: 'Validated obs.',
                value: String(reviewCounts.validated),
                sub: 'Not outbreak confirmation',
              },
              {
                label: 'Areas represented',
                value: `${detection.summary.statesRepresented} states`,
                sub: `${detection.summary.districtsRepresented} repeat district(s)`,
              },
              {
                label: 'Date completeness',
                value: `${detection.summary.overallCompletenessPct.toFixed(1)}%`,
                sub: `${detection.summary.missingReportingDates} null late dates`,
              },
              {
                label: 'Latest report date',
                value: '29 Mar',
                sub: '2026 (IDSP Wk 13)',
              },
            ].map(kpi => (
              <div key={kpi.label} className="an-panel p-3.5">
                <dt className="text-[11px] font-medium text-[var(--an-ink-muted)]">{kpi.label}</dt>
                <dd className="an-kpi-value mt-1.5 text-2xl font-bold text-[var(--an-ink)]">
                  {kpi.value}
                </dd>
                <dd className="mt-1 text-[11px] text-[var(--an-ink-subtle)]">{kpi.sub}</dd>
              </div>
            ))}
          </dl>

          {/* Primary visualizations */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <WeeklySignalActivityChart
                series={nationalWeeklySeries}
                periodLabel="IDSP Wk 1–13 (29 Dec 2025 – 29 Mar 2026)"
              />
            </div>
            <div className="lg:col-span-5">
              <ClassificationBreakdownChart signals={detection.signals} reviews={reviews} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <DiseaseDistributionChart signals={detection.signals} />
            </div>
            <div className="lg:col-span-6">
              <ReportingCompletenessChart weeklySummaries={weeklySummaries} />
            </div>
          </div>

          {/* Geographic mini-map + recent signal table */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <SignalMap
                signals={detection.signals}
                selectedSignalId={selectedSignal?.signalId ?? null}
                onSelectSignal={openSignalInvestigation}
              />
            </div>
            <div className="an-panel flex flex-col p-4 lg:col-span-6">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--an-divider)] pb-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--an-ink)]">
                    Priority signals for review
                  </h3>
                  <p className="text-xs text-[var(--an-ink-muted)]">
                    Top statistical deviations ordered by classification and z-score.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('active')}
                  className="an-btn-secondary"
                >
                  View all {detection.summary.totalSignals}
                </button>
              </div>
              <div className="mt-2 divide-y divide-[var(--an-divider)]">
                {detection.signals.slice(0, 7).map(sig => (
                  <button
                    key={sig.signalId}
                    type="button"
                    onClick={() => openSignalInvestigation(sig.signalId)}
                    className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-[var(--an-canvas)]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-display text-xs font-bold text-[var(--an-ink)]">
                          {sig.indicatorLabel}
                        </span>
                        <SignalClassificationTag classification={sig.classification} compact />
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--an-ink-muted)]">
                        {sig.district ? `${sig.district}, ${sig.state}` : sig.state} ·{' '}
                        {sig.observedValue ?? 'N/A'} {sig.metricUnit}
                        {sig.zScore !== null ? ` (${sig.zScore > 0 ? '+' : ''}${sig.zScore.toFixed(2)}σ)` : ''}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--an-ink-subtle)]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: Active Signals */}
      {activeTab === 'active' && (
        <section className="mt-6 space-y-4" aria-label="Active Signals explorer">
          <div className="an-panel p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <label htmlFor="sig-search" className="sr-only">
                  Search signals
                </label>
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--an-ink-subtle)]" aria-hidden="true" />
                <input
                  id="sig-search"
                  type="search"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search ID, disease, district…"
                  className="w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] py-2 pl-8 pr-3 text-xs text-[var(--an-ink)]"
                />
              </div>

              <select
                aria-label="Filter by disease"
                value={diseaseFilter}
                onChange={e => setDiseaseFilter(e.target.value)}
                className="rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-2 text-xs text-[var(--an-ink)]"
              >
                <option value="all">All diseases</option>
                {diseaseOptions.map(d => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by state"
                value={stateFilter}
                onChange={e => setStateFilter(e.target.value)}
                className="rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-2 text-xs text-[var(--an-ink)]"
              >
                <option value="all">All states / regions</option>
                {stateOptions.map(st => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by classification"
                value={classFilter}
                onChange={e => setClassFilter(e.target.value)}
                className="rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-2 text-xs text-[var(--an-ink)]"
              >
                <option value="all">All classifications</option>
                {(Object.keys(CLASSIFICATION_META) as SignalClassification[]).map(c => (
                  <option key={c} value={c}>
                    {CLASSIFICATION_META[c].label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by detection method"
                value={methodFilter}
                onChange={e => setMethodFilter(e.target.value)}
                className="rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-2 text-xs text-[var(--an-ink)]"
              >
                <option value="all">All detection methods</option>
                {(Object.keys(DETECTION_METHOD_META) as DetectionMethodId[]).map(m => (
                  <option key={m} value={m}>
                    {DETECTION_METHOD_META[m].shortLabel}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by review status"
                value={reviewFilter}
                onChange={e => setReviewFilter(e.target.value)}
                className="rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-2 text-xs text-[var(--an-ink)]"
              >
                <option value="all">All review statuses</option>
                {ALL_SIGNAL_REVIEW_STATUSES.map(st => (
                  <option key={st} value={st}>
                    {SIGNAL_REVIEW_STATUS_META[st].label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by evidence quality"
                value={qualityFilter}
                onChange={e => setQualityFilter(e.target.value)}
                className="rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-2 text-xs text-[var(--an-ink)]"
              >
                <option value="all">All evidence qualities</option>
                {qualityOptions.map(q => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>

              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[var(--an-ink-muted)]">
                  {filteredSignals.length} / {detection.signals.length} shown
                </span>
                {hasActiveFilters && (
                  <button type="button" onClick={clearFilters} className="an-btn-secondary">
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {filteredSignals.length === 0 ? (
            <EmptySignalState
              kind={hasActiveFilters ? 'empty' : 'no_anomaly'}
              title={
                hasActiveFilters
                  ? 'No qualifying signals match the current filters'
                  : 'No statistical anomaly detected under current thresholds'
              }
              message={
                hasActiveFilters
                  ? 'Try clearing one or more filters to inspect detected statistical signals.'
                  : 'Adjust thresholds or inspect the Data Quality tab to review dataset coverage.'
              }
              action={
                hasActiveFilters ? (
                  <button type="button" onClick={clearFilters} className="an-btn-primary">
                    Clear filters
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="an-panel overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                <thead className="border-b border-[var(--an-divider)] bg-[var(--an-sidebar)] font-display text-[11px] font-semibold text-[var(--an-ink-muted)]">
                  <tr>
                    <th className="px-3 py-2.5">Signal ID &amp; indicator</th>
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort('disease')} className="inline-flex items-center gap-1 hover:text-[var(--an-ink)]">
                        Disease <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort('geography')} className="inline-flex items-center gap-1 hover:text-[var(--an-ink)]">
                        Geography <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">Raw count</th>
                    <th className="px-3 py-2.5 text-right">
                      <button type="button" onClick={() => toggleSort('deviation')} className="inline-flex items-center gap-1 hover:text-[var(--an-ink)]">
                        Deviation <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort('classification')} className="inline-flex items-center gap-1 hover:text-[var(--an-ink)]">
                        Classification <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5">Evidence quality</th>
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort('review')} className="inline-flex items-center gap-1 hover:text-[var(--an-ink)]">
                        Review <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--an-divider)]">
                  {filteredSignals.map(sig => {
                    const rev = reviews[sig.signalId]?.status ?? 'new';
                    return (
                      <tr
                        key={sig.signalId}
                        className="transition-colors hover:bg-[var(--an-canvas)]"
                      >
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => openSignalInvestigation(sig.signalId)}
                            className="text-left group"
                          >
                            <div className="font-mono text-[11px] font-semibold text-[var(--an-brand)] group-hover:underline">
                              {sig.signalId}
                            </div>
                            <div className="mt-0.5 text-[11.5px] font-medium text-[var(--an-ink)]">
                              {sig.indicatorLabel}
                            </div>
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-[var(--an-ink)]">{sig.disease}</td>
                        <td className="px-3 py-2.5 text-[var(--an-ink-muted)]">
                          {sig.district ? `${sig.district}, ${sig.state}` : sig.state}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--an-ink)]">
                          {sig.observedValue ?? 'N/A'}{' '}
                          <span className="text-[10px] text-[var(--an-ink-subtle)]">
                            {sig.metricUnit}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--an-ink)]">
                          {sig.zScore !== null ? (
                            <>
                              {sig.zScore > 0 ? '+' : ''}
                              {sig.zScore.toFixed(2)}σ
                              {sig.baselineValue !== null && (
                                <div className="text-[10px] text-[var(--an-ink-subtle)]">
                                  vs {sig.baselineValue}
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-[var(--an-ink-subtle)]">No baseline</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <SignalClassificationTag classification={sig.classification} compact />
                        </td>
                        <td className="px-3 py-2.5">
                          <EvidenceQualityTag label={sig.evidenceQuality.overallLabel} compact />
                        </td>
                        <td className="px-3 py-2.5">
                          <SignalReviewTag status={rev} compact />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Geographic Intelligence */}
      {activeTab === 'geography' && (
        <section className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12" aria-label="Geographic signal intelligence">
          <div className="lg:col-span-8">
            <SignalMap
              signals={filteredSignals}
              selectedSignalId={selectedSignal?.signalId ?? null}
              onSelectSignal={openSignalInvestigation}
            />
          </div>
          <div className="an-panel flex flex-col p-4 lg:col-span-4">
            <h3 className="font-display text-sm font-bold text-[var(--an-ink)]">
              State &amp; district signals ({filteredSignals.filter(s => s.geographicLevel !== 'national').length})
            </h3>
            <p className="mt-1 text-xs text-[var(--an-ink-muted)]">
              Raw counts are NOT ranked as population-level risk because official 2026 district
              denominators are unavailable. Click any location to investigate.
            </p>
            <div className="mt-3 max-h-[400px] divide-y divide-[var(--an-divider)] overflow-y-auto">
              {filteredSignals
                .filter(s => s.geographicLevel !== 'national')
                .map(sig => (
                  <button
                    key={sig.signalId}
                    type="button"
                    onClick={() => openSignalInvestigation(sig.signalId)}
                    className="flex w-full items-start justify-between gap-2 py-2.5 text-left hover:bg-[var(--an-canvas)]"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-xs font-bold text-[var(--an-ink)]">
                        {sig.district ? `${sig.district}, ${sig.state}` : sig.state}
                      </div>
                      <div className="text-[11px] text-[var(--an-ink-muted)]">
                        {sig.disease} · {sig.observedValue ?? 'N/A'} {sig.metricUnit}
                      </div>
                      <div className="mt-1">
                        <SignalClassificationTag classification={sig.classification} compact />
                      </div>
                    </div>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[var(--an-ink-subtle)]" aria-hidden="true" />
                  </button>
                ))}
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: Temporal Analysis */}
      {activeTab === 'temporal' && (
        <section className="mt-6 space-y-5" aria-label="Temporal analysis workspace">
          <div className="an-panel flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="temporal-series" className="font-display text-xs font-semibold text-[var(--an-ink)]">
                Time series:
              </label>
              <select
                id="temporal-series"
                value={temporalSeriesId}
                onChange={e => {
                  setTemporalSeriesId(e.target.value);
                  setSelectedPeriodKey(null);
                }}
                className="rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-3 py-2 text-xs text-[var(--an-ink)]"
              >
                <option value="idsp:all">India — All Diseases (IDSP Wk 1–13)</option>
                <optgroup label="IDSP 2026 Diseases (Wk 1–13)">
                  {temporalOptions.diseases.map(d => (
                    <option key={d} value={`disease:${d}`}>
                      {d}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="IDSP 2026 States (Wk 1–13)">
                  {temporalOptions.states.map(st => (
                    <option key={st} value={`state:${st}`}>
                      {st}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="NCVBDC Japanese Encephalitis (2018–2026P)">
                  {temporalOptions.jeStates.map(st => (
                    <option key={st} value={`je:${st}`}>
                      JE — {st}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <span className="text-[11px] text-[var(--an-ink-muted)]">
              Missing cells render as explicit gaps — never zero-filled.
            </span>
          </div>

          <TemporalControlChart
            title={temporalAnalysis.title}
            description={temporalAnalysis.description}
            series={temporalAnalysis.series}
            units={temporalAnalysis.units}
            source={temporalAnalysis.source}
            onSelectPeriod={setSelectedPeriodKey}
          />

          {/* Period values table */}
          <div className="an-panel overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead className="border-b border-[var(--an-divider)] bg-[var(--an-sidebar)] font-display text-[11px] font-semibold text-[var(--an-ink-muted)]">
                <tr>
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2 text-right">Observed</th>
                  <th className="px-3 py-2 text-right">Lagged MA</th>
                  <th className="px-3 py-2 text-right">Baseline mean</th>
                  <th className="px-3 py-2 text-right">Watch UCL</th>
                  <th className="px-3 py-2 text-right">CUSUM</th>
                  <th className="px-3 py-2 text-right">EWMA</th>
                  <th className="px-3 py-2">Status / Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--an-divider)]">
                {temporalAnalysis.series.map(pt => (
                  <tr key={pt.periodKey} className={pt.isMissing ? 'bg-[var(--an-canvas)]' : ''}>
                    <td className="px-3 py-2 font-mono font-medium text-[var(--an-ink)]">
                      {pt.periodLabel}
                      {pt.isProvisional && (
                        <span className="ml-1.5 text-[10px] font-semibold text-[#7A4800]">(P)</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {pt.isMissing ? 'NOT_REPORTED' : pt.value}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                      {pt.movingAverage ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                      {pt.baselineMean ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                      {pt.upperWatchLimit ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                      {pt.cusumUpper ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--an-ink-muted)]">
                      {pt.ewmaValue ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-[11px]">
                      {pt.isMissing ? (
                        <span className="text-[#4A5560]">Missing source cell (null)</span>
                      ) : pt.isProvisional ? (
                        <span className="text-[#7A4800]">Provisional partial year</span>
                      ) : pt.flag === 'elevated' ? (
                        <span className="font-semibold text-[#8F3719]">Elevated limit breached</span>
                      ) : pt.flag === 'watchlist' ? (
                        <span className="font-semibold text-[#7A4800]">Watch threshold crossed</span>
                      ) : (
                        <span className="text-[var(--an-ink-subtle)]">Within baseline limits</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!temporalAnalysis.isJe && temporalAnalysis.matchingRecords.length > 0 && (
            <div className="an-panel p-4">
              <h3 className="font-display text-sm font-bold text-[var(--an-ink)]">
                Underlying source records — {selectedPeriodKey ?? 'W8'} ({temporalAnalysis.matchingRecords.length})
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {temporalAnalysis.matchingRecords.slice(0, 18).map(r => (
                  <Link
                    key={r.id}
                    to={`/investigation/${encodeURIComponent(r.id)}`}
                    className="rounded-sm border border-[var(--an-divider)] bg-[var(--an-canvas)] px-2 py-1 font-mono text-[11px] text-[var(--an-brand)] hover:border-[var(--an-brand)]"
                  >
                    {r.id} · {r.district} ({r.cases ?? 'N/A'})
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: Signal Investigation */}
      {activeTab === 'investigation' && (
        <section className="mt-6 space-y-4" aria-label="Signal Investigation workspace">
          {selectedSignal ? (
            <>
              <div className="an-panel flex flex-wrap items-center justify-between gap-3 p-3.5">
                <label htmlFor="select-inv-signal" className="font-display text-xs font-semibold text-[var(--an-ink)]">
                  Investigating signal:
                </label>
                <select
                  id="select-inv-signal"
                  value={selectedSignal.signalId}
                  onChange={e => setTab('investigation', e.target.value)}
                  className="min-w-[260px] flex-1 rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-3 py-1.5 font-mono text-xs text-[var(--an-ink)] sm:max-w-lg"
                >
                  {detection.signals.map(s => (
                    <option key={s.signalId} value={s.signalId}>
                      {s.signalId} — {s.indicatorLabel} ({CLASSIFICATION_META[s.classification].shortLabel})
                    </option>
                  ))}
                </select>
              </div>

              <SignalInvestigationPanel
                signal={selectedSignal}
                review={reviews[selectedSignal.signalId]}
                onSaveReview={handleSaveReview}
              />
            </>
          ) : (
            <EmptySignalState
              title="No signal selected"
              message="Select a signal from the Active Signals table or Overview to inspect its evidence."
            />
          )}
        </section>
      )}

      {/* TAB 6: Detection Methods */}
      {activeTab === 'methods' && (
        <section className="mt-6 space-y-5" aria-label="Statistical detection methods">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(Object.keys(DETECTION_METHOD_META) as DetectionMethodId[]).map(methodId => {
              const m = DETECTION_METHOD_META[methodId];
              const run = detection.runs.find(r => r.method === methodId);
              return (
                <article key={methodId} className="an-panel p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-[var(--an-ink)]">
                      {m.label}
                    </h3>
                    {run && (
                      <span
                        className={`font-mono text-[10.5px] font-semibold ${
                          run.executionStatus === 'completed'
                            ? 'text-[#1C635C]'
                            : 'text-[#7A4800]'
                        }`}
                      >
                        {run.executionStatus === 'completed' ? 'Active' : 'Limited data'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--an-ink-muted)]">
                    {m.description}
                  </p>
                  <dl className="mt-3 space-y-1.5 border-t border-[var(--an-divider)] pt-2.5 text-[11.5px]">
                    <div>
                      <dt className="font-semibold text-[var(--an-ink)]">Assumptions:</dt>
                      <dd className="text-[var(--an-ink-muted)]">{m.assumptions}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-[var(--an-ink)]">Limitations:</dt>
                      <dd className="text-[var(--an-ink-muted)]">{m.limitations}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-[var(--an-ink)]">Appropriate for:</dt>
                      <dd className="text-[var(--an-ink-muted)]">{m.appropriateFor}</dd>
                    </div>
                    {run && (
                      <div className="pt-1 font-mono text-[10.5px] text-[var(--an-ink-subtle)]">
                        Run {run.runId} · v{run.methodVersion} · {run.signalsGenerated} signal(s) tagged
                      </div>
                    )}
                  </dl>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 7: Signal History */}
      {activeTab === 'history' && (
        <section className="mt-6 space-y-5" aria-label="Signal history and auditability">
          <div className="rounded border border-[#E5CA99] bg-[#FBF3E4] px-4 py-3 text-xs text-[#5C3600]">
            <strong>Persistence disclosure:</strong> Signal generation logs are deterministically
            derived from the static verified source datasets. Review transitions below are stored
            locally in this browser for demonstration — without a persistent authenticated backend,
            browser storage is NOT a secure or authoritative audit log.
          </div>

          <div className="an-panel p-4">
            <h3 className="font-display text-sm font-bold text-[var(--an-ink)]">
              Local review transitions ({allReviewEvents.length})
            </h3>
            {allReviewEvents.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--an-ink-muted)]">
                No local review transitions recorded yet. Open any signal in Signal Investigation to
                record a review decision.
              </p>
            ) : (
              <ol className="mt-3 divide-y divide-[var(--an-divider)] text-xs">
                {allReviewEvents.map(ev => (
                  <li key={ev.reviewId} className="py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openSignalInvestigation(ev.signalId)}
                        className="font-mono text-[11px] font-semibold text-[var(--an-brand)] hover:underline"
                      >
                        {ev.signalId}
                      </button>
                      <span className="font-mono text-[10.5px] text-[var(--an-ink-subtle)]">
                        {formatTimestampIST(ev.reviewTimestamp)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[var(--an-ink)]">
                      {ev.previousStatus ? `${SIGNAL_REVIEW_STATUS_META[ev.previousStatus].label} → ` : ''}
                      <strong>{SIGNAL_REVIEW_STATUS_META[ev.reviewStatus].label}</strong> ·{' '}
                      {ev.outcome} ({ev.reviewerReference}, local demo)
                    </div>
                    {ev.notes && <div className="mt-0.5 text-[var(--an-ink-muted)]">{ev.notes}</div>}
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="an-panel overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead className="border-b border-[var(--an-divider)] bg-[var(--an-sidebar)] font-display text-[11px] font-semibold text-[var(--an-ink-muted)]">
                <tr>
                  <th className="px-3 py-2">Signal ID</th>
                  <th className="px-3 py-2">Method</th>
                  <th className="px-3 py-2">Reporting period</th>
                  <th className="px-3 py-2">Classification</th>
                  <th className="px-3 py-2">Dataset version</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--an-divider)]">
                {detection.signals.map(sig => (
                  <tr key={sig.signalId}>
                    <td className="px-3 py-2 font-mono text-[11px] font-semibold text-[var(--an-brand)]">
                      <button
                        type="button"
                        onClick={() => openSignalInvestigation(sig.signalId)}
                        className="hover:underline"
                      >
                        {sig.signalId}
                      </button>
                    </td>
                    <td className="px-3 py-2 text-[var(--an-ink)]">
                      {DETECTION_METHOD_META[sig.detectionMethod].shortLabel}
                    </td>
                    <td className="px-3 py-2 text-[var(--an-ink-muted)]">
                      {sig.reportingPeriodLabel}
                    </td>
                    <td className="px-3 py-2">
                      <SignalClassificationTag classification={sig.classification} compact />
                    </td>
                    <td className="px-3 py-2 font-mono text-[10.5px] text-[var(--an-ink-subtle)]">
                      {sig.datasetVersion}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 8: Data Quality */}
      {activeTab === 'quality' && (
        <section className="mt-6 space-y-5" aria-label="Data quality validation checks">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-lg font-bold text-[var(--an-ink)]">
                Automated data-quality &amp; safety checks
              </h2>
              <p className="text-xs text-[var(--an-ink-muted)]">
                Questionable records are surfaced transparently and never silently discarded or zero-filled.
              </p>
            </div>
            <Link to="/data-quality" className="an-btn-secondary">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open Full Data Sources &amp; Registry
            </Link>
          </div>

          <div className="an-panel divide-y divide-[var(--an-divider)]">
            {detection.dataQualityChecks.map(check => (
              <div
                key={check.id}
                className="grid grid-cols-1 gap-2 p-4 md:grid-cols-12 md:items-start md:gap-4"
              >
                <div className="md:col-span-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`font-mono text-[10.5px] font-semibold uppercase ${
                        check.status === 'pass'
                          ? 'text-[#1C635C]'
                          : check.status === 'issue'
                            ? 'text-[#8F3719]'
                            : 'text-[#7A4800]'
                      }`}
                    >
                      {check.status === 'pass' ? 'Pass' : check.status === 'issue' ? 'Issue' : 'Warning'}
                    </span>
                    <span className="font-mono text-[10.5px] text-[var(--an-ink-subtle)]">
                      · {check.datasetId}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-xs font-bold text-[var(--an-ink)]">
                    {check.title}
                  </h3>
                </div>
                <div className="text-xs text-[var(--an-ink)] md:col-span-5">
                  {check.summary}
                </div>
                <div className="text-[11px] text-[var(--an-ink-muted)] md:col-span-3">
                  <strong className="text-[var(--an-ink)]">Handling rule:</strong>{' '}
                  {check.handlingRule}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

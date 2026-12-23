import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Compass, RotateCcw, X } from 'lucide-react';

interface TourStep {
  title: string;
  route: string;
  description: string;
  evidenceNote: string;
}

const DEMO_STEPS: TourStep[] = [
  {
    title: 'Overview & Signal Triage',
    route: '/',
    description:
      'Start with all 529 real 2026 IDSP outbreak alerts (Weeks 1–13), separated transparently into Observed, Derived, and Unavailable metrics.',
    evidenceNote: '15,669 cases · 17 deaths · 30 States/UTs',
  },
  {
    title: 'Explainable Intelligence Findings',
    route: '/',
    description:
      'Every analytical summary expands to show exact calculation rules, cited IDSP outbreak IDs, missing fields, and recommended verification steps.',
    evidenceNote: 'Zero unverified causal claims',
  },
  {
    title: 'Outbreak Timeline Explorer (Wk 8)',
    route: '/timeline?week=8',
    description:
      'Step across Weeks 1–13 or switch to custom onset date ranges to examine week-over-week shifts and late-reported tables.',
    evidenceNote: 'Week 8: 58 alerts · Week 13: 43 alerts',
  },
  {
    title: 'India Risk Map (State Level)',
    route: '/map',
    description:
      'Choropleth fills use square-root scaling across 30 reporting states; hatched stone regions mean zero reported alerts, never “low risk”.',
    evidenceNote: '37 State/UT & 760 District GeoJSON polygons',
  },
  {
    title: 'State Drill-Down: Kerala',
    route: '/map?state=Kerala',
    description:
      'Geographic search or clicking a state zooms smoothly via fitBounds and updates the India → State → District breadcrumb.',
    evidenceNote: 'Deep link: /map?state=Kerala',
  },
  {
    title: 'District Drill-Down: Ernakulam',
    route: '/map?state=Kerala&district=Ernakulam',
    description:
      'Inspect district-level alerts, weekly trend bars, and centroid markers guaranteed to stay crisp above polygon fills.',
    evidenceNote: 'District centroids — never patient addresses',
  },
  {
    title: 'Case Study Brief: Nipah Virus',
    route: '/investigation/WB%2FPAR%2F2026%2F3%2F76',
    description:
      'Examine full source provenance (PDF p.49–50), official status separate from local analyst review, and field lab details.',
    evidenceNote: 'Record WB/PAR/2026/3/76 · West Bengal',
  },
  {
    title: 'Case Study Brief: Fatal AGE Cluster',
    route: '/investigation/KL%2FERN%2F2026%2F01%2F12',
    description:
      'Trace how fatal institutional clusters preserve verbatim IDSP field notes alongside derived severity scoring and local analyst annotations.',
    evidenceNote: 'Record KL/ERN/2026/01/12 · 28 cases, 3 deaths',
  },
  {
    title: 'One-Click Printable PDF Brief',
    route: '/print-brief?state=West%20Bengal',
    description:
      'Compile a formatted, print-ready draft brief scoped by geography, week, or disease — with vector chart, evidence table, and disclaimers.',
    evidenceNote: 'Status: Draft — Awaiting analyst review',
  },
  {
    title: 'Data Quality & Trust Centre',
    route: '/data-quality',
    description:
      'Audit 0 duplicate IDs, 59 honest null reporting dates, the searchable Data Dictionary, analytical formulas, and future backend architecture.',
    evidenceNote: '529 / 529 records cross-validated vs PDFs',
  },
];

export function DemoTourController({
  active,
  onClose,
}: {
  active: boolean;
  onClose: () => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    if (active) {
      setStepIdx(0);
      navigate(DEMO_STEPS[0].route);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  if (!active) return null;

  const step = DEMO_STEPS[stepIdx];
  const goTo = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(DEMO_STEPS.length - 1, nextIdx));
    setStepIdx(clamped);
    navigate(DEMO_STEPS[clamped].route);
  };

  return (
    <aside
      aria-label="Guided demonstration walkthrough"
      className="no-print fixed bottom-4 left-4 z-[900] w-[360px] max-w-[calc(100vw-2rem)] rounded border border-[#1E4D6B] bg-white shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-[#DDD8CE] bg-[#1E4D6B] px-3.5 py-2 text-white">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          Guided Demo · Step {stepIdx + 1} of {DEMO_STEPS.length}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Exit guided demonstration"
          className="rounded p-0.5 text-white/80 hover:bg-white/15 hover:text-white"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-3.5">
        <h2 className="font-serif text-sm font-bold text-[#1C242B]">{step.title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-[#4A5560]">{step.description}</p>
        <div className="mt-2 rounded border border-[#DDD8CE] bg-[#F7F6F2] px-2.5 py-1 font-mono text-[10px] text-[#3B5B78]">
          {step.evidenceNote}
        </div>

        {/* Progress bar */}
        <div className="mt-3 h-1 w-full overflow-hidden rounded bg-[#EFECE6]">
          <div
            className="h-full bg-[#1E4D6B] transition-all"
            style={{ width: `${((stepIdx + 1) / DEMO_STEPS.length) * 100}%` }}
          />
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => goTo(stepIdx - 1)}
              className="inline-flex items-center gap-1 rounded border border-[#6E7780] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C242B] hover:bg-[#EFECE6] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              onClick={() => goTo(0)}
              aria-label="Restart demo tour"
              className="inline-flex items-center gap-1 rounded border border-[#DDD8CE] bg-white px-2 py-1 text-xs text-[#4A5560] hover:bg-[#EFECE6]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
          {stepIdx < DEMO_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => goTo(stepIdx + 1)}
              className="inline-flex items-center gap-1 rounded bg-[#1E4D6B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#14354A]"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="rounded bg-[#2B6A5B] px-3 py-1 text-xs font-semibold text-white hover:opacity-90"
            >
              Finish Demo
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

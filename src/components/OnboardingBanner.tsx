import { useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { useAnalystState } from '../hooks/useAnalystState';
import { useNavigate } from 'react-router-dom';

const TOUR_STEPS = [
  {
    title: 'Real 2026 IDSP Surveillance Foundation',
    body: 'All 529 outbreak records across Weeks 1–13 (29 Dec 2025 – 29 Mar 2026) were extracted directly from 304 pages of NCDC/IDSP Weekly Outbreak Report PDFs. Zero records are fabricated.',
    route: '/',
    cta: 'View Triage Queue',
  },
  {
    title: 'Interactive State & District Risk Map',
    body: 'Explore OpenStreetMap boundaries with real 37-state and 760-district GeoJSON polygons. Regions with zero reports use a neutral hatched stone pattern — never interpreted as low risk.',
    route: '/map',
    cta: 'Open Risk Map',
  },
  {
    title: 'Evidence-First Graph, Forecasts & Briefs',
    body: 'Inspect confirmed source links vs derived associations in the Cluster Graph, test illustrative counterfactual scenarios, and export unreviewed draft briefs with analyst notes saved locally.',
    route: '/graph',
    cta: 'Explore Graph',
  },
];

export function OnboardingBanner() {
  const { state, dismissOnboarding } = useAnalystState();
  const [step, setStep] = useState(0);
  const navigate = useNavigate();

  // Respect ?autostart=1 to skip onboarding cleanly
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  if (state.onboardingDismissed || autostart) return null;

  const current = TOUR_STEPS[step];

  return (
    <section
      aria-label="Guided platform orientation"
      className="no-print border-b border-[#B8D4CA] bg-[#E6EFF4] px-4 py-2.5 lg:px-6"
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1 text-xs leading-relaxed text-[#1C242B]">
          <span className="font-mono text-[11px] font-semibold text-[#1E4D6B]">
            Orientation {step + 1}/{TOUR_STEPS.length}
          </span>
          <span aria-hidden="true" className="mx-2 text-[#6E7780]">·</span>
          <strong className="font-semibold">{current.title}:</strong>{' '}
          <span className="text-[#4A5560]">{current.body}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(current.route)}
            className="whitespace-nowrap text-xs font-semibold text-[#1E4D6B] underline underline-offset-2 hover:text-[#14354A]"
          >
            {current.cta}
          </button>
          {step < TOUR_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep(s => s + 1)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-[#1E4D6B] bg-white px-2.5 py-1 text-xs font-semibold text-[#1E4D6B] hover:bg-[#1E4D6B] hover:text-white"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={dismissOnboarding}
              className="whitespace-nowrap rounded bg-[#1E4D6B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#14354A]"
            >
              Done
            </button>
          )}
          <button
            type="button"
            onClick={dismissOnboarding}
            aria-label="Dismiss guided orientation"
            className="rounded p-1 text-[#4A5560] hover:bg-white/70 hover:text-[#1C242B]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}

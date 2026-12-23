import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  X,
} from 'lucide-react';
import { getExtractionAudit } from '../services/surveillanceApi';
import { formatNumber } from '../utils/format';

interface SlideData {
  kicker: string;
  title: string;
  subtitle: string;
  bullets: { heading: string; detail: string }[];
  callout?: { label: string; value: string; note: string }[];
  links?: { label: string; to: string }[];
}

export function PresentationModePage() {
  const audit = getExtractionAudit();
  const navigate = useNavigate();
  const [slideIdx, setSlideIdx] = useState(0);

  const slides: SlideData[] = [
    {
      kicker: '01 · Introduction',
      title: 'AarogyNet',
      subtitle: 'Public-Health Outbreak Intelligence Platform — transforming weekly surveillance PDFs into transparent, explainable geographic intelligence.',
      callout: [
        { label: 'IDSP Records', value: String(audit.recordsExtracted), note: '100% matched vs PDF charts' },
        { label: 'Reported Cases', value: formatNumber(audit.totalCases), note: 'Weeks 1–13 (2026)' },
        { label: 'States / Districts', value: `${audit.uniqueStates} / ${audit.uniqueDistricts}`, note: 'Real GeoJSON boundaries' },
        { label: 'Anomalies', value: String(audit.anomalyCount), note: '0 duplicate IDs' },
      ],
      bullets: [
        { heading: 'Decision-Support Mandate', detail: 'Supports qualified epidemiologists and district health authorities — never autonomously diagnoses patients or declares outbreaks.' },
        { heading: 'Civic Maritime & Stone Design', detail: 'Calm, high-contrast institutional typography built for rapid triage and print-ready reporting.' },
      ],
    },
    {
      kicker: '02 · Problem Statement',
      title: 'Surveillance data exists — clarity does not',
      subtitle: 'Weekly outbreak bulletins are locked inside 304 pages of multi-table PDFs, slowing triage, geographic inspection, and transparent communication.',
      bullets: [
        { heading: 'Fragmented Cross-Week Context', detail: 'Analysts manually scroll PDF pages to spot recurring district–disease patterns or compare late-reported outbreaks.' },
        { heading: 'Opaque Risk Communication', detail: 'Static maps and spreadsheets rarely separate observed counts from derived scores, missing dates, or illustrative scenarios.' },
        { heading: 'Slow Briefing Workflows', detail: 'Compiling district-level summaries with source page references and analyst notes takes hours of manual formatting.' },
      ],
    },
    {
      kicker: '03 · Platform Capabilities',
      title: 'End-to-end transparent intelligence workflow',
      subtitle: 'Every screen separates Observed IDSP data, Derived heuristics, Illustrative simulations, and Unavailable denominators.',
      bullets: [
        { heading: 'Signal Triage & Explainable Engine', detail: 'Filterable queue with expandable audit cards showing exact formulas, cited IDs, missing fields, and verification steps.' },
        { heading: 'GIS Risk Map & Timeline Explorer', detail: 'Interactive State/District choropleth, geographic search, fitBounds drill-down, and Week 1–13 playback with late-report separation.' },
        { heading: 'Cluster Graph, Forecast & Scenario Lab', detail: 'Evidence-tiered d3-force network, damped linear forecast with backtest, and 6-slider counterfactual lab with ±20% sensitivity band.' },
      ],
      links: [
        { label: 'Explore Overview', to: '/' },
        { label: 'Open Timeline Explorer', to: '/timeline' },
        { label: 'Launch Scenario Lab', to: '/scenarios' },
      ],
    },
    {
      kicker: '04 · Interactive GIS Showcase',
      title: 'State → District → Outbreak spatial drill-down',
      subtitle: 'Built on Leaflet with 37 State/UT and 760 District GeoJSON polygons plus documented district centroid markers.',
      bullets: [
        { heading: 'Honest Missing-Data Encoding', detail: 'Zero-report polygons render in neutral hatched stone — never green or “safe” — preventing false reassurance.' },
        { heading: 'Unavailable Metrics Stay Locked', detail: 'Incidence per 100k, admissions, and reporting completeness % are intentionally disabled where denominators are absent.' },
        { heading: 'One-Click Geographic Search', detail: 'Jump directly from India overview into any active State or District with auto-zoom and linked outbreak briefs.' },
      ],
      links: [
        { label: 'Open Live Risk Map', to: '/map' },
        { label: 'Inspect Kerala Districts', to: '/map?state=Kerala' },
      ],
    },
    {
      kicker: '05 · Source-Backed Case Study 1',
      title: 'Nipah Virus Signal — North 24 Parganas, West Bengal',
      subtitle: 'Record WB/PAR/2026/3/76 · IDSP Week 3 (PDF pp. 49–50) · Observed: 2 cases, 1 death.',
      callout: [
        { label: 'Official Status', value: 'Under Surveillance', note: 'Preserved verbatim' },
        { label: 'Reporting Lag', value: '1 day', note: 'Onset 13 Jan → Rep 14 Jan' },
        { label: 'Derived Triage', value: 'Critical', note: 'High-consequence + fatality' },
      ],
      bullets: [
        { heading: 'Why This Matters', detail: 'Case volume alone (2 cases) would bury this alert. Our transparent severity heuristic surfaces priority pathogens and fatalities immediately.' },
        { heading: 'Traceable Verification', detail: 'Brief links directly to source PDF pages, RT-PCR confirmation context (AIIMS Kalyani / NIV Pune), and negative contact-tracing counts.' },
      ],
      links: [
        { label: 'Open Live Brief (WB/PAR/2026/3/76)', to: '/investigation/WB%2FPAR%2F2026%2F3%2F76' },
        { label: 'Generate Printable West Bengal Brief', to: '/print-brief?state=West%20Bengal' },
      ],
    },
    {
      kicker: '06 · Source-Backed Case Study 2',
      title: 'Fatal Acute Gastroenteritis Cluster — Ernakulam, Kerala',
      subtitle: 'Record KL/ERN/2026/01/12 · IDSP Week 1 (PDF pp. 8–9) · Observed: 28 cases, 3 deaths.',
      callout: [
        { label: 'Official Status', value: 'Under Surveillance', note: 'Preserved verbatim' },
        { label: 'CFR (Derived)', value: '10.7%', note: '3 / 28 reported cases' },
        { label: 'Setting', value: 'Institutional', note: 'Rehabilitation centre cluster' },
      ],
      bullets: [
        { heading: 'Context Beyond Raw Counts', detail: 'Full narrative comments extracted from the source PDF preserve institutional exposure context, chlorination response, and timeline details.' },
        { heading: 'Separate Analyst Workflow', detail: 'Local reviewers can acknowledge, escalate, or annotate records without ever overwriting the official IDSP government status.' },
      ],
      links: [
        { label: 'Open Live Brief (KL/ERN/2026/01/12)', to: '/investigation/KL%2FERN%2F2026%2F01%2F12' },
      ],
    },
    {
      kicker: '07 · Data Integrity Framework',
      title: 'Built to earn public-health trust',
      subtitle: 'Every figure is auditable, reproducible, and honest about what the source PDF does and does not contain.',
      bullets: [
        { heading: 'Zero Fabricated Records or Dates', detail: 'All 59 late-reported records preserve reportingDate as null instead of coercing lag to 0 or copying onset dates.' },
        { heading: 'Co-Occurrence, Never Unproven Causality', detail: 'Cross-week district–disease matches are explicitly labeled unlinked co-occurrences because the PDF lacks persistent outbreak keys.' },
        { heading: 'Live Data Dictionary & Audit Centre', detail: 'Complete field provenance matrix, unit-tested calculations, duplicate ID checks (0), and documented analytical formulas.' },
      ],
      links: [
        { label: 'Open Data Quality & Trust Centre', to: '/data-quality' },
      ],
    },
    {
      kicker: '08 · Future Backend Roadmap',
      title: 'Ready for institutional deployment',
      subtitle: 'Frontend-only today, cleanly decoupled behind src/services/surveillanceApi.ts for seamless API integration.',
      bullets: [
        { heading: 'Automated IHIP / PDF Ingestion', detail: 'Scheduled extraction pipeline with cover-chart validation, persistent outbreak linkage IDs, and raw file archiving.' },
        { heading: 'PostGIS & Denominator Integration', detail: 'Join official population projections and facility rosters to unlock true incidence per 100k and reporting completeness %.' },
        { heading: 'Role-Based Access & Immutable Audit Logs', detail: 'Move analyst notes, brief reviews, and approvals from browser localStorage to authenticated server-side governance.' },
      ],
      links: [
        { label: 'View Architecture Blueprint', to: '/data-quality' },
        { label: 'Return to Live Platform', to: '/' },
      ],
    },
  ];

  const current = slides[slideIdx];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setSlideIdx(i => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setSlideIdx(i => Math.max(0, i - 1));
      } else if (e.key === 'Escape') {
        navigate('/');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, slides.length]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--an-canvas)] text-[var(--an-ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-[var(--an-brand)] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to slide content
      </a>

      {/* Top Bar */}
      <header className="border-b border-[var(--an-divider)] bg-[var(--an-surface)] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="font-editorial text-base font-bold tracking-tight text-[var(--an-brand)]">
              AarogyNet
            </span>
            <span className="text-[var(--an-divider)]" aria-hidden="true">|</span>
            <span className="truncate font-mono text-[11px] text-[var(--an-ink-muted)]">
              Presentation · Slide {slideIdx + 1} / {slides.length}
            </span>
          </div>
          <Link to="/" className="an-btn-secondary shrink-0">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Exit
          </Link>
        </div>
      </header>

      {/* Slide Stage */}
      <main id="main-content" className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-10">
        <div className="an-panel border-t-4 border-t-[var(--an-brand)] p-6 sm:p-10 md:p-12">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--an-brand)]">
            {current.kicker}
          </p>
          <h1 className="mt-2 font-editorial text-2xl font-bold tracking-tight text-[var(--an-ink)] sm:text-3xl md:text-4xl">
            {current.title}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--an-ink-muted)] sm:text-base">
            {current.subtitle}
          </p>

          {current.callout && (
            <div
              className={`mt-6 grid grid-cols-2 divide-y divide-[var(--an-divider)] overflow-hidden rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] sm:divide-y-0 sm:divide-x ${
                current.callout.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-4'
              }`}
            >
              {current.callout.map(c => (
                <div key={c.label} className="p-3.5 sm:p-4">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wide text-[var(--an-ink-muted)]">
                    {c.label}
                  </div>
                  <div className="an-kpi-value mt-1 text-xl text-[var(--an-brand)]">
                    {c.value}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--an-ink-muted)]">{c.note}</div>
                </div>
              ))}
            </div>
          )}

          <div
            className={`mt-7 grid grid-cols-1 gap-4 ${
              current.bullets.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
            }`}
          >
            {current.bullets.map(b => (
              <div key={b.heading} className="an-panel-soft p-4">
                <h2 className="text-sm font-bold text-[var(--an-ink)]">{b.heading}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--an-ink-muted)]">{b.detail}</p>
              </div>
            ))}
          </div>

          {current.links && current.links.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[var(--an-divider)] pt-5">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--an-ink-muted)]">
                Live view:
              </span>
              {current.links.map(l => (
                <Link
                  key={l.to + l.label}
                  to={l.to}
                  className="an-btn-secondary border-[var(--an-brand)] bg-[var(--an-brand-tint)] text-[var(--an-brand)] hover:bg-[var(--an-brand)] hover:text-white"
                >
                  {l.label}
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Footer Controls */}
      <footer className="border-t border-[var(--an-divider)] bg-[var(--an-surface)] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            disabled={slideIdx === 0}
            onClick={() => setSlideIdx(i => Math.max(0, i - 1))}
            className="an-btn-secondary disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Previous</span>
          </button>

          <div className="flex items-center gap-1.5 overflow-x-auto py-1" role="tablist" aria-label="Slide selector">
            {slides.map((s, i) => (
              <button
                key={s.kicker}
                type="button"
                role="tab"
                aria-selected={i === slideIdx}
                aria-label={`Slide ${i + 1}: ${s.title}`}
                onClick={() => setSlideIdx(i)}
                className={`h-2 shrink-0 rounded-full transition-all ${
                  i === slideIdx
                    ? 'w-6 bg-[var(--an-brand)]'
                    : 'w-2 bg-[var(--an-divider)] hover:bg-[var(--an-brand)]/50'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            disabled={slideIdx === slides.length - 1}
            onClick={() => setSlideIdx(i => Math.min(slides.length - 1, i + 1))}
            className="an-btn-primary disabled:opacity-40"
          >
            <span className="hidden sm:inline">Next</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>
  );
}

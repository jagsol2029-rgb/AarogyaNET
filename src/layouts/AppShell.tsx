import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  Bell,
  ChevronDown,
  Compass,
  Download,
  Menu,
  Palette,
  Presentation,
  Search,
  X,
} from 'lucide-react';
import { useAnalystState } from '../hooks/useAnalystState';
import { getExtractionAudit, getOutbreakById } from '../services/surveillanceApi';
import { Breadcrumbs, TrustNotice, type BreadcrumbItem } from '../components/EditorialPrimitives';
import { ModelHealthModal } from '../components/ModelHealthModal';
import { GlobalSearchModal } from '../components/GlobalSearchModal';
import { ActivityDrawer } from '../components/ActivityDrawer';
import { ExportBriefModal } from '../components/ExportBriefModal';
import { OnboardingBanner } from '../components/OnboardingBanner';
import { DemoTourController } from '../components/DemoTourController';
import { OfflineBanner } from '../components/OfflineBanner';

interface NavEntry {
  to: string;
  label: string;
  end?: boolean;
  matchPrefixes?: string[];
  description?: string;
}

const PRIMARY_NAV: NavEntry[] = [
  { to: '/', label: 'Overview', end: true },
  { to: '/signals', label: 'Signals', matchPrefixes: ['/signals'] },
  { to: '/atlas', label: 'Atlas', matchPrefixes: ['/atlas', '/map'] },
  { to: '/evidence', label: 'Evidence', matchPrefixes: ['/evidence'] },
  { to: '/stories', label: 'Stories', matchPrefixes: ['/stories', '/reports'] },
  { to: '/timeline', label: 'Timeline', matchPrefixes: ['/timeline'] },
  { to: '/graph', label: 'Clusters', matchPrefixes: ['/graph'] },
  { to: '/forecast', label: 'Forecast', matchPrefixes: ['/forecast'] },
];

const SECONDARY_NAV: NavEntry[] = [
  { to: '/scenarios', label: 'Scenarios', description: 'What-if preparedness modeling' },
  { to: '/environment', label: 'Environment & MH Pilot', description: 'Week 26 pilot, weather & WASH' },
  { to: '/history', label: 'Historical Intelligence', description: 'JE baseline & dengue death audit' },
  { to: '/data-quality', label: 'Data Sources & Quality', description: 'Provenance registry & extraction audit' },
  { to: '/investigation', label: 'Investigation Brief', description: 'Field record dossier & notes' },
  { to: '/palette', label: 'Palette Explorer', description: 'Themes & WCAG contrast checks' },
];

const ROUTE_LABELS: Record<string, string> = {
  '/signals': 'Early Signal Observatory',
  '/map': 'India Digital Atlas',
  '/atlas': 'India Digital Atlas',
  '/timeline': 'Outbreak Surveillance Timeline',
  '/graph': 'Cluster Analysis',
  '/forecast': 'Forecast & Resource Demand',
  '/scenarios': 'Preparedness Scenarios',
  '/environment': 'Environment & Maharashtra Pilot',
  '/history': 'Historical Intelligence',
  '/reports': 'Public Health Story Engine',
  '/stories': 'Public Health Story Engine',
  '/evidence': 'Evidence-Based Solution Engine',
  '/palette': 'Palette Explorer',
  '/data-quality': 'Data Sources & Quality',
  '/investigation': 'Investigation Brief',
  '/print-brief': 'Printable Brief',
};

function isNavActive(entry: NavEntry, pathname: string): boolean {
  if (entry.end) return pathname === entry.to;
  if (entry.matchPrefixes) {
    return entry.matchPrefixes.some(p => pathname === p || pathname.startsWith(`${p}/`));
  }
  return pathname === entry.to || pathname.startsWith(`${entry.to}/`);
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [modelHealthOpen, setModelHealthOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [demoActive, setDemoActive] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  const { unreadActivityCount, toasts, dismissToast } = useAnalystState();
  const audit = getExtractionAudit();
  const location = useLocation();

  const activeBriefMatch = location.pathname.match(/^\/investigation\/(.+)$/);
  const activeRecord = activeBriefMatch
    ? getOutbreakById(decodeURIComponent(activeBriefMatch[1]))
    : undefined;

  const isSecondaryActive = SECONDARY_NAV.some(item => isNavActive(item, location.pathname));

  const breadcrumbs = useMemo<BreadcrumbItem[]>(() => {
    const p = location.pathname;
    if (p === '/') return [];
    if (p.startsWith('/investigation/') && activeRecord) {
      return [
        { label: 'Overview', to: '/' },
        { label: 'Investigation Brief', to: '/investigation' },
        { label: activeRecord.id },
      ];
    }
    if (p.startsWith('/signals/')) {
      const sigId = decodeURIComponent(p.slice('/signals/'.length));
      return [
        { label: 'Overview', to: '/' },
        { label: 'Early Signal Observatory', to: '/signals' },
        { label: sigId },
      ];
    }
    const base = `/${p.split('/')[1] || ''}`;
    const label = ROUTE_LABELS[base];
    if (!label) return [{ label: 'Overview', to: '/' }];
    return [{ label: 'Overview', to: '/' }, { label }];
  }, [location.pathname, activeRecord]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!moreOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [moreOpen]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setMoreOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--an-canvas)] text-[var(--an-ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded focus:bg-[var(--an-brand)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Persistent Single-Row Editorial Header */}
      <header className="no-print sticky top-0 z-40 border-b border-[var(--an-divider)] bg-[var(--an-surface)]">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 lg:gap-6 lg:px-6">
          {/* Brand zone */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(v => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="rounded p-1.5 text-[var(--an-ink)] transition-colors hover:bg-[var(--an-sidebar)] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link
              to="/"
              className="whitespace-nowrap shrink-0 font-editorial text-lg font-bold tracking-[-0.03em] text-[var(--an-brand)] transition-colors hover:text-[var(--an-brand-hover)]"
            >
              AarogyNet
            </Link>
          </div>

          {/* Primary navigation */}
          <nav aria-label="Primary" className="hidden items-center gap-4 lg:flex xl:gap-5">
            {PRIMARY_NAV.map(item => {
              const active = isNavActive(item, location.pathname);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`whitespace-nowrap shrink-0 border-b-2 py-[17px] font-display text-[13px] font-semibold transition-colors ${
                    active
                      ? item.to === '/evidence'
                        ? 'border-[var(--an-research)] text-[var(--an-research-ink)]'
                        : 'border-[var(--an-brand)] text-[var(--an-brand)]'
                      : 'border-transparent text-[var(--an-ink-muted)] hover:border-[var(--an-divider)] hover:text-[var(--an-ink)]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {/* Secondary sections dropdown */}
            <div ref={moreRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen(v => !v)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                className={`inline-flex whitespace-nowrap shrink-0 items-center gap-1 border-b-2 py-[17px] font-display text-[13px] font-semibold transition-colors ${
                  isSecondaryActive || moreOpen
                    ? 'border-[var(--an-brand)] text-[var(--an-brand)]'
                    : 'border-transparent text-[var(--an-ink-muted)] hover:border-[var(--an-divider)] hover:text-[var(--an-ink)]'
                }`}
              >
                Explore
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${moreOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  aria-label="Additional workspaces"
                  className="absolute right-0 top-full z-50 mt-0 w-72 rounded-b border border-t-0 border-[var(--an-divider)] bg-[var(--an-surface)] p-2 shadow-lg"
                >
                  {SECONDARY_NAV.map(sub => {
                    const active = isNavActive(sub, location.pathname);
                    return (
                      <Link
                        key={sub.to}
                        role="menuitem"
                        to={sub.to}
                        onClick={() => setMoreOpen(false)}
                        className={`block rounded px-3 py-2 transition-colors ${
                          active
                            ? 'bg-[var(--an-brand-tint)] text-[var(--an-brand)]'
                            : 'text-[var(--an-ink)] hover:bg-[var(--an-canvas)]'
                        }`}
                      >
                        <div className="font-display text-xs font-semibold">{sub.label}</div>
                        {sub.description && (
                          <div className="mt-0.5 text-[11px] text-[var(--an-ink-muted)]">
                            {sub.description}
                          </div>
                        )}
                      </Link>
                    );
                  })}
                  <div className="mt-1 border-t border-[var(--an-divider)] pt-1">
                    <Link
                      role="menuitem"
                      to="/presentation"
                      onClick={() => setMoreOpen(false)}
                      className="flex items-center gap-2 rounded px-3 py-2 font-display text-xs font-semibold text-[var(--an-ink)] transition-colors hover:bg-[var(--an-canvas)]"
                    >
                      <Presentation className="h-3.5 w-3.5 text-[var(--an-brand)]" aria-hidden="true" />
                      Presentation Deck
                    </Link>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        setDemoActive(true);
                      }}
                      className="flex w-full items-center gap-2 rounded px-3 py-2 text-left font-display text-xs font-semibold text-[var(--an-ink)] transition-colors hover:bg-[var(--an-canvas)]"
                    >
                      <Compass className="h-3.5 w-3.5 text-[var(--an-teal-ink)]" aria-hidden="true" />
                      Guided Walkthrough
                    </button>
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Right utility & primary action zone */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Global search (Ctrl+K)"
              title="Search records, evidence, locations (Ctrl+K)"
              className="inline-flex h-8 items-center gap-1.5 rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] px-2 text-[var(--an-ink-muted)] transition-colors hover:border-[var(--an-brand)] hover:text-[var(--an-brand)]"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden font-mono text-[10px] text-[var(--an-ink-subtle)] xl:inline">
                ⌘K
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActivityOpen(true)}
              aria-label={`Activity log and recently viewed${unreadActivityCount ? ` (${unreadActivityCount} unread)` : ''}`}
              title="Activity & recently viewed"
              className="relative inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] text-[var(--an-ink-muted)] transition-colors hover:border-[var(--an-brand)] hover:text-[var(--an-brand)]"
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              {unreadActivityCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded bg-[#881C24] px-1 font-mono text-[9px] font-semibold text-white">
                  {unreadActivityCount > 9 ? '9+' : unreadActivityCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="an-btn-primary h-8 px-3 py-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export</span>
            </button>
          </div>
        </div>

        {/* Tablet / Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="max-h-[75vh] overflow-y-auto border-t border-[var(--an-divider)] bg-[var(--an-surface)] px-4 py-4 lg:hidden"
          >
            <div className="mb-2 text-[11px] font-display font-semibold text-[var(--an-ink-muted)]">
              Core intelligence
            </div>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {PRIMARY_NAV.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={() =>
                    `rounded px-3 py-2 text-sm font-semibold transition-colors ${
                      isNavActive(item, location.pathname)
                        ? item.to === '/evidence'
                          ? 'bg-[var(--an-research-tint)] text-[var(--an-research-ink)]'
                          : 'bg-[var(--an-brand-tint)] text-[var(--an-brand)]'
                        : 'text-[var(--an-ink)] hover:bg-[var(--an-sidebar)]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>

            <div className="mb-2 mt-4 border-t border-[var(--an-divider)] pt-3 text-[11px] font-display font-semibold text-[var(--an-ink-muted)]">
              Analysis &amp; governance
            </div>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {SECONDARY_NAV.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `rounded px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[var(--an-brand-tint)] text-[var(--an-brand)]'
                        : 'text-[var(--an-ink-muted)] hover:bg-[var(--an-sidebar)] hover:text-[var(--an-ink)]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[var(--an-divider)] pt-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setDemoActive(true);
                }}
                className="an-btn-secondary w-full"
              >
                <Compass className="h-3.5 w-3.5 text-[var(--an-brand)]" aria-hidden="true" />
                Guided demo
              </button>
              <Link to="/presentation" className="an-btn-secondary w-full">
                <Presentation className="h-3.5 w-3.5 text-[var(--an-brand)]" aria-hidden="true" />
                Present
              </Link>
              <Link to="/palette" className="an-btn-secondary w-full">
                <Palette className="h-3.5 w-3.5 text-[var(--an-brand)]" aria-hidden="true" />
                Palettes
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setModelHealthOpen(true);
                }}
                className="an-btn-secondary w-full"
              >
                <Activity className="h-3.5 w-3.5 text-[var(--an-brand)]" aria-hidden="true" />
                Audit summary
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* Nested Route Breadcrumbs */}
      <Breadcrumbs items={breadcrumbs} />

      {/* Subtle offline cached-data banner */}
      <OfflineBanner />

      {/* Non-blocking first-time guided tour */}
      <OnboardingBanner />

      {/* Main Content */}
      <main id="main-content" className="flex-1">
        {children}
      </main>

      {/* Persistent Institutional Disclaimer & Provenance Footer */}
      <footer className="no-print mt-12 border-t border-[var(--an-divider)] bg-[var(--an-sidebar)] px-4 py-5 lg:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <TrustNotice compact />
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--an-ink-muted)]">
            <span className="font-mono text-[11px] tabular-nums">
              IDSP Wk 1–13 · {audit.recordsExtracted} records
            </span>
            <span aria-hidden="true" className="text-[var(--an-control-border)]">
              ·
            </span>
            <Link
              to="/stories"
              className="font-display font-semibold text-[var(--an-brand)] underline-offset-2 hover:underline"
            >
              Stories &amp; PDF
            </Link>
            <span aria-hidden="true" className="text-[var(--an-control-border)]">
              ·
            </span>
            <Link
              to="/palette"
              className="font-display font-semibold text-[var(--an-brand)] underline-offset-2 hover:underline"
            >
              Palettes
            </Link>
            <span aria-hidden="true" className="text-[var(--an-control-border)]">
              ·
            </span>
            <Link
              to="/data-quality"
              className="font-display font-semibold text-[var(--an-brand)] underline-offset-2 hover:underline"
            >
              Data Quality
            </Link>
            <span aria-hidden="true" className="text-[var(--an-control-border)]">
              ·
            </span>
            <button
              type="button"
              onClick={() => setModelHealthOpen(true)}
              className="font-display font-semibold text-[var(--an-ink)] underline-offset-2 hover:underline"
            >
              Audit
            </button>
          </div>
        </div>
      </footer>

      {/* Global Modals, Drawers & Guided Demo */}
      <DemoTourController active={demoActive} onClose={() => setDemoActive(false)} />
      <ModelHealthModal open={modelHealthOpen} onClose={() => setModelHealthOpen(false)} />
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <ActivityDrawer open={activityOpen} onClose={() => setActivityOpen(false)} />
      <ExportBriefModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        activeRecord={activeRecord}
      />

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="no-print fixed bottom-4 right-4 z-[60] flex max-w-sm flex-col gap-2"
        >
          {toasts.map(t => (
            <div
              key={t.id}
              className={`flex items-start justify-between gap-3 rounded border px-4 py-2.5 text-xs font-medium shadow-md ${
                t.tone === 'error'
                  ? 'border-[#D9AEB2] bg-[#F9E7E9] text-[#881C24]'
                  : t.tone === 'success'
                    ? 'border-[#B5D4CE] bg-[#E6F1ED] text-[#1C635C]'
                    : 'border-[var(--an-divider)] bg-[var(--an-surface)] text-[var(--an-ink)]'
              }`}
            >
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss message"
                className="opacity-70 transition-opacity hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

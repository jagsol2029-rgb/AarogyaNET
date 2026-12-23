import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Calendar, Compass, MapPin, Search, X } from 'lucide-react';
import { getOutbreakRecordsSync, getWeeklySummaries } from '../services/surveillanceApi';
import { getGovernmentGuidance } from '../utils/evidenceEngine';
import { SeverityLabel } from './SeverityTag';
import { formatIsoDateIST, formatNumber } from '../utils/format';

interface SearchEntry {
  id: string;
  group: 'Workspaces' | 'Weeks' | 'Locations' | 'Evidence' | 'Outbreak Records';
  title: string;
  subtitle: string;
  route: string;
  severity?: 'baseline' | 'watchlist' | 'elevated' | 'critical';
  code?: string;
}

const WORKSPACES = [
  { title: 'Overview & Signal Triage', subtitle: 'National IDSP Wk 1–13 surveillance desk', route: '/' },
  { title: 'India Digital Atlas', subtitle: 'Choropleth map, district comparison & provenance', route: '/atlas' },
  { title: 'Evidence-Based Solution Engine', subtitle: 'Government guidance, PubMed search & review workflow', route: '/evidence' },
  { title: 'Public Health Story Engine', subtitle: 'Simple, Student & Research editions + PDF export', route: '/stories' },
  { title: 'Timeline Explorer', subtitle: 'Weekly progression & lag distribution', route: '/timeline' },
  { title: 'Cluster Analysis Graph', subtitle: 'Repeat district–disease networks', route: '/graph' },
  { title: 'Forecast & Resource Demand', subtitle: 'Illustrative short-horizon projections', route: '/forecast' },
  { title: 'Preparedness Scenarios', subtitle: 'Simulated what-if surge exercises', route: '/scenarios' },
  { title: 'Environment & Maharashtra Pilot', subtitle: 'Week 26 MH pilot, weather & WASH context', route: '/environment' },
  { title: 'Historical Intelligence', subtitle: 'NCVBDC JE baseline & dengue mortality audit', route: '/history' },
  { title: 'Data Sources & Quality', subtitle: 'Verified provenance registry & extraction audit', route: '/data-quality' },
  { title: 'Palette Explorer', subtitle: '5 themes & WCAG AA contrast checks', route: '/palette' },
];

const SUGGESTED_CHIPS = ['Nipah', 'Measles', 'Kerala', 'Atlas', 'Evidence', 'GJ/ARV'];

export function GlobalSearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const records = useMemo(() => getOutbreakRecordsSync(), []);
  const summaries = useMemo(() => getWeeklySummaries(), []);
  const guidance = useMemo(() => getGovernmentGuidance(), []);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const entries = useMemo<SearchEntry[]>(() => {
    const q = query.trim().toLowerCase();

    if (!q) {
      return records
        .slice()
        .sort((a, b) => b.severityScore - a.severityScore)
        .slice(0, 6)
        .map(rec => ({
          id: `rec:${rec.id}`,
          group: 'Outbreak Records',
          code: rec.id,
          severity: rec.severity,
          title: `${rec.disease} — ${rec.district}, ${rec.state}`,
          subtitle: `Wk ${rec.weekNumber} · ${formatNumber(rec.cases)} cases · ${formatNumber(rec.deaths)} deaths · ${formatIsoDateIST(rec.startDateIso)}`,
          route: `/investigation/${encodeURIComponent(rec.id)}`,
        }));
    }

    const out: SearchEntry[] = [];

    for (const w of WORKSPACES) {
      if (`${w.title} ${w.subtitle} ${w.route}`.toLowerCase().includes(q)) {
        out.push({
          id: `ws:${w.route}`,
          group: 'Workspaces',
          title: w.title,
          subtitle: w.subtitle,
          route: w.route,
        });
      }
      if (out.filter(x => x.group === 'Workspaces').length >= 4) break;
    }

    const wkMatches = summaries.filter(s =>
      `wk ${s.weekNumber} week ${s.weekNumber} ${s.periodLabel ?? ''}`.toLowerCase().includes(q)
    );
    for (const s of wkMatches.slice(0, 3)) {
      out.push({
        id: `wk:${s.weekNumber}`,
        group: 'Weeks',
        title: `IDSP Week ${s.weekNumber} timeline`,
        subtitle: `${s.periodLabel ?? ''} · ${s.extractedCount} alerts · ${formatNumber(s.totalCases)} cases`,
        route: `/timeline?week=${s.weekNumber}`,
      });
    }

    const seenLoc = new Set<string>();
    for (const r of records) {
      const stKey = `st:${r.state}`;
      if (!seenLoc.has(stKey) && r.state.toLowerCase().includes(q)) {
        seenLoc.add(stKey);
        out.push({
          id: stKey,
          group: 'Locations',
          title: r.state,
          subtitle: 'State / UT — Open on India Digital Atlas',
          route: `/atlas?state=${encodeURIComponent(r.state)}`,
        });
      }
      const distKey = `dt:${r.state}::${r.district}`;
      if (!seenLoc.has(distKey) && r.district.toLowerCase().includes(q)) {
        seenLoc.add(distKey);
        out.push({
          id: distKey,
          group: 'Locations',
          title: `${r.district}, ${r.state}`,
          subtitle: 'District — Zoom on India Digital Atlas',
          route: `/atlas?state=${encodeURIComponent(r.state)}&district=${encodeURIComponent(r.district)}`,
        });
      }
      if (out.filter(x => x.group === 'Locations').length >= 5) break;
    }

    for (const g of guidance) {
      const text = `${g.diseases.join(' ')} ${g.title} ${g.agency} ${g.agencyFull} ${g.evidenceDescription}`.toLowerCase();
      if (text.includes(q)) {
        out.push({
          id: `ev:${g.id}`,
          group: 'Evidence',
          title: g.title,
          subtitle: `${g.agency} · ${g.diseases.slice(0, 3).join(', ')}`,
          route: `/evidence?disease=${encodeURIComponent(g.diseases[0] ?? 'ALL')}`,
        });
      }
      if (out.filter(x => x.group === 'Evidence').length >= 3) break;
    }

    const recMatches = records
      .filter(r =>
        `${r.id} ${r.disease} ${r.state} ${r.district} ${r.setting} ${r.startDateIso ?? ''} ${r.reportingDateIso ?? ''} ${r.startDate ?? ''} wk ${r.weekNumber} week ${r.weekNumber}`
          .toLowerCase()
          .includes(q)
      )
      .sort((a, b) => b.severityScore - a.severityScore)
      .slice(0, 10);

    for (const rec of recMatches) {
      out.push({
        id: `rec:${rec.id}`,
        group: 'Outbreak Records',
        code: rec.id,
        severity: rec.severity,
        title: `${rec.disease} — ${rec.district}, ${rec.state}`,
        subtitle: `Wk ${rec.weekNumber} · ${formatNumber(rec.cases)} cases · Onset ${formatIsoDateIST(rec.startDateIso)} · ${rec.reportingDateIso ? `Reported ${formatIsoDateIST(rec.reportingDateIso)}` : 'Late table'}`,
        route: `/investigation/${encodeURIComponent(rec.id)}`,
      });
    }

    return out;
  }, [query, records, summaries, guidance]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${activeIndex}"]`);
    if (el && 'scrollIntoView' in el) {
      (el as HTMLElement).scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const handleSelect = (entry: SearchEntry) => {
    navigate(entry.route);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex(i => (entries.length === 0 ? 0 : (i + 1) % entries.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex(i => (entries.length === 0 ? 0 : (i - 1 + entries.length) % entries.length));
      } else if (e.key === 'Enter' && entries[activeIndex]) {
        e.preventDefault();
        handleSelect(entries[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  let flatIdx = -1;
  const groups: SearchEntry['group'][] = [
    'Workspaces',
    'Weeks',
    'Locations',
    'Evidence',
    'Outbreak Records',
  ];

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-start justify-center bg-[#1C242B]/45 p-4 pt-16"
      role="dialog"
      aria-modal="true"
      aria-label="Global outbreak and evidence search"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl overflow-hidden rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] shadow-xl"
      >
        <div className="flex items-center gap-3 border-b border-[var(--an-divider)] px-4 py-3.5">
          <Search className="h-4 w-4 text-[var(--an-ink-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search pages, diseases, districts, outbreak IDs, or guidance..."
            aria-label="Search pages, diseases, districts, outbreak IDs, or guidance"
            className="w-full bg-transparent text-sm text-[var(--an-ink)] placeholder:text-[var(--an-ink-subtle)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded p-1 text-[var(--an-ink-muted)] transition-colors hover:bg-[var(--an-sidebar)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--an-divider)] bg-[var(--an-canvas)] px-4 py-2">
          <span className="text-xs font-medium text-[var(--an-ink-muted)]">Try:</span>
          {SUGGESTED_CHIPS.map(chip => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                setQuery(chip);
                inputRef.current?.focus();
              }}
              className="rounded border border-[var(--an-divider)] bg-[var(--an-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--an-brand)] transition-colors hover:border-[var(--an-brand)] hover:bg-[var(--an-brand-tint)]"
            >
              {chip}
            </button>
          ))}
        </div>

        <div ref={listRef} className="max-h-96 overflow-y-auto">
          {entries.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-[var(--an-ink-muted)]">
              No pages, evidence items, locations, or records match “{query}”.
            </div>
          ) : (
            groups.map(groupName => {
              const items = entries.filter(e => e.group === groupName);
              if (items.length === 0) return null;
              return (
                <div key={groupName}>
                  <div className="sticky top-0 border-b border-[var(--an-divider)] bg-[var(--an-sidebar)] px-4 py-1.5 text-xs font-display font-semibold text-[var(--an-ink-muted)]">
                    {groupName === 'Outbreak Records' && !query.trim()
                      ? 'Priority signals (type to search all 529 records)'
                      : `${groupName} (${items.length})`}
                  </div>
                  <div className="divide-y divide-[var(--an-divider)]">
                    {items.map(item => {
                      flatIdx += 1;
                      const currentIdx = flatIdx;
                      const isActive = currentIdx === activeIndex;
                      return (
                        <button
                          key={item.id}
                          data-idx={currentIdx}
                          type="button"
                          onMouseEnter={() => setActiveIndex(currentIdx)}
                          onClick={() => handleSelect(item)}
                          className={`flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left transition-colors ${
                            isActive
                              ? item.group === 'Evidence'
                                ? 'bg-[var(--an-research-tint)]'
                                : 'bg-[var(--an-brand-tint)]'
                              : 'bg-[var(--an-surface)] hover:bg-[var(--an-canvas)]'
                          }`}
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            {item.group === 'Workspaces' && (
                              <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[var(--an-brand)]" aria-hidden="true" />
                            )}
                            {item.group === 'Weeks' && (
                              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--an-brand)]" aria-hidden="true" />
                            )}
                            {item.group === 'Locations' && (
                              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--an-teal-ink)]" aria-hidden="true" />
                            )}
                            {item.group === 'Evidence' && (
                              <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--an-research-ink)]" aria-hidden="true" />
                            )}
                            <div className="min-w-0">
                              {item.code && item.severity && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-medium text-[var(--an-brand)]">
                                    {item.code}
                                  </span>
                                  <span aria-hidden="true" className="text-[var(--an-divider)]">
                                    ·
                                  </span>
                                  <SeverityLabel tier={item.severity} />
                                </div>
                              )}
                              <div className="truncate font-display text-sm font-semibold text-[var(--an-ink)]">
                                {item.title}
                              </div>
                              <div className="truncate text-xs text-[var(--an-ink-muted)] tabular-nums">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--an-ink-subtle)]" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--an-divider)] bg-[var(--an-canvas)] px-4 py-2 font-mono text-[11px] text-[var(--an-ink-muted)]">
          <span>↑↓ Navigate · Enter open · Esc close</span>
          <span>{records.length} IDSP records · {guidance.length} guidance briefs</span>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import L from 'leaflet';
import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Flag,
  MessageSquarePlus,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getOutbreakById, getOutbreakRecordsSync } from '../services/surveillanceApi';
import { useAnalystState } from '../hooks/useAnalystState';
import { buildInvestigationBriefMarkdown } from '../utils/analytics';
import {
  DISPOSITION_META,
  formatIsoDateIST,
  formatNumber,
  formatPercent,
  formatTimestampIST,
} from '../utils/format';
import {
  DispositionLabel,
  ProvenanceNote,
  SeverityLabel,
} from '../components/SeverityTag';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EditorialPageHeader } from '../components/EditorialPrimitives';
import type { AnalystDisposition } from '../types/surveillance';

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function InvestigationBriefPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const allRecords = getOutbreakRecordsSync();
  const { state: analystState, recordView, setDisposition, addNote, logExport } = useAnalystState();

  const sortedIds = useMemo(
    () =>
      allRecords
        .slice()
        .sort((a, b) => b.severityScore - a.severityScore || (b.deaths ?? 0) - (a.deaths ?? 0))
        .map(r => r.id),
    [allRecords]
  );

  // Default to the highest-priority fatal outbreak when visiting /investigation without an ID
  const targetId = id ? decodeURIComponent(id) : sortedIds[0];
  const record = getOutbreakById(targetId);

  const [noteInput, setNoteInput] = useState('');
  const [confirmAction, setConfirmAction] = useState<AnalystDisposition | null>(null);
  const miniMapRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (record) {
      recordView(record.id);
    }
  }, [record, recordView]);

  // Mini Leaflet map centered on outbreak district centroid
  useEffect(() => {
    if (!miniMapRef.current || !record || record.lat === null || record.lng === null) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(miniMapRef.current, {
      center: [record.lat, record.lng],
      zoom: 7,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 14,
    }).addTo(map);

    L.circleMarker([record.lat, record.lng], {
      radius: 9,
      fillColor: (record.deaths ?? 0) > 0 ? '#881C24' : '#1E4D6B',
      fillOpacity: 0.85,
      color: '#FFFFFF',
      weight: 2,
    })
      .bindPopup(
        `<strong>${record.district}, ${record.state}</strong><br/><span style="font-size:11px">District centroid (${record.geoResolution ?? 'mapped'})</span>`
      )
      .addTo(map);

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [record]);

  const relatedRecords = useMemo(() => {
    if (!record) return [];
    return allRecords
      .filter(
        r =>
          r.id !== record.id &&
          ((r.state === record.state && r.district === record.district) ||
            (r.state === record.state && r.disease === record.disease))
      )
      .sort((a, b) => b.severityScore - a.severityScore)
      .slice(0, 6);
  }, [allRecords, record]);

  const districtDiseaseTrend = useMemo(() => {
    if (!record) return [];
    const subset = allRecords.filter(
      r => r.state === record.state && r.disease === record.disease
    );
    return Array.from({ length: 13 }, (_, i) => i + 1).map(wk => ({
      label: `W${wk}`,
      cases: subset
        .filter(r => r.weekNumber === wk)
        .reduce((s, r) => s + (r.cases ?? 0), 0),
    }));
  }, [allRecords, record]);

  if (!record) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-editorial text-2xl font-bold text-[var(--an-ink)]">
          Outbreak record not found
        </h1>
        <p className="mt-2 text-sm text-[var(--an-ink-muted)]">
          No IDSP 2026 record matched ID <span className="font-mono font-semibold">{targetId}</span>.
        </p>
        <Link
          to="/"
          className="an-btn-primary mt-5"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Return to overview
        </Link>
      </div>
    );
  }

  const currentIdx = sortedIds.indexOf(record.id);
  const prevId = currentIdx > 0 ? sortedIds[currentIdx - 1] : null;
  const nextId = currentIdx >= 0 && currentIdx < sortedIds.length - 1 ? sortedIds[currentIdx + 1] : null;

  const recState = analystState.records[record.id];
  const disposition: AnalystDisposition = recState?.disposition ?? 'unreviewed';
  const notes = recState?.notes ?? [];

  const handleExportBrief = () => {
    const md = buildInvestigationBriefMarkdown(
      record,
      notes,
      DISPOSITION_META[disposition].label,
      recState?.rationale
    );
    downloadText(
      `aarogynet-brief-${record.id.replace(/\//g, '_')}.md`,
      md,
      'text/markdown;charset=utf-8'
    );
    logExport(`Exported draft brief for ${record.id}.`, record.id);
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    addNote(record.id, noteInput);
    setNoteInput('');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <EditorialPageHeader
        accent={record.deaths && record.deaths > 0 ? 'brand' : 'teal'}
        kicker={`Investigation brief · ${record.id} · Week ${record.weekNumber} · PDF p. ${record.sourcePageStart}${record.sourcePageEnd !== record.sourcePageStart ? `–${record.sourcePageEnd}` : ''}`}
        title={`${record.disease} — ${record.district}, ${record.state}`}
        description={`Draft brief · Unreviewed by a qualified professional${record.isLateReported ? ' · Late-reported table' : ''}`}
        meta={<SeverityLabel tier={record.severity} showScore={record.severityScore} />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Jump to outbreak record"
              value={record.id}
              onChange={e => navigate(`/investigation/${encodeURIComponent(e.target.value)}`)}
              className="max-w-[240px] rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--an-ink)]"
            >
              {allRecords
                .slice()
                .sort((a, b) => b.severityScore - a.severityScore)
                .slice(0, 60)
                .map(r => (
                  <option key={r.id} value={r.id}>
                    {r.id} — {r.disease}
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!prevId}
              onClick={() => prevId && navigate(`/investigation/${encodeURIComponent(prevId)}`)}
              aria-label="Previous priority record"
              className="an-btn-secondary px-2 disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!nextId}
              onClick={() => nextId && navigate(`/investigation/${encodeURIComponent(nextId)}`)}
              aria-label="Next priority record"
              className="an-btn-secondary px-2 disabled:opacity-35"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleExportBrief}
              className="an-btn-primary"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export draft brief
            </button>
          </div>
        }
      />

      {/* 3-Column Institutional Layout */}
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* COLUMN 1: Record Identity, Timeline & Metadata */}
        <section aria-label="Source record identity and timeline" className="space-y-4">
          <div className="an-panel p-4">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--an-ink)]">
              <FileText className="h-3.5 w-3.5 text-[var(--an-brand)]" aria-hidden="true" />
              Source record identity
            </h2>
            <dl className="mt-3 divide-y divide-[var(--an-divider)] text-xs">
              <div className="flex justify-between py-2">
                <dt className="text-[#4A5560]">Unique ID</dt>
                <dd className="font-mono font-semibold text-[#1C242B]">{record.id}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#4A5560]">Official Status</dt>
                <dd className="font-semibold text-[#1C242B]">{record.status}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#4A5560]">Analyst State (Local)</dt>
                <dd>
                  <DispositionLabel disposition={disposition} />
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#4A5560]">Reported Cases</dt>
                <dd className="font-mono font-bold tabular-nums text-[#1C242B]">
                  {record.cases !== null ? formatNumber(record.cases) : 'Not recorded'}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#4A5560]">Reported Deaths</dt>
                <dd
                  className={`font-mono font-bold tabular-nums ${
                    record.deaths && record.deaths > 0 ? 'text-[#881C24]' : 'text-[#1C242B]'
                  }`}
                >
                  {record.deaths !== null ? formatNumber(record.deaths) : 'Not recorded'}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#4A5560]">CFR (Derived)</dt>
                <dd className="font-mono tabular-nums text-[#1C242B]">
                  {record.cfrPercent !== null ? formatPercent(record.cfrPercent, 1) : 'N/A'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded border border-[#DDD8CE] bg-white p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1C242B]">
              Reporting Timeline (IST)
            </h2>
            <ol className="mt-3 space-y-2.5 text-xs">
              <li className="flex items-start justify-between border-b border-[#DDD8CE] pb-2">
                <span className="text-[#4A5560]">Outbreak Start Date</span>
                <span className="font-mono font-medium text-[#1C242B]">
                  {formatIsoDateIST(record.startDateIso)}
                </span>
              </li>
              <li className="flex items-start justify-between border-b border-[#DDD8CE] pb-2">
                <span className="text-[#4A5560]">Reporting Date</span>
                <span className="font-mono font-medium text-[#1C242B]">
                  {record.reportingDateIso ? (
                    formatIsoDateIST(record.reportingDateIso)
                  ) : (
                    <span className="italic text-[#8A5300]">Not recorded in source</span>
                  )}
                </span>
              </li>
              <li className="flex items-start justify-between">
                <span className="text-[#4A5560]">Derived Reporting Lag</span>
                <span className="font-mono font-medium text-[#1E4D6B]">
                  {record.reportingLagDays !== null
                    ? `${record.reportingLagDays} ${record.reportingLagDays === 1 ? 'day' : 'days'}`
                    : 'Not calculable'}
                </span>
              </li>
            </ol>
          </div>

          <div className="rounded border border-[#DDD8CE] bg-white p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1C242B]">
              Extracted Context &amp; Evidence
            </h2>
            <dl className="mt-3 space-y-2 text-xs">
              <div>
                <dt className="text-[#4A5560]">Setting (Derived)</dt>
                <dd className="font-medium text-[#1C242B]">{record.setting}</dd>
              </div>
              <div>
                <dt className="text-[#4A5560]">Age Group (Extracted)</dt>
                <dd className="font-medium text-[#1C242B]">{record.ageGroup ?? 'Not stated'}</dd>
              </div>
              <div>
                <dt className="text-[#4A5560]">Lab Summary (Derived)</dt>
                <dd className="font-medium text-[#1C242B]">{record.labSummary}</dd>
              </div>
              {record.extractionFlags.length > 0 && (
                <div>
                  <dt className="text-[#8A5300]">Source / Extraction Flags</dt>
                  <dd className="mt-0.5 font-mono text-[11px] text-[#8A5300]">
                    {record.extractionFlags.join(', ')}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        {/* COLUMN 2: Mini Map, State-Disease Trend & Related Alerts */}
        <section aria-label="Geographic context and related records" className="space-y-4">
          <div className="rounded border border-[#DDD8CE] bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#1C242B]">
                District Location Context
              </h2>
              <Link to="/map" className="text-[11px] font-semibold text-[#1E4D6B] hover:underline">
                Full Map
              </Link>
            </div>
            {record.lat !== null && record.lng !== null ? (
              <div
                ref={miniMapRef}
                className="relative isolate z-0 mt-3 h-52 w-full overflow-hidden rounded border border-[#DDD8CE] bg-[#EAE6DC]"
                aria-label={`Map showing ${record.district}, ${record.state}`}
              />
            ) : (
              <div className="mt-3 flex h-52 items-center justify-center rounded border border-dashed border-[#DDD8CE] bg-[#F7F6F2] text-xs text-[#4A5560]">
                Centroid unavailable for this district.
              </div>
            )}
            <p className="mt-2 text-[11px] leading-relaxed text-[#4A5560]">
              Approximate district centroid ({record.geoResolution ?? 'unmapped'})
              {record.geoNote ? ` — ${record.geoNote}` : ''}. Does not pinpoint a facility or household.
            </p>
          </div>

          <div className="rounded border border-[#DDD8CE] bg-white p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1C242B]">
              {record.disease} in {record.state} (W1–W13)
            </h2>
            <div className="mt-2 h-32 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={districtDiseaseTrend} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#4A5560' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#4A5560' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #6E7780',
                      fontSize: '11px',
                    }}
                  />
                  <Bar dataKey="cases" fill="#1E4D6B" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded border border-[#DDD8CE] bg-white p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1C242B]">
              Related Alerts ({relatedRecords.length})
            </h2>
            {relatedRecords.length === 0 ? (
              <p className="mt-2 text-xs text-[#4A5560]">
                No other alerts share this district or state–disease pair in Weeks 1–13.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2">
                {relatedRecords.map(rel => (
                  <li key={rel.id}>
                    <Link
                      to={`/investigation/${encodeURIComponent(rel.id)}`}
                      className="block rounded border border-[#DDD8CE] bg-[#F7F6F2] px-3 py-2 text-xs transition-colors hover:border-[#1E4D6B] hover:bg-[#E6EFF4]/45"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#1E4D6B]">
                          {rel.id}
                        </span>
                        <SeverityLabel tier={rel.severity} />
                      </div>
                      <div className="mt-0.5 text-[#1C242B]">
                        {rel.disease} · {rel.district}
                      </div>
                      <div className="text-[11px] text-[#4A5560] tabular-nums">
                        Wk {rel.weekNumber} · {formatNumber(rel.cases)} cases, {rel.deaths ?? 0} deaths
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* COLUMN 3: Situation Summary, Limitations, Analyst Actions & Notes */}
        <section aria-label="Situation summary and analyst review actions" className="space-y-4">
          <div className="rounded border border-[#DDD8CE] bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#1C242B]">
                Official Comments &amp; Action Taken
              </h2>
              <ProvenanceNote kind="observed" text="Verbatim PDF" />
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[#1C242B]">
              {record.comments}
            </p>
            <div className="mt-3 border-t border-[#DDD8CE] pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#4A5560]">
                Derived Severity Drivers ({record.severityScore}/100)
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[#4A5560]">
                {record.severityReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded border border-[var(--an-amber-border)] bg-[var(--an-amber-tint)] p-4 text-xs leading-relaxed text-[var(--an-amber-ink)]">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              Data confidence &amp; review notice
            </div>
            <p className="mt-1">
              Derived triage scores are heuristic prioritization aids only. Verify lab positivity, active case counts, and clinical status against current NCDC/IDSP district bulletins before action. Population denominators and hospital capacities are unavailable.
            </p>
          </div>

          {/* Analyst Review Actions (separate from official government status) */}
          <div className="an-panel p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--an-ink)]">
              Analyst review actions
            </h2>
            <p className="mt-1 text-[11px] text-[var(--an-ink-muted)]">
              Stored in local browser state only. Official IDSP status (&ldquo;{record.status}&rdquo;) is never altered.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              <button
                type="button"
                onClick={() => setConfirmAction('acknowledged')}
                className="inline-flex items-center justify-center gap-1.5 rounded border border-[var(--an-teal)] bg-[var(--an-teal-tint)] px-2.5 py-2 text-xs font-semibold text-[var(--an-teal-ink)] transition-colors hover:bg-[var(--an-teal)] hover:text-white"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Acknowledge
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('escalated')}
                className="inline-flex items-center justify-center gap-1.5 rounded border border-[var(--an-crimson)] bg-[var(--an-crimson-tint)] px-2.5 py-2 text-xs font-semibold text-[var(--an-crimson-ink)] transition-colors hover:bg-[var(--an-crimson)] hover:text-white"
              >
                <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                Escalate
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('false_positive')}
                className="inline-flex items-center justify-center gap-1.5 rounded border border-[var(--an-amber-border)] bg-[var(--an-amber-tint)] px-2.5 py-2 text-xs font-semibold text-[var(--an-amber-ink)] transition-colors hover:bg-[var(--an-amber-ink)] hover:text-white"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                False positive
              </button>
            </div>

            {recState?.rationale && (
              <div className="mt-3 rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] p-2.5 text-xs">
                <span className="font-semibold text-[var(--an-ink)]">Recorded rationale: </span>
                <span className="text-[var(--an-ink-muted)]">{recState.rationale}</span>
              </div>
            )}

            {/* Notes Form */}
            <form onSubmit={handleAddNote} className="mt-4 border-t border-[var(--an-divider)] pt-3">
              <label htmlFor="brief-note-input" className="flex items-center gap-1.5 text-xs font-semibold text-[var(--an-ink)]">
                <MessageSquarePlus className="h-3.5 w-3.5 text-[var(--an-brand)]" aria-hidden="true" />
                Analyst notes ({notes.length})
              </label>
              <textarea
                id="brief-note-input"
                rows={3}
                value={noteInput}
                onChange={e => setNoteInput(e.target.value)}
                placeholder="Add local observation, verification question, or follow-up check..."
                className="mt-1.5 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-2 text-xs text-[var(--an-ink)]"
              />
              <button
                type="submit"
                disabled={!noteInput.trim()}
                className="an-btn-primary mt-2 disabled:opacity-45"
              >
                Save note
              </button>
            </form>

            {notes.length > 0 && (
              <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
                {notes.map(n => (
                  <li key={n.id} className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-2.5 text-xs">
                    <p className="text-[#1C242B]">{n.text}</p>
                    <div className="mt-1 font-mono text-[10px] text-[#4A5560]">
                      {n.authorLabel} · {formatTimestampIST(n.createdAtIso)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Confirmation Dialog with mandatory rationale for false positive */}
      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction === 'acknowledged'
            ? 'Acknowledge Outbreak Signal'
            : confirmAction === 'escalated'
              ? 'Escalate for Supervisory Review'
              : 'Mark Signal as False Positive'
        }
        description={
          confirmAction === 'false_positive'
            ? `Marking ${record.id} as a false positive requires a documented rationale. Official IDSP status ("${record.status}") remains unchanged.`
            : `Apply analyst disposition "${confirmAction}" to ${record.id}? This updates local browser state only and does not modify the official government record.`
        }
        confirmLabel={
          confirmAction === 'acknowledged'
            ? 'Acknowledge'
            : confirmAction === 'escalated'
              ? 'Escalate'
              : 'Confirm False Positive'
        }
        tone={
          confirmAction === 'escalated'
            ? 'critical'
            : confirmAction === 'false_positive'
              ? 'watchlist'
              : 'brand'
        }
        requireRationale={confirmAction === 'false_positive'}
        rationaleLabel="Mandatory rationale for false positive"
        rationalePlaceholder="Explain why this record appears to be a duplicate, misclassified alert, or false signal..."
        onClose={() => setConfirmAction(null)}
        onConfirm={rationale => {
          if (confirmAction) {
            setDisposition(record.id, confirmAction, rationale);
          }
          setConfirmAction(null);
        }}
      />
    </div>
  );
}

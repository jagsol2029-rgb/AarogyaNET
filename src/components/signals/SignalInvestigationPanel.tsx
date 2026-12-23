import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  ExternalLink,
  FileText,
  MapPin,
  Save,
  ShieldAlert,
} from 'lucide-react';
import type {
  Signal,
  SignalReviewRecord,
  SignalReviewStatus,
} from '../../types/signals';
import {
  ALL_SIGNAL_REVIEW_STATUSES,
  DETECTION_METHOD_META,
  SIGNAL_REVIEW_STATUS_META,
} from '../../utils/signalEngine';
import { buildEcosystemHref } from '../../services/provenanceService';
import { formatTimestampIST } from '../../utils/format';
import {
  SignalClassificationTag,
  SignalReviewTag,
} from './SignalBadges';
import { EvidenceQualityProfileCard } from './SignalCharts';

export function SignalInvestigationPanel({
  signal,
  review,
  onSaveReview,
}: {
  signal: Signal;
  review: SignalReviewRecord | undefined;
  onSaveReview: (params: {
    signalId: string;
    nextStatus: SignalReviewStatus;
    outcome: string;
    notes: string;
    reviewerReference: string;
  }) => void;
}) {
  const currentStatus: SignalReviewStatus = review?.status ?? 'new';
  const [draftStatus, setDraftStatus] = useState<SignalReviewStatus>(currentStatus);
  const [draftOutcome, setDraftOutcome] = useState(review?.lastOutcome ?? '');
  const [draftNotes, setDraftNotes] = useState(review?.notes ?? '');
  const [reviewerRef, setReviewerRef] = useState('Local Demo Analyst');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraftStatus(review?.status ?? 'new');
    setDraftOutcome(review?.lastOutcome ?? '');
    setDraftNotes(review?.notes ?? '');
    setSavedMsg(null);
  }, [signal.signalId, review?.updatedAtIso]);

  const atlasHref = buildEcosystemHref('atlas', {
    state: signal.state !== 'India (All States)' && signal.state !== 'Multi-State' ? signal.state : undefined,
    district: signal.district ?? undefined,
    disease:
      signal.disease !== 'All Diseases (Aggregate)' && !signal.disease.includes('Pilot Extract')
        ? signal.disease
        : undefined,
    period: signal.signalId.includes('W26') ? 'w26-pilot' : 'w1-w8',
  });

  const evidenceHref = buildEcosystemHref('evidence', {
    state: signal.state !== 'India (All States)' && signal.state !== 'Multi-State' ? signal.state : undefined,
    district: signal.district ?? undefined,
    disease: signal.disease !== 'All Diseases (Aggregate)' ? signal.disease : undefined,
    question: `What verified public-health guidance and verification steps apply to signal ${signal.signalId} (${signal.disease})?`,
  });

  const storyParams = new URLSearchParams();
  if (signal.state !== 'India (All States)' && signal.state !== 'Multi-State') {
    storyParams.set('state', signal.state);
  }
  if (signal.district) storyParams.set('district', signal.district);
  if (signal.disease !== 'All Diseases (Aggregate)' && !signal.disease.includes('Pilot Extract')) {
    storyParams.set('disease', signal.disease);
  }
  storyParams.set('scope', signal.signalId.includes('W26') ? 'mh-w26-pilot' : signal.state === 'Maharashtra' ? 'mh-w1-w8' : 'india-w1-w8');
  storyParams.set('signal', signal.signalId);
  const storiesHref = `/stories?${storyParams.toString()}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveReview({
      signalId: signal.signalId,
      nextStatus: draftStatus,
      outcome: draftOutcome || SIGNAL_REVIEW_STATUS_META[draftStatus].label,
      notes: draftNotes,
      reviewerReference: reviewerRef,
    });
    setSavedMsg('Saved locally in this browser (demo workflow — not server-verified).');
  };

  return (
    <div className="space-y-6">
      {/* Header & Flagship Integrations */}
      <div className="an-panel p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[var(--an-brand)]">
                {signal.signalId}
              </span>
              <SignalClassificationTag classification={signal.classification} />
              <SignalReviewTag status={currentStatus} />
              {signal.provisionalFlag && (
                <span className="font-mono text-[11px] font-semibold text-[#7A4800]">
                  Provisional / Isolated
                </span>
              )}
              {signal.smallBaselineFlag && (
                <span className="font-mono text-[11px] text-[var(--an-ink-muted)]">
                  · Small-baseline guard
                </span>
              )}
            </div>

            <h3 className="mt-2 font-editorial text-xl font-bold tracking-[-0.02em] text-[var(--an-ink)]">
              {signal.indicatorLabel}
            </h3>
            <p className="mt-1 text-xs text-[var(--an-ink-muted)]">
              {signal.disease} ·{' '}
              {signal.district ? `${signal.district}, ${signal.state}` : signal.state} ·{' '}
              {signal.reportingPeriodLabel} · Detected {formatTimestampIST(signal.detectionTimestamp)}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[var(--an-ink)]">
              {signal.explanation.plainSummary}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2 lg:flex-col lg:items-stretch">
            <Link to={atlasHref} className="an-btn-secondary">
              <MapPin className="h-3.5 w-3.5 text-[var(--an-brand)]" aria-hidden="true" />
              Open in Digital Atlas
            </Link>
            <Link to={evidenceHref} className="an-btn-secondary">
              <BookOpen className="h-3.5 w-3.5 text-[var(--an-research-ink)]" aria-hidden="true" />
              Check Evidence Engine
            </Link>
            <Link to={storiesHref} className="an-btn-primary">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Draft Story from Signal
            </Link>
          </div>
        </div>

        {/* Key quantitative readouts */}
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--an-divider)] pt-4 sm:grid-cols-5">
          <div>
            <dt className="text-[11px] text-[var(--an-ink-muted)]">Observed value</dt>
            <dd className="an-kpi-value mt-0.5 text-xl font-bold text-[var(--an-ink)]">
              {signal.observedValue ?? 'N/A'}{' '}
              <span className="font-sans text-xs font-normal text-[var(--an-ink-muted)]">
                {signal.metricUnit}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--an-ink-muted)]">Baseline mean</dt>
            <dd className="an-kpi-value mt-0.5 text-xl font-bold text-[var(--an-ink)]">
              {signal.baselineValue ?? 'N/A'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--an-ink-muted)]">Absolute change</dt>
            <dd className="an-kpi-value mt-0.5 text-xl font-bold text-[var(--an-ink)]">
              {signal.absoluteDeviation === null
                ? 'N/A'
                : `${signal.absoluteDeviation > 0 ? '+' : ''}${signal.absoluteDeviation}`}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--an-ink-muted)]">Deviation (z-score)</dt>
            <dd className="an-kpi-value mt-0.5 text-xl font-bold text-[var(--an-ink)]">
              {signal.zScore === null
                ? 'N/A'
                : `${signal.zScore > 0 ? '+' : ''}${signal.zScore.toFixed(2)}σ`}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--an-ink-muted)]">Rate per 100k</dt>
            <dd className="mt-1 font-mono text-xs font-medium text-[#7A4800]">
              Blocked (2011 gap)
            </dd>
          </div>
        </dl>
      </div>

      {/* Explanation + Evidence Quality 2-col */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="an-panel p-4">
            <h4 className="font-display text-sm font-bold text-[var(--an-ink)]">
              Why was this signal detected?
            </h4>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div>
                <dt className="font-display font-semibold text-[var(--an-ink)]">What changed</dt>
                <dd className="mt-0.5 text-[var(--an-ink-muted)]">{signal.explanation.whatChanged}</dd>
              </div>
              <div>
                <dt className="font-display font-semibold text-[var(--an-ink)]">Reference period</dt>
                <dd className="mt-0.5 text-[var(--an-ink-muted)]">{signal.explanation.referencePeriodUsed}</dd>
              </div>
              <div>
                <dt className="font-display font-semibold text-[var(--an-ink)]">Methods triggered</dt>
                <dd className="mt-0.5 text-[var(--an-ink-muted)]">
                  {signal.supportingMethods.map(m => DETECTION_METHOD_META[m].label).join(' · ')}
                </dd>
              </div>
              <div>
                <dt className="font-display font-semibold text-[var(--an-ink)]">Persistence &amp; completeness</dt>
                <dd className="mt-0.5 text-[var(--an-ink-muted)]">
                  {signal.explanation.persistenceNote} {signal.explanation.completenessAssessment}
                </dd>
              </div>
              <div>
                <dt className="font-display font-semibold text-[var(--an-ink)]">Classification reasoning</dt>
                <dd className="mt-1">
                  <ul className="list-disc space-y-1 pl-4 text-[var(--an-ink-muted)]">
                    {signal.classificationReasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
          </div>

          <div className="an-panel p-4">
            <h4 className="font-display text-sm font-bold text-[var(--an-ink)]">
              Uncertainty &amp; suggested next investigation steps
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="text-[11px] font-display font-semibold text-[#7A4800]">
                  Key uncertainties &amp; caveats
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[var(--an-ink-muted)]">
                  {signal.explanation.uncertaintyItems.map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-[11px] font-display font-semibold text-[var(--an-teal-ink)]">
                  Suggested analyst checks
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[var(--an-ink-muted)]">
                  {signal.explanation.nextInvestigationSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="mt-3 border-t border-[var(--an-divider)] pt-2.5 text-[11px] text-[var(--an-ink-subtle)]">
              {signal.explanation.causationDisclaimer} {signal.populationDenominatorNote}
            </p>
          </div>

          {/* Evidence records & source provenance */}
          <div className="an-panel p-4">
            <h4 className="font-display text-sm font-bold text-[var(--an-ink)]">
              Supporting evidence &amp; source provenance
            </h4>
            <div className="mt-3 space-y-2">
              {signal.evidenceItems.map(ev => (
                <div
                  key={ev.evidenceId}
                  className="rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[var(--an-brand)]">
                      {ev.evidenceId}
                    </span>
                    <span className="font-mono text-[10.5px] text-[var(--an-ink-subtle)]">
                      {ev.sourceId} · {ev.evidenceType.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="mt-1 font-medium text-[var(--an-ink)]">{ev.recordReference}</div>
                  <div className="mt-0.5 text-[var(--an-ink-muted)]">{ev.calculationDescription}</div>
                </div>
              ))}
            </div>

            {signal.sourceReferences.map(src => (
              <div key={src.datasetId} className="mt-3 border-t border-[var(--an-divider)] pt-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display font-semibold text-[var(--an-ink)]">
                    {src.datasetName} ({src.organization})
                  </span>
                  <a
                    href={src.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-display font-semibold text-[var(--an-brand)] hover:underline"
                  >
                    Official portal
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--an-ink-muted)]">
                  Period: {src.referencePeriod} · Published: {src.publicationDate} · Status:{' '}
                  {src.dataStatus}
                </p>
                {src.recordIds.length > 0 && src.recordIds[0] !== signal.signalId && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {src.recordIds.slice(0, 6).map(rid => (
                      <Link
                        key={rid}
                        to={`/investigation/${encodeURIComponent(rid)}`}
                        className="rounded-sm border border-[var(--an-divider)] bg-[var(--an-surface)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--an-brand)] transition-colors hover:border-[var(--an-brand)]"
                      >
                        {rid}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right column: Evidence Quality + Context + Human Review Workflow */}
        <div className="space-y-5 lg:col-span-5">
          <EvidenceQualityProfileCard profile={signal.evidenceQuality} />

          {/* Multisource Contextual Layers */}
          <div className="an-panel p-4">
            <h4 className="font-display text-sm font-bold text-[var(--an-ink)]">
              Multisource contextual layers
            </h4>
            <p className="mt-0.5 text-[11.5px] text-[var(--an-ink-muted)]">
              Correlation does not imply causation. Each source retains its own geography and time
              window.
            </p>
            <ul className="mt-3 divide-y divide-[var(--an-divider)] text-xs">
              {signal.contextualLinks.map(ctx => (
                <li key={ctx.datasetId} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-semibold text-[var(--an-ink)]">{ctx.label}</span>
                    <span
                      className={`font-mono text-[10.5px] font-semibold ${
                        ctx.available ? 'text-[#1C635C]' : 'text-[#4A5560]'
                      }`}
                    >
                      {ctx.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--an-ink-muted)]">{ctx.note}</p>
                </li>
              ))}
            </ul>
          </div>

          {/* Local Demo Human Review Workflow */}
          <form onSubmit={handleSubmit} className="an-panel p-4">
            <div className="flex items-start gap-2 rounded border border-[#E5CA99] bg-[#FBF3E4] p-2.5 text-[11px] leading-snug text-[#5C3600]">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7A4800]" aria-hidden="true" />
              <span>
                <strong>Local demonstration workflow:</strong> No backend authentication is
                configured. Review transitions and notes are saved in browser storage only and are
                NOT an authoritative audit log.
              </span>
            </div>

            <h4 className="mt-3 font-display text-sm font-bold text-[var(--an-ink)]">
              Human review decision
            </h4>

            <div className="mt-3 space-y-3">
              <div>
                <label
                  htmlFor="sig-review-status"
                  className="block text-[11px] font-display font-semibold text-[var(--an-ink)]"
                >
                  Review status
                </label>
                <select
                  id="sig-review-status"
                  value={draftStatus}
                  onChange={e => setDraftStatus(e.target.value as SignalReviewStatus)}
                  className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-2 text-xs text-[var(--an-ink)]"
                >
                  {ALL_SIGNAL_REVIEW_STATUSES.map(st => (
                    <option key={st} value={st}>
                      {SIGNAL_REVIEW_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[var(--an-ink-muted)]">
                  {SIGNAL_REVIEW_STATUS_META[draftStatus].description}
                </p>
              </div>

              <div>
                <label
                  htmlFor="sig-reviewer-ref"
                  className="block text-[11px] font-display font-semibold text-[var(--an-ink)]"
                >
                  Local reviewer label (unauthenticated)
                </label>
                <input
                  id="sig-reviewer-ref"
                  type="text"
                  value={reviewerRef}
                  onChange={e => setReviewerRef(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1.5 text-xs text-[var(--an-ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="sig-review-outcome"
                  className="block text-[11px] font-display font-semibold text-[var(--an-ink)]"
                >
                  Documented outcome
                </label>
                <input
                  id="sig-review-outcome"
                  type="text"
                  value={draftOutcome}
                  onChange={e => setDraftOutcome(e.target.value)}
                  placeholder="e.g., Matches Wk 8 PDF rows; awaiting lab confirmation"
                  className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1.5 text-xs text-[var(--an-ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="sig-review-notes"
                  className="block text-[11px] font-display font-semibold text-[var(--an-ink)]"
                >
                  Reviewer notes
                </label>
                <textarea
                  id="sig-review-notes"
                  rows={3}
                  value={draftNotes}
                  onChange={e => setDraftNotes(e.target.value)}
                  placeholder="Record verification observations, limitations, or follow-up actions…"
                  className="mt-1 w-full rounded border border-[var(--an-control-border)] bg-[var(--an-surface)] px-2.5 py-1.5 text-xs text-[var(--an-ink)]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="submit" className="an-btn-primary">
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Record local review
                </button>
                {savedMsg && (
                  <span className="text-[11px] font-medium text-[#1C635C]" role="status">
                    {savedMsg}
                  </span>
                )}
              </div>
            </div>

            {review && review.history.length > 0 && (
              <div className="mt-4 border-t border-[var(--an-divider)] pt-3">
                <div className="text-[11px] font-display font-semibold text-[var(--an-ink-muted)]">
                  Local review history ({review.history.length} event{review.history.length === 1 ? '' : 's'})
                </div>
                <ol className="mt-2 space-y-2 text-[11px]">
                  {review.history.slice(0, 4).map(ev => (
                    <li
                      key={ev.reviewId}
                      className="rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] px-2.5 py-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-semibold text-[var(--an-ink)]">
                          {ev.previousStatus ? `${SIGNAL_REVIEW_STATUS_META[ev.previousStatus].label} → ` : ''}
                          {SIGNAL_REVIEW_STATUS_META[ev.reviewStatus].label}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--an-ink-subtle)]">
                          {formatTimestampIST(ev.reviewTimestamp)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[var(--an-ink-muted)]">
                        {ev.outcome} · {ev.reviewerReference}
                      </div>
                      {ev.notes && (
                        <div className="mt-0.5 text-[var(--an-ink)]">{ev.notes}</div>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

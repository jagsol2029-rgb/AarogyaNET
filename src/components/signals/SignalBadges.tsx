import type { ReactNode } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Info,
  ShieldQuestion,
} from 'lucide-react';
import type {
  DimensionStatus,
  EvidenceQualityLabel,
  SignalClassification,
  SignalReviewStatus,
} from '../../types/signals';
import {
  CLASSIFICATION_META,
  EVIDENCE_QUALITY_META,
  SIGNAL_REVIEW_STATUS_META,
} from '../../utils/signalEngine';

export function SignalClassificationTag({
  classification,
  compact = false,
}: {
  classification: SignalClassification;
  compact?: boolean;
}) {
  const m = CLASSIFICATION_META[classification];
  const Icon =
    classification === 'elevated'
      ? AlertTriangle
      : classification === 'watchlist'
        ? Eye
        : Info;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm border font-display font-semibold whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10.5px]' : 'px-2 py-0.5 text-[11px]'
      }`}
      style={{
        color: m.color,
        backgroundColor: m.bg,
        borderColor: m.border,
      }}
      title={m.description}
    >
      <Icon className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} aria-hidden="true" />
      <span>{compact ? m.shortLabel : m.label}</span>
    </span>
  );
}

export function SignalReviewTag({
  status,
  compact = false,
}: {
  status: SignalReviewStatus;
  compact?: boolean;
}) {
  const m = SIGNAL_REVIEW_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm border font-display font-semibold whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10.5px]' : 'px-2 py-0.5 text-[11px]'
      }`}
      style={{
        color: m.color,
        backgroundColor: m.bg,
        borderColor: m.border,
      }}
      title={m.description}
    >
      <span>Review: {m.label}</span>
    </span>
  );
}

export function EvidenceQualityTag({
  label,
  compact = false,
}: {
  label: EvidenceQualityLabel;
  compact?: boolean;
}) {
  const m = EVIDENCE_QUALITY_META[label];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm border font-display font-semibold whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10.5px]' : 'px-2 py-0.5 text-[11px]'
      }`}
      style={{
        color: m.color,
        backgroundColor: m.bg,
        borderColor: m.border,
      }}
      title={m.meaning}
    >
      <span>{label}</span>
    </span>
  );
}

export function DimensionStatusLabel({ status }: { status: DimensionStatus }) {
  const map: Record<DimensionStatus, { label: string; color: string }> = {
    strong: { label: 'Strong', color: '#1C635C' },
    moderate: { label: 'Moderate', color: '#1E4D6B' },
    limited: { label: 'Limited', color: '#7A4800' },
    insufficient: { label: 'Insufficient', color: '#4A5560' },
  };
  const s = map[status];
  return (
    <span className="font-mono text-[11px] font-semibold" style={{ color: s.color }}>
      {s.label}
    </span>
  );
}

export function ObservatoryNoticeBanner() {
  return (
    <div
      role="note"
      aria-label="Statistical signal interpretation notice"
      className="flex items-start gap-2.5 rounded border border-[#E5CA99] bg-[#FBF3E4] px-3.5 py-2.5 text-xs leading-relaxed text-[#5C3600]"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#7A4800]" aria-hidden="true" />
      <p>
        <strong className="font-display font-bold text-[#5C3600]">Important notice: </strong>
        Signals are statistical observations from available reporting data. They are not confirmed
        outbreaks or diagnoses. Reporting delays, incomplete coverage, and data quality may affect
        interpretation.
      </p>
    </div>
  );
}

export function EmptySignalState({
  title,
  message,
  kind = 'empty',
  action,
}: {
  title: string;
  message: string;
  kind?: 'empty' | 'insufficient' | 'no_anomaly' | 'error';
  action?: ReactNode;
}) {
  const Icon =
    kind === 'error'
      ? AlertTriangle
      : kind === 'no_anomaly'
        ? CheckCircle2
        : kind === 'insufficient'
          ? ShieldQuestion
          : Info;
  const iconColor =
    kind === 'error'
      ? 'text-[#8F3719]'
      : kind === 'no_anomaly'
        ? 'text-[#1C635C]'
        : 'text-[#4A5560]';

  return (
    <div className="an-panel flex flex-col items-center justify-center px-6 py-10 text-center">
      <Icon className={`h-7 w-7 ${iconColor}`} aria-hidden="true" />
      <h3 className="mt-3 font-display text-sm font-bold text-[var(--an-ink)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--an-ink-muted)]">{message}</p>
      {kind === 'no_anomaly' && (
        <p className="mt-1 text-[11px] text-[var(--an-ink-subtle)]">
          No qualifying statistical signal does not imply that zero disease activity exists.
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

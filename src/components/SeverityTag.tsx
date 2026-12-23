import type { AnalystDisposition, SeverityTier } from '../types/surveillance';
import { DISPOSITION_META, SEVERITY_META } from '../utils/format';

export function SeverityLabel({ tier, showScore }: { tier: SeverityTier; showScore?: number }) {
  const m = SEVERITY_META[tier];
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold"
      style={{ color: m.color }}
    >
      <span>{m.label}</span>
      {showScore !== undefined && (
        <span className="font-mono text-[11px] font-normal tabular-nums text-[#4A5560]">
          {showScore}
        </span>
      )}
    </span>
  );
}

export function DispositionLabel({ disposition }: { disposition: AnalystDisposition }) {
  const m = DISPOSITION_META[disposition];
  return (
    <span className="whitespace-nowrap text-xs font-medium" style={{ color: m.color }}>
      {m.label}
    </span>
  );
}

export function ProvenanceNote({
  kind,
  text,
}: {
  kind: 'observed' | 'derived' | 'illustrative' | 'unavailable';
  text?: string;
}) {
  const cfg = {
    observed: { label: 'IDSP observed', color: '#1C635C' },
    derived: { label: 'Derived metric', color: '#53438A' },
    illustrative: { label: 'Illustrative scenario', color: '#7A4800' },
    unavailable: { label: 'Not reported', color: '#4A5560' },
  }[kind];

  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-medium"
      style={{ color: cfg.color }}
    >
      <span>{text ?? cfg.label}</span>
    </span>
  );
}

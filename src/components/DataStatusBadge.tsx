import type { DatasetStatus } from '../services/researchDataService';

const STATUS_STYLES: Record<DatasetStatus, { bg: string; text: string; border: string; label: string }> = {
  'Verified source data': {
    bg: 'bg-[#E6F1ED]',
    text: 'text-[#1C635C]',
    border: 'border-[#B5D4CE]',
    label: 'Observed / Verified',
  },
  'Partially verified': {
    bg: 'bg-[#FBF3E4]',
    text: 'text-[#7A4800]',
    border: 'border-[#E5CA99]',
    label: 'Partially verified',
  },
  'Historical data': {
    bg: 'bg-[#E6EFF4]',
    text: 'text-[#1E4D6B]',
    border: 'border-[#B9D0DE]',
    label: 'Historical baseline',
  },
  'Derived indicator': {
    bg: 'bg-[#E9E6DF]',
    text: 'text-[#1C242B]',
    border: 'border-[#D4CFC5]',
    label: 'Derived indicator',
  },
  'Forecast estimate': {
    bg: 'bg-[#F0EDF7]',
    text: 'text-[#53438A]',
    border: 'border-[#CEC6E4]',
    label: 'Forecast estimate',
  },
  'Simulated demonstration data': {
    bg: 'bg-[#F9E7E9]',
    text: 'text-[#881C24]',
    border: 'border-[#D9AEB2]',
    label: 'Simulated demo',
  },
  'Data unavailable': {
    bg: 'bg-[#E9E6DF]',
    text: 'text-[#4A5560]',
    border: 'border-[#CFC9BE]',
    label: 'Not reported',
  },
};

interface DataStatusBadgeProps {
  status: DatasetStatus;
  compact?: boolean;
  fullLabel?: boolean;
}

export function DataStatusBadge({ status, compact = false, fullLabel = false }: DataStatusBadgeProps) {
  const s = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-sm border font-display font-semibold whitespace-nowrap ${s.bg} ${s.text} ${s.border} ${
        compact ? 'px-1.5 py-0.5 text-[10.5px]' : 'px-2 py-0.5 text-[11px]'
      }`}
      title={status}
    >
      {fullLabel ? status : s.label}
    </span>
  );
}

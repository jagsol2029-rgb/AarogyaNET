import type { AnalystDisposition, SeverityTier } from '../types/surveillance';

const IST_DATE_FMT = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});

const IST_DATETIME_FMT = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Kolkata',
});

export function formatIsoDateIST(iso: string | null | undefined): string {
  if (!iso) return 'Not recorded';
  const d = iso.length === 10 ? new Date(`${iso}T00:00:00+05:30`) : new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return IST_DATE_FMT.format(d);
}

export function formatTimestampIST(iso: string | null | undefined): string {
  if (!iso) return 'Not available';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${IST_DATETIME_FMT.format(d)} IST`;
}

export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return 'N/A';
  return new Intl.NumberFormat('en-IN').format(n);
}

export function formatPercent(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return 'N/A';
  return `${n.toFixed(digits)}%`;
}

export const SEVERITY_META: Record<
  SeverityTier,
  { label: string; color: string; bg: string; border: string; rank: number }
> = {
  critical: {
    label: 'Critical',
    color: '#881C24',
    bg: '#F8ECEC',
    border: '#D9AEB2',
    rank: 4,
  },
  elevated: {
    label: 'Elevated',
    color: '#9A3412',
    bg: '#FBF0EB',
    border: '#E0BAAB',
    rank: 3,
  },
  watchlist: {
    label: 'Watchlist',
    color: '#8A5300',
    bg: '#FBF4E8',
    border: '#DFC7A0',
    rank: 2,
  },
  baseline: {
    label: 'Baseline',
    color: '#2B6A5B',
    bg: '#ECF4F1',
    border: '#B8D4CA',
    rank: 1,
  },
};

export const DISPOSITION_META: Record<
  AnalystDisposition,
  { label: string; color: string }
> = {
  unreviewed: { label: 'Unreviewed', color: '#4A5560' },
  acknowledged: { label: 'Acknowledged', color: '#1E4D6B' },
  escalated: { label: 'Escalated', color: '#881C24' },
  false_positive: { label: 'False positive', color: '#8A5300' },
};

export const CHOROPLETH_SCALE = [
  '#EEF5F0',
  '#C7E0D4',
  '#7EB9B4',
  '#3A84A1',
  '#1E4D6B',
  '#102B3F',
] as const;

export function getChoroplethColor(value: number, max: number): string {
  if (max <= 0 || value <= 0) return '#EFECE6';
  // Square-root scaling matches proportional area perception and keeps moderate
  // districts visually distinguishable when one outlier district dominates.
  const ratio = Math.min(1, Math.max(0, Math.sqrt(value / max)));
  if (ratio <= 0.14) return CHOROPLETH_SCALE[0];
  if (ratio <= 0.28) return CHOROPLETH_SCALE[1];
  if (ratio <= 0.44) return CHOROPLETH_SCALE[2];
  if (ratio <= 0.62) return CHOROPLETH_SCALE[3];
  if (ratio <= 0.80) return CHOROPLETH_SCALE[4];
  return CHOROPLETH_SCALE[5];
}

export function normalizeGeoName(s: string | null | undefined): string {
  return (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export const STATE_GEO_ALIASES: Record<string, string> = {
  andamanandnicobar: 'andamanandnicobarislands',
  andamannicobar: 'andamanandnicobarislands',
  andamanandnicobarislands: 'andamanandnicobarislands',
  jammuandkashmir: 'jammuandkashmir',
  jammukashmir: 'jammuandkashmir',
  delhi: 'delhi',
  nctofdelhi: 'delhi',
  orissa: 'odisha',
  odisha: 'odisha',
  dadranagarhaveli: 'dadraandnagarhavelianddamananddiu',
  damananddiu: 'dadraandnagarhavelianddamananddiu',
  damandiu: 'dadraandnagarhavelianddamananddiu',
  dadraandnagarhavelianddamananddiu: 'dadraandnagarhavelianddamananddiu',
  puducherry: 'puducherry',
  pondicherry: 'puducherry',
};

export function canonicalGeoState(raw: string | null | undefined): string {
  const n = normalizeGeoName(raw);
  return STATE_GEO_ALIASES[n] || n;
}

export function getDisplayNameFromGeoState(raw: string): string {
  const map: Record<string, string> = {
    'ANDAMAN & NICOBAR': 'Andaman and Nicobar Islands',
    'DADRA & NAGAR HAVELI': 'Dadra and Nagar Haveli and Daman and Diu',
    'DAMAN & DIU': 'Dadra and Nagar Haveli and Daman and Diu',
    'JAMMU & KASHMIR': 'Jammu and Kashmir',
  };
  const upper = (raw || '').toUpperCase().trim();
  if (map[upper]) return map[upper];
  return raw
    .toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase())
    .replace(/\bAnd\b/g, 'and')
    .replace(/\bOf\b/g, 'of');
}

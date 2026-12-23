/**
 * Central AarogyNet Design Token System & Presentation Themes.
 *
 * Typography policy:
 * Google Sans is proprietary and cannot be freely redistributed or embedded in PDFs.
 * AarogyNet therefore uses `Manrope` as the licensed open-source heading/display fallback,
 * paired with `Source Sans 3` (reading/reports), `IBM Plex Mono` (IDs/coords/data tables),
 * `Nunito Sans` (Simple Edition reading prose), and `Noto Sans Devanagari` fallback.
 *
 * Status semantics (Baseline / Watchlist / Elevated / Critical / Research / Missing)
 * remain strictly invariant across every presentation theme so risk meaning never shifts.
 */

export type ThemeId =
  | 'civic-maritime'
  | 'nature-prevention'
  | 'scientific-atlas'
  | 'warm-human-health'
  | 'monsoon-intelligence';

export interface PresentationTheme {
  id: ThemeId;
  name: string;
  tagline: string;
  intendedUse: string;
  palette: {
    canvas: string;
    surface: string;
    sidebar: string;
    divider: string;
    controlBorder: string;
    ink: string;
    inkMuted: string;
    inkSubtle: string;
    brand: string;
    brandHover: string;
    brandTint: string;
    accent: string;
    reportCoverBg: string;
    reportCoverInk: string;
    reportCoverMuted: string;
  };
  mapRamp: readonly [string, string, string, string, string, string];
  chartPrimarySeries: readonly [string, string, string, string];
}

/** Constant status semantics — unchanged across all presentation themes.
 * Accent hexes encode visual indicators/borders/charts; `ink` hexes are WCAG AA (>= 4.5:1) verified on white and tint surfaces. */
export const STATUS_TOKENS = {
  baseline: {
    label: 'Baseline',
    ink: '#1C635C',
    accent: '#247C73',
    border: '#B5D4CE',
    tint: '#E6F1ED',
  },
  watchlist: {
    label: 'Watchlist',
    ink: '#7A4800',
    accent: '#E6A23C',
    border: '#E5CA99',
    tint: '#FBF3E4',
  },
  elevated: {
    label: 'Elevated',
    ink: '#8F3719',
    accent: '#C65D3A',
    border: '#E3B9AA',
    tint: '#FCECE6',
  },
  critical: {
    label: 'Critical',
    ink: '#881C24',
    accent: '#A52A35',
    border: '#D9AEB2',
    tint: '#F9E7E9',
  },
  research: {
    label: 'Research / Reference',
    ink: '#53438A',
    accent: '#7161A8',
    border: '#CEC6E4',
    tint: '#F0EDF7',
  },
  missing: {
    label: 'Not reported / Missing',
    base: '#E9E6DF',
    stripe: '#DDD8CE',
    ink: '#4A5560',
  },
  focusRing: '#FFEB3B',
} as const;

/** Colorblind-safe Okabe-Ito categorical palette for multi-series charts. */
export const OKABE_ITO_PALETTE = [
  { name: 'Blue', hex: '#0072B2' },
  { name: 'Orange', hex: '#E69F00' },
  { name: 'Bluish Green', hex: '#009E73' },
  { name: 'Vermilion', hex: '#D55E00' },
  { name: 'Sky Blue', hex: '#56B4E9' },
  { name: 'Reddish Purple', hex: '#CC79A7' },
  { name: 'Black', hex: '#000000' },
  { name: 'Yellow', hex: '#F0E442' },
] as const;

export const OKABE_ITO_HEX = OKABE_ITO_PALETTE.map(c => c.hex);

export const TYPOGRAPHY_TOKENS = {
  editorial: {
    family: 'Space Grotesk',
    role: 'Editorial headlines, major metrics & display anchors',
    fallbackNote: 'Paired with Manrope fallback for geometric crispness',
  },
  display: {
    family: 'Manrope',
    role: 'Interface labels, navigation, report titles & UI controls',
    fallbackNote: 'Licensed open-source fallback for Google Sans (safe for web & print)',
  },
  body: {
    family: 'Source Sans 3',
    role: 'Body copy, methodology, research reports & tables',
    fallbackNote: 'High legibility humanist sans with tabular numerals',
  },
  mono: {
    family: 'IBM Plex Mono',
    role: 'Outbreak IDs, LGD codes, coordinates, hashes & metadata',
    fallbackNote: 'Strict tabular alignment for numeric audits',
  },
  simple: {
    family: 'Nunito Sans',
    role: 'Simple Edition reading prose (ages 10–13)',
    fallbackNote: 'Friendly open apertures for accessible youth reading',
  },
  devanagari: {
    family: 'Noto Sans Devanagari',
    role: 'Multilingual / Indian-language fallback support',
    fallbackNote: 'Loaded via Google Fonts for regional terms',
  },
} as const;

export const PRESENTATION_THEMES: Record<ThemeId, PresentationTheme> = {
  'civic-maritime': {
    id: 'civic-maritime',
    name: 'Civic Maritime',
    tagline: 'Signature institutional surveillance & scientific stone',
    intendedUse: 'Default workspace, official briefs & public-health reviews',
    palette: {
      canvas: '#F7F6F2',
      surface: '#FFFFFF',
      sidebar: '#EFECE6',
      divider: '#DDD8CE',
      controlBorder: '#6E7780',
      ink: '#1C242B',
      inkMuted: '#4A5560',
      inkSubtle: '#55606A',
      brand: '#1E4D6B',
      brandHover: '#14354A',
      brandTint: '#E6EFF4',
      accent: '#247C73',
      reportCoverBg: '#14354A',
      reportCoverInk: '#FFFFFF',
      reportCoverMuted: '#C7D8E4',
    },
    mapRamp: ['#EEF5F0', '#C7E0D4', '#7EB9B4', '#3A84A1', '#1E4D6B', '#102B3F'],
    chartPrimarySeries: ['#1E4D6B', '#009E73', '#D55E00', '#56B4E9'],
  },
  'nature-prevention': {
    id: 'nature-prevention',
    name: 'Nature & Prevention',
    tagline: 'Botanical teal & calm WASH / ecological prevention palette',
    intendedUse: 'WASH reports, vector prevention & school health editions',
    palette: {
      canvas: '#F5F7F4',
      surface: '#FFFFFF',
      sidebar: '#EBF0EA',
      divider: '#D4DDD2',
      controlBorder: '#5D6E62',
      ink: '#1B2620',
      inkMuted: '#45574D',
      inkSubtle: '#5D6E64',
      brand: '#1F5C4E',
      brandHover: '#144237',
      brandTint: '#E4F0EC',
      accent: '#3A7D5E',
      reportCoverBg: '#163D34',
      reportCoverInk: '#FFFFFF',
      reportCoverMuted: '#C6DDD5',
    },
    mapRamp: ['#F0F5EE', '#CCE1CE', '#85BA9E', '#3D8C72', '#1F5C4E', '#0F332B'],
    chartPrimarySeries: ['#1F5C4E', '#0072B2', '#E69F00', '#CC79A7'],
  },
  'scientific-atlas': {
    id: 'scientific-atlas',
    name: 'Scientific Atlas',
    tagline: 'Crisp cartographic slate & indigo inspired by peer-reviewed journals',
    intendedUse: 'Research Edition PDFs, epidemiology methods & academic slides',
    palette: {
      canvas: '#F6F7F9',
      surface: '#FFFFFF',
      sidebar: '#ECEFF3',
      divider: '#D5DAE2',
      controlBorder: '#636E7B',
      ink: '#1A2029',
      inkMuted: '#465160',
      inkSubtle: '#5F6B7A',
      brand: '#274060',
      brandHover: '#1A2C44',
      brandTint: '#E8EDF4',
      accent: '#3B5B78',
      reportCoverBg: '#1C2C42',
      reportCoverInk: '#FFFFFF',
      reportCoverMuted: '#C9D3E2',
    },
    mapRamp: ['#F0F2F6', '#CDD6E4', '#8DA3C0', '#4A6E98', '#274060', '#132135'],
    chartPrimarySeries: ['#274060', '#D55E00', '#009E73', '#56B4E9'],
  },
  'warm-human-health': {
    id: 'warm-human-health',
    name: 'Warm Human Health',
    tagline: 'Parchment stone & dignified terracotta-slate for community outreach',
    intendedUse: 'Community briefings, district administration & student workshops',
    palette: {
      canvas: '#FAF7F2',
      surface: '#FFFFFF',
      sidebar: '#F2ECE2',
      divider: '#DFD6C7',
      controlBorder: '#6E665B',
      ink: '#26201B',
      inkMuted: '#564D45',
      inkSubtle: '#6E645B',
      brand: '#6B3F2B',
      brandHover: '#4E2C1D',
      brandTint: '#F4EAE5',
      accent: '#1E4D6B',
      reportCoverBg: '#4E2C1D',
      reportCoverInk: '#FFFFFF',
      reportCoverMuted: '#E4CFC4',
    },
    mapRamp: ['#F7F1EB', '#E6CFC0', '#C99B81', '#A06549', '#6B3F2B', '#3E2215'],
    chartPrimarySeries: ['#6B3F2B', '#0072B2', '#009E73', '#E69F00'],
  },
  'monsoon-intelligence': {
    id: 'monsoon-intelligence',
    name: 'Monsoon Intelligence',
    tagline: 'Deep storm-blue & rain-gauge steel for hydrological & VBD seasons',
    intendedUse: 'IMD rainfall context, Maharashtra monsoon & vector bulletins',
    palette: {
      canvas: '#F4F6F8',
      surface: '#FFFFFF',
      sidebar: '#E8EDF2',
      divider: '#CFD8E1',
      controlBorder: '#5B6A79',
      ink: '#18222B',
      inkMuted: '#425261',
      inkSubtle: '#5B6B7A',
      brand: '#194A63',
      brandHover: '#103244',
      brandTint: '#E3EEF4',
      accent: '#2B6E8C',
      reportCoverBg: '#0E2E40',
      reportCoverInk: '#FFFFFF',
      reportCoverMuted: '#BED6E4',
    },
    mapRamp: ['#ECF3F7', '#C2DBE8', '#7FB1CB', '#3980A6', '#194A63', '#0B2433'],
    chartPrimarySeries: ['#194A63', '#E69F00', '#009E73', '#D55E00'],
  },
};

export const THEME_LIST: PresentationTheme[] = Object.values(PRESENTATION_THEMES);

export const DEFAULT_THEME_ID: ThemeId = 'civic-maritime';

export function getTheme(id: ThemeId | string | null | undefined): PresentationTheme {
  if (id && id in PRESENTATION_THEMES) {
    return PRESENTATION_THEMES[id as ThemeId];
  }
  return PRESENTATION_THEMES[DEFAULT_THEME_ID];
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map(ch => ch + ch)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function exportThemeTokensJson(themeId: ThemeId): string {
  const theme = getTheme(themeId);
  return JSON.stringify(
    {
      brand: 'AarogyNet — Modern Scientific Intelligence',
      exportedAt: new Date().toISOString(),
      activeTheme: theme,
      typography: TYPOGRAPHY_TOKENS,
      invariantStatusSemantics: STATUS_TOKENS,
      okabeItoCategorical: OKABE_ITO_PALETTE,
    },
    null,
    2
  );
}

export function exportThemeTokensCss(themeId: ThemeId): string {
  const theme = getTheme(themeId);
  const p = theme.palette;
  return `/* AarogyNet Design Tokens — ${theme.name} (${theme.id}) */
:root {
  --an-canvas: ${p.canvas};
  --an-surface: ${p.surface};
  --an-sidebar: ${p.sidebar};
  --an-divider: ${p.divider};
  --an-control-border: ${p.controlBorder};
  --an-ink: ${p.ink};
  --an-ink-muted: ${p.inkMuted};
  --an-ink-subtle: ${p.inkSubtle};
  --an-brand: ${p.brand};
  --an-brand-hover: ${p.brandHover};
  --an-brand-tint: ${p.brandTint};
  --an-accent: ${p.accent};

  /* Invariant status semantics */
  --an-status-baseline: ${STATUS_TOKENS.baseline.ink};
  --an-status-baseline-accent: ${STATUS_TOKENS.baseline.accent};
  --an-status-baseline-tint: ${STATUS_TOKENS.baseline.tint};
  --an-status-watchlist: ${STATUS_TOKENS.watchlist.ink};
  --an-status-watchlist-accent: ${STATUS_TOKENS.watchlist.accent};
  --an-status-watchlist-tint: ${STATUS_TOKENS.watchlist.tint};
  --an-status-elevated: ${STATUS_TOKENS.elevated.ink};
  --an-status-elevated-accent: ${STATUS_TOKENS.elevated.accent};
  --an-status-elevated-tint: ${STATUS_TOKENS.elevated.tint};
  --an-status-critical: ${STATUS_TOKENS.critical.ink};
  --an-status-critical-accent: ${STATUS_TOKENS.critical.accent};
  --an-status-critical-tint: ${STATUS_TOKENS.critical.tint};
  --an-status-research: ${STATUS_TOKENS.research.ink};
  --an-status-research-accent: ${STATUS_TOKENS.research.accent};
  --an-status-research-tint: ${STATUS_TOKENS.research.tint};
  --an-stone: ${STATUS_TOKENS.missing.base};
  --an-focus-ring: ${STATUS_TOKENS.focusRing};

  /* Typography */
  --an-font-editorial: "Space Grotesk", "Manrope", system-ui, -apple-system, sans-serif;
  --an-font-display: "Manrope", system-ui, -apple-system, sans-serif;
  --an-font-sans: "Source Sans 3", system-ui, -apple-system, sans-serif;
  --an-font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace;
  --an-font-simple: "Nunito Sans", "Source Sans 3", system-ui, sans-serif;
}
`;
}

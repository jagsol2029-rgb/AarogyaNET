import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DEFAULT_THEME_ID,
  PRESENTATION_THEMES,
  getTheme,
  type PresentationTheme,
  type ThemeId,
} from './designTokens';

const STORAGE_KEY = 'aarogynets_theme_id_v1';

interface ThemeContextValue {
  themeId: ThemeId;
  theme: PresentationTheme;
  setThemeId: (id: ThemeId) => void;
  resetTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function loadStoredThemeId(): ThemeId {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw && raw in PRESENTATION_THEMES) return raw as ThemeId;
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_THEME_ID;
}

function applyThemeCssVariables(theme: PresentationTheme) {
  const root = document.documentElement;
  const p = theme.palette;
  root.dataset.anTheme = theme.id;
  root.style.setProperty('--an-canvas', p.canvas);
  root.style.setProperty('--an-surface', p.surface);
  root.style.setProperty('--an-sidebar', p.sidebar);
  root.style.setProperty('--an-divider', p.divider);
  root.style.setProperty('--an-control-border', p.controlBorder);
  root.style.setProperty('--an-ink', p.ink);
  root.style.setProperty('--an-ink-muted', p.inkMuted);
  root.style.setProperty('--an-ink-subtle', p.inkSubtle);
  root.style.setProperty('--an-brand', p.brand);
  root.style.setProperty('--an-brand-hover', p.brandHover);
  root.style.setProperty('--an-brand-tint', p.brandTint);
  root.style.setProperty('--an-accent', p.accent);
  root.style.setProperty('--an-report-cover-bg', p.reportCoverBg);
  root.style.setProperty('--an-report-cover-ink', p.reportCoverInk);
  root.style.setProperty('--an-report-cover-muted', p.reportCoverMuted);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeIdState] = useState<ThemeId>(loadStoredThemeId);

  const theme = useMemo(() => getTheme(themeId), [themeId]);

  useEffect(() => {
    applyThemeCssVariables(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, themeId);
    } catch {
      // Ignore storage errors
    }
  }, [theme, themeId]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      theme,
      setThemeId: setThemeIdState,
      resetTheme: () => setThemeIdState(DEFAULT_THEME_ID),
    }),
    [themeId, theme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}

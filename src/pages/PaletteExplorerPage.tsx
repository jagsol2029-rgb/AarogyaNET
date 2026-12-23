import { useState } from 'react';
import { Check, Copy, Download, RotateCcw } from 'lucide-react';
import {
  OKABE_ITO_PALETTE,
  STATUS_TOKENS,
  THEME_LIST,
  TYPOGRAPHY_TOKENS,
  exportThemeTokensCss,
  exportThemeTokensJson,
  type ThemeId,
} from '../theme/designTokens';
import { EditorialPageHeader } from '../components/EditorialPrimitives';
import { useTheme } from '../theme/ThemeProvider';

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function PaletteExplorerPage() {
  const { themeId, theme, setThemeId, resetTheme } = useTheme();
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const handleCopy = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex(prev => (prev === hex ? null : prev)), 1600);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const swatches: Array<{ label: string; token: string; hex: string }> = [
    { label: 'Canvas background', token: '--an-canvas', hex: theme.palette.canvas },
    { label: 'Surface card', token: '--an-surface', hex: theme.palette.surface },
    { label: 'Sidebar / table tint', token: '--an-sidebar', hex: theme.palette.sidebar },
    { label: 'Hairline divider', token: '--an-divider', hex: theme.palette.divider },
    { label: 'Primary ink', token: '--an-ink', hex: theme.palette.ink },
    { label: 'Muted ink', token: '--an-ink-muted', hex: theme.palette.inkMuted },
    { label: 'Brand primary', token: '--an-brand', hex: theme.palette.brand },
    { label: 'Brand hover', token: '--an-brand-hover', hex: theme.palette.brandHover },
    { label: 'Brand tint', token: '--an-brand-tint', hex: theme.palette.brandTint },
    { label: 'Secondary accent', token: '--an-accent', hex: theme.palette.accent },
    { label: 'PDF cover hero', token: '--an-report-cover-bg', hex: theme.palette.reportCoverBg },
  ];

  const miniBars = [
    { label: 'W1', val: 58 },
    { label: 'W2', val: 72 },
    { label: 'W3', val: 64 },
    { label: 'W4', val: 85 },
    { label: 'W5', val: 92 },
    { label: 'W6', val: 78 },
    { label: 'W7', val: 96 },
    { label: 'W8', val: 100 },
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <EditorialPageHeader
        index="11"
        accent="research"
        kicker={`Visual identity & design system · Active theme: ${theme.name}`}
        title="Brand palette explorer"
        description="Preview and switch five dignified scientific themes across charts, cards, and exported PDF covers. Clinical risk semantics (Baseline, Watchlist, Elevated, Critical, Missing) remain strictly constant across all themes."
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                downloadText(
                  `aarogynet-tokens-${themeId}.json`,
                  exportThemeTokensJson(themeId),
                  'application/json'
                )
              }
              className="an-btn-secondary"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() =>
                downloadText(
                  `aarogynet-tokens-${themeId}.css`,
                  exportThemeTokensCss(themeId),
                  'text/css'
                )
              }
              className="an-btn-secondary"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSS
            </button>
            <button
              type="button"
              onClick={resetTheme}
              className="an-btn-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restore default
            </button>
          </>
        }
      />

      {/* 5 Theme Selector Cards */}
      <section aria-label="Presentation themes" className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {THEME_LIST.map(item => {
          const active = item.id === themeId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setThemeId(item.id as ThemeId)}
              aria-pressed={active}
              className={`flex flex-col rounded border p-3.5 text-left transition-colors ${
                active
                  ? 'border-[var(--an-brand)] bg-[var(--an-brand-tint)] ring-1 ring-[var(--an-brand)]'
                  : 'border-[var(--an-divider)] bg-[var(--an-surface)] hover:border-[var(--an-control-border)]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-display text-sm font-bold text-[var(--an-ink)]">
                  {item.name}
                </span>
                {active && (
                  <span className="font-mono text-[10px] font-semibold uppercase text-[var(--an-brand)]">
                    Active
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[var(--an-ink-muted)]">
                {item.tagline}
              </p>
              <div className="mt-3 flex h-5 w-full overflow-hidden rounded-sm border border-black/10">
                <div className="flex-1" style={{ backgroundColor: item.palette.reportCoverBg }} />
                <div className="flex-1" style={{ backgroundColor: item.palette.brand }} />
                <div className="flex-1" style={{ backgroundColor: item.palette.accent }} />
                <div className="flex-1" style={{ backgroundColor: item.palette.sidebar }} />
                <div className="flex-1" style={{ backgroundColor: item.palette.canvas }} />
              </div>
              <span className="mt-2 text-[10px] text-[var(--an-ink-subtle)]">
                {item.intendedUse}
              </span>
            </button>
          );
        })}
      </section>

      {/* Live Preview Panel */}
      <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Mini Report Cover Preview */}
        <div className="an-panel overflow-hidden">
          <div
            className="p-5"
            style={{ backgroundColor: theme.palette.reportCoverBg, color: theme.palette.reportCoverInk }}
          >
            <div className="font-mono text-[10px] uppercase tracking-wider" style={{ color: theme.palette.reportCoverMuted }}>
              AarogyNet · Report cover preview
            </div>
            <h2 className="mt-2 font-editorial text-xl font-bold leading-tight">
              India surveillance intelligence report
            </h2>
            <p className="mt-1 text-xs" style={{ color: theme.palette.reportCoverMuted }}>
              Weeks 1–13 · 2026 · {theme.name}
            </p>
          </div>
          <div className="h-1.5" style={{ backgroundColor: theme.palette.accent }} />
          <div className="p-4 text-xs text-[var(--an-ink-muted)]">
            <div className="flex justify-between border-b border-[var(--an-divider)] pb-2">
              <span>Alerts (N)</span>
              <span className="font-mono font-semibold tabular-nums text-[var(--an-ink)]">529</span>
            </div>
            <div className="flex justify-between border-b border-[var(--an-divider)] py-2">
              <span>Reported cases</span>
              <span className="font-mono font-semibold tabular-nums text-[var(--an-ink)]">15,669</span>
            </div>
            <div className="flex justify-between pt-2">
              <span>Reported deaths</span>
              <span className="font-mono font-semibold tabular-nums text-[var(--an-ink)]">17</span>
            </div>
          </div>
        </div>

        {/* Mini Chart Preview */}
        <div className="an-panel p-5">
          <h2 className="font-editorial text-sm font-bold text-[var(--an-ink)]">
            Live chart &amp; map ramp preview
          </h2>
          <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">
            Bars reflect active brand tone; sequential ramp drives choropleth maps.
          </p>
          <div className="mt-4 flex h-28 items-end gap-2 border-b border-[var(--an-divider)] pb-1">
            {miniBars.map((b, idx) => (
              <div key={b.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div className="flex w-full flex-1 items-end">
                  <div
                    className="w-full rounded-t-sm transition-colors"
                    style={{
                      height: `${b.val}%`,
                      backgroundColor: idx === miniBars.length - 1 ? theme.palette.accent : theme.palette.brand,
                    }}
                  />
                </div>
                <span className="font-mono text-[10px] text-[var(--an-ink-muted)]">{b.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--an-ink-muted)]">
              Sequential Risk-Map Ramp (Low → High Density)
            </div>
            <div className="mt-1.5 flex h-5 overflow-hidden rounded-sm border border-black/10">
              {theme.mapRamp.map(hex => (
                <div
                  key={hex}
                  className="flex-1"
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
            </div>
            <div className="mt-1 flex justify-between font-mono text-[10px] text-[var(--an-ink-muted)]">
              <span>{theme.mapRamp[0]}</span>
              <span>{theme.mapRamp[5]}</span>
            </div>
          </div>
        </div>

        {/* Typography Preview */}
        <div className="an-panel p-5">
          <h2 className="font-editorial text-sm font-bold text-[var(--an-ink)]">
            Typography system
          </h2>
          <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">
            Permanent pairing across web interface and tiered reading editions.
          </p>
          <div className="mt-3 space-y-2.5 text-xs">
            <div className="border-b border-[var(--an-divider)] pb-2">
              <div className="font-editorial text-base font-bold text-[var(--an-ink)]">
                {TYPOGRAPHY_TOKENS.editorial.family}
              </div>
              <div className="text-[11px] text-[var(--an-ink-muted)]">
                {TYPOGRAPHY_TOKENS.editorial.role}
              </div>
            </div>
            <div className="border-b border-[var(--an-divider)] pb-2">
              <div className="font-display text-sm font-bold text-[var(--an-ink)]">
                {TYPOGRAPHY_TOKENS.display.family}
              </div>
              <div className="text-[11px] text-[var(--an-ink-muted)]">
                {TYPOGRAPHY_TOKENS.display.role}
              </div>
            </div>
            <div className="border-b border-[var(--an-divider)] pb-2">
              <div className="font-sans text-sm font-semibold text-[var(--an-ink)]">
                {TYPOGRAPHY_TOKENS.body.family}
              </div>
              <div className="text-[11px] text-[var(--an-ink-muted)]">
                {TYPOGRAPHY_TOKENS.body.role}
              </div>
            </div>
            <div className="border-b border-[var(--an-divider)] pb-2">
              <div className="font-mono text-xs font-semibold text-[var(--an-brand)]">
                {TYPOGRAPHY_TOKENS.mono.family} · MH/PUN/2026/26/1040
              </div>
              <div className="text-[11px] text-[var(--an-ink-muted)]">
                {TYPOGRAPHY_TOKENS.mono.role}
              </div>
            </div>
            <div>
              <div className="font-simple-prose text-sm font-semibold text-[var(--an-ink)]">
                {TYPOGRAPHY_TOKENS.simple.family} (Simple Edition)
              </div>
              <div className="text-[11px] text-[var(--an-ink-muted)]">
                {TYPOGRAPHY_TOKENS.simple.role}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Active Theme Swatches with Click-to-Copy */}
      <section className="mt-6 rounded border border-[var(--an-divider)] bg-[var(--an-surface)] p-5">
        <h2 className="font-display text-base font-bold text-[var(--an-ink)]">
          Active Palette Hex Tokens ({theme.name})
        </h2>
        <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">
          Click any token to copy its hex value.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {swatches.map(sw => (
            <button
              key={sw.token}
              type="button"
              onClick={() => handleCopy(sw.hex)}
              className="flex flex-col overflow-hidden rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] text-left transition-colors hover:border-[var(--an-brand)]"
            >
              <div className="h-12 w-full border-b border-[var(--an-divider)]" style={{ backgroundColor: sw.hex }} />
              <div className="p-2">
                <div className="text-[11px] font-semibold text-[var(--an-ink)]">{sw.label}</div>
                <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] text-[var(--an-ink-muted)]">
                  <span>{sw.hex}</span>
                  {copiedHex === sw.hex ? (
                    <Check className="h-3 w-3 text-[var(--an-teal-ink)]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Invariant Status Semantics + Okabe-Ito Categorical Palette */}
      <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded border border-[var(--an-divider)] bg-[var(--an-surface)] p-5">
          <h2 className="font-display text-base font-bold text-[var(--an-ink)]">
            Invariant Status Semantics (Never Change Across Themes)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">
            Always paired with text labels or patterns — never hue alone. Focus ring uses high-contrast 3px #FFEB3B with 2px offset.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {([
              { label: STATUS_TOKENS.baseline.label, ink: STATUS_TOKENS.baseline.ink, bg: STATUS_TOKENS.baseline.tint },
              { label: STATUS_TOKENS.watchlist.label, ink: STATUS_TOKENS.watchlist.ink, bg: STATUS_TOKENS.watchlist.tint },
              { label: STATUS_TOKENS.elevated.label, ink: STATUS_TOKENS.elevated.ink, bg: STATUS_TOKENS.elevated.tint },
              { label: STATUS_TOKENS.critical.label, ink: STATUS_TOKENS.critical.ink, bg: STATUS_TOKENS.critical.tint },
              { label: STATUS_TOKENS.research.label, ink: STATUS_TOKENS.research.ink, bg: STATUS_TOKENS.research.tint },
            ]).map(st => (
              <div
                key={st.label}
                className="rounded border px-3 py-2 text-xs"
                style={{ backgroundColor: st.bg, borderColor: st.ink, color: st.ink }}
              >
                <div className="font-semibold">{st.label}</div>
                <div className="font-mono text-[10px]">{st.ink}</div>
              </div>
            ))}
            <div className="hatch-pattern-bg rounded border border-[#CFC9BE] px-3 py-2 text-xs text-[#4A5560]">
              <div className="font-semibold">Missing / Null</div>
              <div className="font-mono text-[10px]">Hatched Stone</div>
            </div>
          </div>
        </div>

        <div className="rounded border border-[var(--an-divider)] bg-[var(--an-surface)] p-5">
          <h2 className="font-display text-base font-bold text-[var(--an-ink)]">
            Okabe-Ito Colorblind-Safe Categorical Palette
          </h2>
          <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">
            Used for multi-state historical lines (e.g., NCVBDC JE 2018–2026) and multi-series comparisons.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {OKABE_ITO_PALETTE.map(c => (
              <button
                key={c.hex}
                type="button"
                onClick={() => handleCopy(c.hex)}
                className="flex items-center gap-2 rounded border border-[var(--an-divider)] bg-[var(--an-canvas)] px-2.5 py-2 text-left text-xs hover:border-[var(--an-brand)]"
              >
                <span className="h-5 w-5 shrink-0 rounded-sm border border-black/15" style={{ backgroundColor: c.hex }} />
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[var(--an-ink)]">{c.name}</div>
                  <div className="font-mono text-[10px] text-[var(--an-ink-muted)]">{c.hex}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

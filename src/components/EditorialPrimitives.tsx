import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ShieldAlert } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  if (items.length === 0) return null;
  return (
    <nav
      aria-label="Breadcrumb"
      className="no-print border-b border-[var(--an-divider)] bg-[var(--an-canvas)]"
    >
      <ol className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-1.5 px-4 py-2 text-xs text-[var(--an-ink-muted)] lg:px-6">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
              {idx > 0 && (
                <ChevronRight className="h-3 w-3 text-[var(--an-ink-subtle)]" aria-hidden="true" />
              )}
              {item.to && !isLast ? (
                <Link
                  to={item.to}
                  className="font-medium text-[var(--an-ink-muted)] transition-colors hover:text-[var(--an-brand)] hover:underline underline-offset-2"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  className={isLast ? 'font-semibold text-[var(--an-ink)]' : 'font-medium'}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

interface EditorialPageHeaderProps {
  index?: string;
  kicker: string;
  title: string;
  description: string;
  meta?: ReactNode;
  actions?: ReactNode;
  accent?: 'brand' | 'research' | 'teal';
}

export function EditorialPageHeader({
  index,
  kicker,
  title,
  description,
  meta,
  actions,
  accent = 'brand',
}: EditorialPageHeaderProps) {
  const accentColor =
    accent === 'research'
      ? 'text-[var(--an-research-ink)]'
      : accent === 'teal'
        ? 'text-[var(--an-teal-ink)]'
        : 'text-[var(--an-brand)]';

  return (
    <header className="border-b border-[var(--an-ink)] pb-6 pt-1">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-3xl">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            {index && (
              <span className={`font-mono font-semibold tabular-nums ${accentColor}`}>
                {index}
              </span>
            )}
            {index && (
              <span aria-hidden="true" className="text-[var(--an-control-border)]">
                /
              </span>
            )}
            <span className={`font-display font-semibold ${accentColor}`}>{kicker}</span>
            {meta && (
              <>
                <span aria-hidden="true" className="text-[var(--an-divider)]">
                  ·
                </span>
                <span className="text-[var(--an-ink-muted)]">{meta}</span>
              </>
            )}
          </div>
          <h1 className="mt-2 font-editorial text-[clamp(1.75rem,3vw,2.45rem)] font-bold leading-[1.08] tracking-[-0.03em] text-[var(--an-ink)]">
            {title}
          </h1>
          <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-[var(--an-ink-muted)]">
            {description}
          </p>
        </div>

        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}

interface SectionHeadingProps {
  index?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  accent?: 'brand' | 'research' | 'teal';
}

export function SectionHeading({
  index,
  title,
  description,
  action,
  accent = 'brand',
}: SectionHeadingProps) {
  const accentColor =
    accent === 'research'
      ? 'text-[var(--an-research-ink)]'
      : accent === 'teal'
        ? 'text-[var(--an-teal-ink)]'
        : 'text-[var(--an-brand)]';

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--an-divider)] pt-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="flex items-baseline gap-2.5">
          {index && (
            <span className={`font-mono text-xs font-semibold tabular-nums ${accentColor}`}>
              {index}
            </span>
          )}
          <h2 className="font-editorial text-lg font-bold tracking-[-0.015em] text-[var(--an-ink)]">
            {title}
          </h2>
        </div>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-[var(--an-ink-muted)]">{description}</p>
        )}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function TrustNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`no-print flex items-start gap-2.5 text-[var(--an-ink-muted)] ${
        compact ? 'text-xs leading-snug' : 'text-[13px] leading-relaxed'
      }`}
    >
      <ShieldAlert
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--an-amber-ink)]"
        aria-hidden="true"
      />
      <p>
        Public-health decision-support platform. Data completeness, reporting delays, and evidence
        limitations should be considered when interpreting results.
      </p>
    </div>
  );
}

export function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-[1440px] px-4 py-10 lg:px-6"
    >
      <span className="sr-only">Loading section…</span>
      <div className="animate-pulse space-y-6">
        <div className="border-b border-[var(--an-divider)] pb-6">
          <div className="h-3 w-36 rounded bg-[var(--an-stone)]" />
          <div className="mt-3 h-9 w-80 max-w-full rounded bg-[var(--an-stone)]" />
          <div className="mt-2 h-4 w-[520px] max-w-full rounded bg-[var(--an-sidebar)]" />
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="h-24 rounded border border-[var(--an-divider)] bg-[var(--an-surface)]" />
          ))}
        </div>
        <div className="h-72 rounded border border-[var(--an-divider)] bg-[var(--an-surface)]" />
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import type { ExplainableInsight } from '../utils/intelligence';

const CATEGORY_LABEL: Record<ExplainableInsight['category'], string> = {
  volume: 'Burden & Volume',
  priority: 'Priority & Mortality',
  reporting: 'Reporting Timeliness',
  geography: 'Geographic Pattern',
  recurrence: 'Recurrence Signal',
};

export function ExplainableInsightPanel({
  insights,
  title = 'Explainable Intelligence Summary',
  subtitle = 'Structured, evidence-linked observations computed directly from the active filter. Zero unverified causal claims.',
  defaultExpandedFirst = false,
}: {
  insights: ExplainableInsight[];
  title?: string;
  subtitle?: string;
  defaultExpandedFirst?: boolean;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(
    defaultExpandedFirst && insights[0] ? insights[0].id : null
  );

  if (insights.length === 0) return null;

  return (
    <section
      aria-label={title}
      className="rounded border border-[#DDD8CE] bg-white p-4"
    >
      <div className="flex flex-col gap-1 border-b border-[#DDD8CE] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-serif text-base font-bold text-[#1C242B]">{title}</h2>
          <p className="text-xs text-[#4A5560]">{subtitle}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[#3B5B78]">
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
          Traceable to source rows
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        {insights.map(insight => {
          const isOpen = expandedId === insight.id;
          return (
            <article
              key={insight.id}
              className="flex flex-col rounded border border-[#DDD8CE] bg-[#F7F6F2]/75 p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#3B5B78]">
                    {CATEGORY_LABEL[insight.category]} · {insight.confidence}
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-[#1C242B]">
                    {insight.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : insight.id)}
                  aria-expanded={isOpen}
                  aria-controls={`evidence-${insight.id}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-[#6E7780]/70 bg-white px-2 py-1 text-[11px] font-semibold text-[#1E4D6B] hover:bg-[#E6EFF4]"
                >
                  {isOpen ? 'Hide Audit' : 'Why?'}
                  {isOpen ? (
                    <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  )}
                </button>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-[#1C242B]">
                {insight.observation}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#4A5560]">
                <span className="font-semibold text-[#1C242B]">Evidence:</span>
                {insight.supportingIds.map(id => (
                  <Link
                    key={id}
                    to={`/investigation/${encodeURIComponent(id)}`}
                    className="font-mono font-medium text-[#1E4D6B] underline decoration-[#1E4D6B]/40 underline-offset-2 hover:decoration-[#1E4D6B]"
                  >
                    {id}
                  </Link>
                ))}
              </div>

              {isOpen && (
                <div
                  id={`evidence-${insight.id}`}
                  className="mt-3 space-y-2 border-t border-[#DDD8CE] pt-3 text-[11px] leading-relaxed"
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <span className="font-semibold text-[#1C242B]">Reporting Period: </span>
                      <span className="text-[#4A5560]">{insight.reportingPeriod}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#1C242B]">Geography: </span>
                      <span className="text-[#4A5560]">{insight.geography}</span>
                    </div>
                  </div>
                  <div>
                    <span className="font-semibold text-[#1C242B]">Calculation: </span>
                    <span className="text-[#4A5560]">{insight.calculation}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#1C242B]">Missing Fields: </span>
                    <span className="text-[#4A5560]">{insight.missingFields}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#1C242B]">Data Quality: </span>
                    <span className="text-[#4A5560]">{insight.dataQualityNote}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#1C242B]">Interpretation: </span>
                    <span className="text-[#4A5560]">{insight.interpretation}</span>
                  </div>
                  <div className="rounded border border-[#B8D4CA] bg-[#ECF4F1]/60 px-2.5 py-1.5 text-[#1C242B]">
                    <span className="font-semibold text-[#2B6A5B]">Recommended Verification: </span>
                    {insight.recommendedVerification}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

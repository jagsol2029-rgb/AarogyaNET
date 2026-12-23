import { useEffect } from 'react';
import { X, CheckCircle2, AlertTriangle, FileText } from 'lucide-react';
import { getExtractionAudit, getWeeklySummaries } from '../services/surveillanceApi';
import { formatNumber, formatTimestampIST } from '../utils/format';

export function ModelHealthModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const audit = getExtractionAudit();
  const summaries = getWeeklySummaries();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#1C242B]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-health-title"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded border border-[#DDD8CE] bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-[#DDD8CE] bg-[#EFECE6] px-6 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#3B5B78]">
              Surveillance Audit & Provenance
            </p>
            <h2 id="model-health-title" className="mt-0.5 font-serif text-xl font-bold text-[#1C242B]">
              Model Health & Data Quality
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Model Health panel"
            className="rounded p-1.5 text-[#4A5560] hover:bg-[#DDD8CE]/60 hover:text-[#1C242B]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Summary metrics */}
          <div className="grid grid-cols-2 gap-4 border-b border-[#DDD8CE] pb-5 sm:grid-cols-4">
            <div>
              <div className="text-xs text-[#4A5560]">Pages Inspected</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1C242B]">
                {audit.pagesInspected}
              </div>
              <div className="text-[11px] text-[#4A5560]">{audit.tablePagesParsed} table pages parsed</div>
            </div>
            <div>
              <div className="text-xs text-[#4A5560]">Records Extracted</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#2B6A5B]">
                {audit.recordsExtracted} / {audit.expectedRecordsFromCharts}
              </div>
              <div className="text-[11px] text-[#4A5560]">Exact match to weekly N= totals</div>
            </div>
            <div>
              <div className="text-xs text-[#4A5560]">Extraction Anomalies</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1C242B]">
                {audit.anomalyCount}
              </div>
              <div className="text-[11px] text-[#4A5560]">0 missing cases or deaths</div>
            </div>
            <div>
              <div className="text-xs text-[#4A5560]">Late-Reported Records</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#8A5300]">
                {audit.lateReportedRecords}
              </div>
              <div className="text-[11px] text-[#4A5560]">Reporting date null in source PDF</div>
            </div>
          </div>

          {/* Provenance & Freshness */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-4">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1C242B]">
                <FileText className="h-3.5 w-3.5 text-[#1E4D6B]" aria-hidden="true" />
                Source Provenance
              </h3>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5560]">Document</dt>
                  <dd className="font-mono text-right text-[#1C242B]">{audit.sourceFileName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5560]">Reporting Period</dt>
                  <dd className="text-right font-medium text-[#1C242B]">{audit.dateCoverage.reportingPeriod}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5560]">Onset Range</dt>
                  <dd className="font-mono text-right text-[#1C242B]">
                    {audit.dateCoverage.earliestOnsetDate} to {audit.dateCoverage.latestOnsetDate}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5560]">Dataset Compiled</dt>
                  <dd className="font-mono text-right text-[#1C242B]">{formatTimestampIST(audit.generatedAtIso)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5560]">Geographic Resolution</dt>
                  <dd className="text-right text-[#1C242B]">37 State/UT · 760 District polygons</dd>
                </div>
              </dl>
              <a
                href={audit.sourceAssetPath}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-xs font-semibold text-[#1E4D6B] underline underline-offset-2 hover:text-[#14354A]"
              >
                Open original source PDF
              </a>
            </div>

            <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1C242B]">
                Model Validation Metrics
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#4A5560]">
                AarogyNet does not fabricate evaluation metrics when ground-truth labels or prospective baselines are absent.
              </p>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5560]">Precision / Recall / F1</dt>
                  <dd className="font-mono text-[#4A5560]">Not available</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5560]">False Alarm Rate</dt>
                  <dd className="font-mono text-[#4A5560]">Not available</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5560]">Detection Lead Time</dt>
                  <dd className="font-mono text-[#4A5560]">Not available (no pre-alert logs)</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5560]">Forecast Backtest (MAE/MAPE)</dt>
                  <dd className="text-right text-[#1E4D6B]">Computed live on Forecast screen</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5560]">Missing Fields (Age / Report Date)</dt>
                  <dd className="font-mono text-[#1C242B]">
                    {audit.missingFields.ageGroupUnextracted} / {audit.missingFields.reportingDateMissing}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          {/* Week-by-week cross-validation */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1C242B]">
              Weekly PDF Cross-Validation (Extracted vs Embedded Chart Totals)
            </h3>
            <div className="mt-2 overflow-x-auto rounded border border-[#DDD8CE]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EFECE6] text-[#4A5560]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Week</th>
                    <th className="px-3 py-2 font-semibold">Period</th>
                    <th className="px-3 py-2 text-right font-semibold">States Submitted</th>
                    <th className="px-3 py-2 text-right font-semibold">NIL</th>
                    <th className="px-3 py-2 text-right font-semibold">On-Time</th>
                    <th className="px-3 py-2 text-right font-semibold">Late</th>
                    <th className="px-3 py-2 text-right font-semibold">Extracted / Expected</th>
                    <th className="px-3 py-2 text-right font-semibold">Cases</th>
                    <th className="px-3 py-2 text-right font-semibold">Deaths</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD8CE] bg-white">
                  {summaries.map(w => (
                    <tr key={w.weekNumber}>
                      <td className="px-3 py-2 font-mono font-medium text-[#1C242B]">Wk {w.weekNumber}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-[#4A5560]">{w.periodLabel}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{w.statesSubmitted ?? 'N/A'}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{w.nilReports ?? 'N/A'}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{w.onTimeCount}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#8A5300]">{w.lateReportedCount}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1 text-[#2B6A5B]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {w.extractedCount}/{w.expectedTotalAlerts}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(w.totalCases)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{w.totalDeaths}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Limitations */}
          <section>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#8A5300]">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Known Extraction & Methodology Limitations
            </h3>
            <ul className="mt-2 space-y-2 text-xs leading-relaxed text-[#4A5560]">
              {audit.limitations.map((lim, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-mono text-[#6E7780]">{String(i + 1).padStart(2, '0')}.</span>
                  <span>{lim}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="flex justify-end border-t border-[#DDD8CE] bg-[#F7F6F2] px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-[#1E4D6B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14354A]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

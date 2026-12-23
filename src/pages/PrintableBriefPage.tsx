import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, FileDown, Printer, ShieldAlert } from 'lucide-react';
import {
  getExtractionAudit,
  getOutbreakRecordsSync,
  getWeeklySummaries,
} from '../services/surveillanceApi';
import { computeKpis, exportRecordsToCsv } from '../utils/analytics';
import { generateExplainableInsights } from '../utils/intelligence';
import {
  downloadExecutiveSummaryPdf,
  type ExecutiveAnalystNoteSummary,
} from '../utils/executivePdfEngine';
import { useAnalystState } from '../hooks/useAnalystState';
import { DISPOSITION_META, formatIsoDateIST, formatNumber } from '../utils/format';

export function PrintableBriefPage() {
  const [params] = useSearchParams();
  const stateFilter = params.get('state') || 'all';
  const districtFilter = params.get('district') || 'all';
  const weekFilter = params.get('week') || 'all';
  const diseaseFilter = params.get('disease') || 'all';

  const allRecords = getOutbreakRecordsSync();
  const summaries = getWeeklySummaries();
  const audit = getExtractionAudit();
  const { state: analystState, logExport } = useAnalystState();

  const scoped = useMemo(() => {
    return allRecords
      .filter(r => (stateFilter === 'all' ? true : r.state === stateFilter))
      .filter(r => (districtFilter === 'all' ? true : r.district === districtFilter))
      .filter(r => (weekFilter === 'all' ? true : String(r.weekNumber) === weekFilter))
      .filter(r => (diseaseFilter === 'all' ? true : r.disease === diseaseFilter))
      .sort((a, b) => b.severityScore - a.severityScore || (b.cases ?? 0) - (a.cases ?? 0));
  }, [allRecords, stateFilter, districtFilter, weekFilter, diseaseFilter]);

  const kpis = useMemo(() => computeKpis(scoped), [scoped]);

  const weeklyBars = useMemo(() => {
    return summaries.map(s => {
      const sub = scoped.filter(r => r.weekNumber === s.weekNumber);
      return {
        wk: `W${s.weekNumber}`,
        alerts: sub.length,
        cases: sub.reduce((acc, r) => acc + (r.cases ?? 0), 0),
      };
    });
  }, [scoped, summaries]);

  const maxWeeklyCases = Math.max(1, ...weeklyBars.map(w => w.cases));

  const scopeParts = [
    stateFilter !== 'all' ? `State: ${stateFilter}` : 'All States/UTs',
    districtFilter !== 'all' ? `District: ${districtFilter}` : null,
    weekFilter !== 'all' ? `Week ${weekFilter}` : 'Weeks 1–13',
    diseaseFilter !== 'all' ? `Disease: ${diseaseFilter}` : 'All Diseases',
  ].filter(Boolean);

  const insights = useMemo(
    () =>
      generateExplainableInsights(scoped, {
        periodLabel: weekFilter === 'all' ? 'IDSP Weeks 1–13 (2026)' : `IDSP Week ${weekFilter} (2026)`,
        maxItems: 3,
      }),
    [scoped, weekFilter]
  );

  const relevantNotes = useMemo(() => {
    const ids = new Set(scoped.map(r => r.id));
    const list: { outbreakId: string; disposition: string; notes: { authorLabel: string; createdAtIso: string; text: string }[] }[] = [];
    for (const [id, rec] of Object.entries(analystState.records)) {
      if (!ids.has(id)) continue;
      if (rec.disposition !== 'unreviewed' || rec.notes.length > 0) {
        list.push({
          outbreakId: id,
          disposition: DISPOSITION_META[rec.disposition]?.label ?? rec.disposition,
          notes: rec.notes,
        });
      }
    }
    return list;
  }, [scoped, analystState.records]);

  const generatedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const handleDownloadCsv = () => {
    const csv = exportRecordsToCsv(scoped);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aarogynet-scoped-brief-${scoped.length}records.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    logExport(`Downloaded scoped CSV (${scoped.length} records).`);
  };

  const handleDownloadExecutivePdf = () => {
    if (scoped.length === 0) return;
    const analystNotes: ExecutiveAnalystNoteSummary[] = relevantNotes.map(item => {
      const latest = item.notes[item.notes.length - 1];
      return {
        outbreakId: item.outbreakId,
        disposition: item.disposition,
        noteCount: item.notes.length,
        latestNote: latest?.text ?? '',
        latestAuthor: latest?.authorLabel ?? 'Local analyst',
      };
    });
    const res = downloadExecutiveSummaryPdf({
      scopeLabel: scopeParts.join(' · '),
      filterSummary: scopeParts.join(' | '),
      records: scoped,
      weeklySummaries: summaries,
      audit,
      insights,
      analystNotes,
    });
    logExport(
      `Downloaded executive PDF summary (${res.metrics.alerts} alerts, ${res.pageCount} pages): ${res.filename}`
    );
  };

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6">
      {/* Toolbar hidden in print/PDF */}
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded border border-[#DDD8CE] bg-white px-4 py-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4D6B] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to AarogyNet
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded border border-[#6E7780] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C242B] hover:bg-[#EFECE6]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export Filtered CSV ({scoped.length})
          </button>
          <button
            type="button"
            disabled={scoped.length === 0}
            onClick={handleDownloadExecutivePdf}
            className="inline-flex items-center gap-1.5 rounded border border-[#1E4D6B] bg-[#E6EFF4] px-3 py-1.5 text-xs font-semibold text-[#14354A] hover:bg-[#1E4D6B] hover:text-white disabled:opacity-45"
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            Download Executive PDF
          </button>
          <button
            type="button"
            onClick={() => {
              logExport(`Printed / saved PDF intelligence brief (${scoped.length} records).`);
              window.print();
            }}
            className="inline-flex items-center gap-1.5 rounded bg-[#1E4D6B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#14354A]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print / Save as PDF
          </button>
        </div>
      </div>

      {/* Institutional Brief Document */}
      <article className="print-sheet rounded border border-[#DDD8CE] bg-white p-8 shadow-sm print:border-0 print:p-0 print:shadow-none">
        {/* Masthead */}
        <header className="border-b-2 border-[#1E4D6B] pb-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#3B5B78]">
                AarogyNet · Public-Health Outbreak Intelligence Platform
              </div>
              <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C242B]">
                Outbreak Surveillance Intelligence Brief
              </h1>
              <p className="mt-1 text-xs text-[#4A5560]">
                Scope: <strong className="text-[#1C242B]">{scopeParts.join(' · ')}</strong>
              </p>
            </div>
            <div className="text-right font-mono text-[11px] text-[#4A5560]">
              <div className="font-semibold text-[#8A5300]">Draft — Awaiting analyst review</div>
              <div>Generated: {generatedDate}</div>
              <div>Source: IDSP 2026 PDFs (Wk 1–13)</div>
            </div>
          </div>
        </header>

        {/* Disclaimer */}
        <div className="mt-4 flex items-start gap-2 rounded border border-[#DFC7A0] bg-[#FBF4E8] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#5E3A00]">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A5300]" aria-hidden="true" />
          <p>
            <strong>Decision-Support Notice:</strong> Automatically compiled from reported IDSP 2026 weekly surveillance tables and local browser analyst annotations. This draft has <strong>not</strong> been verified, approved, or certified by a qualified healthcare professional or public-health authority.
          </p>
        </div>

        {/* Summary KPIs */}
        <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Outbreak Alerts', value: formatNumber(kpis.totalSignals), note: 'Observed' },
            { label: 'Reported Cases', value: formatNumber(kpis.totalCases), note: 'Observed' },
            { label: 'Reported Deaths', value: formatNumber(kpis.totalDeaths), note: `CFR ${kpis.cfrPercent !== null ? kpis.cfrPercent.toFixed(2) + '%' : 'N/A'}` },
            { label: 'Late-Reported', value: formatNumber(kpis.lateReportedCount), note: 'Date absent' },
            { label: 'States / Districts', value: `${kpis.statesAffected} / ${kpis.districtsAffected}`, note: 'Active scope' },
          ].map(card => (
            <div key={card.label} className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-3">
              <div className="text-[10px] font-semibold uppercase text-[#4A5560]">{card.label}</div>
              <div className="mt-1 font-sans text-lg font-bold tabular-nums text-[#1C242B]">{card.value}</div>
              <div className="font-mono text-[9px] text-[#3B5B78]">{card.note}</div>
            </div>
          ))}
        </section>

        {/* Inline SVG Weekly Case Chart (prints cleanly at vector resolution) */}
        <section className="mt-6 break-inside-avoid">
          <h2 className="font-serif text-sm font-bold text-[#1C242B]">
            1. Weekly Reported Cases Profile (Weeks 1–13, Active Scope)
          </h2>
          <div className="mt-2 rounded border border-[#DDD8CE] bg-white p-4">
            <svg viewBox="0 0 640 160" className="w-full h-36" role="img" aria-label="Weekly reported cases bar chart">
              <line x1="20" y1="130" x2="620" y2="130" stroke="#DDD8CE" strokeWidth="1" />
              {weeklyBars.map((bar, idx) => {
                const count = Math.max(1, weeklyBars.length);
                const chartLeft = 24;
                const chartWidth = 592;
                const slotW = chartWidth / count;
                const gap = Math.min(20, Math.max(6, Math.round(slotW * 0.24)));
                const barW = Math.max(14, Math.min(46, Math.round(slotW - gap)));
                const x = chartLeft + idx * slotW + (slotW - barW) / 2;
                const h = Math.round((bar.cases / maxWeeklyCases) * 100);
                const y = 130 - h;
                return (
                  <g key={bar.wk}>
                    <rect x={x} y={y} width={barW} height={Math.max(h, bar.cases > 0 ? 2 : 0)} fill="#1E4D6B" rx="2" />
                    <text x={x + barW / 2} y={Math.max(12, y - 5)} textAnchor="middle" fontSize="9" fill="#1C242B" fontFamily="Roboto Mono, monospace">
                      {bar.cases > 0 ? bar.cases : '0'}
                    </text>
                    <text x={x + barW / 2} y="146" textAnchor="middle" fontSize="10" fill="#4A5560" fontFamily="Public Sans, sans-serif">
                      {bar.wk}
                    </text>
                  </g>
                );
              })}
            </svg>
            <p className="mt-1 text-[10px] text-[#4A5560]">
              Map snapshot note: Interactive geographic boundary views are available inside AarogyNet at <code>/map</code>; this document reports district-centroid aggregates for offline PDF archival.
            </p>
          </div>
        </section>

        {/* Key Explainable Observations */}
        {insights.length > 0 && (
          <section className="mt-6">
            <h2 className="font-serif text-sm font-bold text-[#1C242B]">
              2. Explainable Analytical Observations
            </h2>
            <div className="mt-2 space-y-2.5">
              {insights.map(ins => (
                <div key={ins.id} className="break-inside-avoid rounded border border-[#DDD8CE] bg-[#F7F6F2]/70 p-3 text-xs">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-bold text-[#1C242B]">{ins.title}</span>
                    <span className="font-mono text-[10px] text-[#3B5B78]">{ins.confidence}</span>
                  </div>
                  <p className="mt-1 text-[#1C242B]">{ins.observation}</p>
                  <p className="mt-1 text-[11px] text-[#4A5560]">
                    <strong>Evidence IDs:</strong> {ins.supportingIds.join(', ')} · <strong>Verify:</strong> {ins.recommendedVerification}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Source Records Table */}
        <section className="mt-6">
          <h2 className="font-serif text-sm font-bold text-[#1C242B]">
            3. Source Outbreak Records ({scoped.length}{scoped.length > 60 ? ' — showing top 60 by severity; full set in CSV' : ''})
          </h2>
          <table className="mt-2 w-full border-collapse text-left text-[10.5px]">
            <thead>
              <tr className="border-b border-[#6E7780] bg-[#EFECE6] text-[9.5px] font-semibold uppercase text-[#4A5560]">
                <th className="px-2 py-1.5">ID</th>
                <th className="px-2 py-1.5">State / District</th>
                <th className="px-2 py-1.5">Disease</th>
                <th className="px-2 py-1.5 text-right">Cases</th>
                <th className="px-2 py-1.5 text-right">Deaths</th>
                <th className="px-2 py-1.5">Onset</th>
                <th className="px-2 py-1.5">Reported</th>
                <th className="px-2 py-1.5">Status</th>
                <th className="px-2 py-1.5 text-right">PDF p.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD8CE]">
              {scoped.slice(0, 60).map(r => (
                <tr key={r.id} className="break-inside-avoid">
                  <td className="px-2 py-1.5 font-mono text-[9.5px] font-medium text-[#1E4D6B] whitespace-nowrap">{r.id}</td>
                  <td className="px-2 py-1.5">{r.district}, {r.state}</td>
                  <td className="px-2 py-1.5 font-medium">{r.disease}</td>
                  <td className="px-2 py-1.5 text-right font-mono tabular-nums">{r.cases ?? 'N/A'}</td>
                  <td className={`px-2 py-1.5 text-right font-mono tabular-nums ${(r.deaths ?? 0) > 0 ? 'font-bold text-[#881C24]' : ''}`}>{r.deaths ?? 'N/A'}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap">{formatIsoDateIST(r.startDateIso)}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap">{r.reportingDateIso ? formatIsoDateIST(r.reportingDateIso) : 'Late table'}</td>
                  <td className="px-2 py-1.5">{r.status}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{r.sourcePageStart}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Analyst Review Notes */}
        <section className="mt-6 break-inside-avoid">
          <h2 className="font-serif text-sm font-bold text-[#1C242B]">
            4. Local Analyst Notes &amp; Review Dispositions
          </h2>
          {relevantNotes.length === 0 ? (
            <p className="mt-1.5 text-xs italic text-[#4A5560]">
              No local analyst review dispositions or notes recorded for this scope yet.
            </p>
          ) : (
            <ul className="mt-2 space-y-2 text-xs">
              {relevantNotes.map(item => (
                <li key={item.outbreakId} className="rounded border border-[#DDD8CE] p-2.5">
                  <div className="font-mono text-[11px] font-semibold text-[#1E4D6B]">
                    {item.outbreakId} — Analyst status: {item.disposition}
                  </div>
                  {item.notes.map((n, idx) => (
                    <p key={idx} className="mt-1 text-[11px] text-[#1C242B]">
                      <strong>{n.authorLabel}:</strong> {n.text}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Provenance & Limitations Footer */}
        <footer className="mt-6 border-t border-[#DDD8CE] pt-3 text-[10px] leading-relaxed text-[#4A5560]">
          <p>
            <strong>Source Provenance:</strong> {audit.sourceFileName} ({audit.pagesInspected} pages inspected, {audit.recordsExtracted} records extracted, {audit.anomalyCount} anomalies). Period: {audit.dateCoverage.reportingPeriod}.
          </p>
          <p className="mt-1">
            <strong>Key Limitations:</strong> Population denominators, hospital bed capacity, and diagnostic kit stock are absent from the source PDF. Reporting date is omitted for {audit.lateReportedRecords} late-reported rows. This document is an unreviewed draft generated on {generatedDate}.
          </p>
        </footer>
      </article>
    </div>
  );
}

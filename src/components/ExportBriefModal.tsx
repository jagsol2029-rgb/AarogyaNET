import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, FileDown, FileText, Printer, X } from 'lucide-react';
import {
  getExtractionAudit,
  getOutbreakRecordsSync,
  getWeeklySummaries,
} from '../services/surveillanceApi';
import { buildInvestigationBriefMarkdown, exportRecordsToCsv } from '../utils/analytics';
import {
  downloadExecutiveSummaryPdf,
  type ExecutiveAnalystNoteSummary,
} from '../utils/executivePdfEngine';
import { useAnalystState } from '../hooks/useAnalystState';
import { DISPOSITION_META } from '../utils/format';
import type { EnrichedOutbreakRecord } from '../types/surveillance';

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function ExportBriefModal({
  open,
  onClose,
  activeRecord,
}: {
  open: boolean;
  onClose: () => void;
  activeRecord?: EnrichedOutbreakRecord;
}) {
  const { state, logExport } = useAnalystState();
  const records = getOutbreakRecordsSync();
  const summaries = getWeeklySummaries();
  const audit = getExtractionAudit();
  const navigate = useNavigate();

  const [scopeState, setScopeState] = useState<string>('all');
  const [scopeDistrict, setScopeDistrict] = useState<string>('all');
  const [scopeWeek, setScopeWeek] = useState<string>('all');
  const [scopeDisease, setScopeDisease] = useState<string>('all');

  useEffect(() => {
    if (!open) return;
    if (activeRecord) {
      setScopeState(activeRecord.state);
      setScopeDistrict(activeRecord.district);
      setScopeWeek(String(activeRecord.weekNumber));
      setScopeDisease('all');
    } else {
      setScopeState('all');
      setScopeDistrict('all');
      setScopeWeek('all');
      setScopeDisease('all');
    }
  }, [open, activeRecord]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const stateOptions = useMemo(() => [...new Set(records.map(r => r.state))].sort(), [records]);
  const districtOptions = useMemo(() => {
    const base = scopeState === 'all' ? records : records.filter(r => r.state === scopeState);
    return [...new Set(base.map(r => r.district))].sort();
  }, [records, scopeState]);
  const diseaseOptions = useMemo(() => [...new Set(records.map(r => r.disease))].sort(), [records]);

  const scopedRecords = useMemo(
    () =>
      records
        .filter(r => (scopeState === 'all' ? true : r.state === scopeState))
        .filter(r => (scopeDistrict === 'all' ? true : r.district === scopeDistrict))
        .filter(r => (scopeWeek === 'all' ? true : String(r.weekNumber) === scopeWeek))
        .filter(r => (scopeDisease === 'all' ? true : r.disease === scopeDisease)),
    [records, scopeState, scopeDistrict, scopeWeek, scopeDisease]
  );

  if (!open) return null;

  const target = activeRecord ?? scopedRecords[0] ?? records[0];
  const recState = state.records[target.id];
  const dispositionLabel = DISPOSITION_META[recState?.disposition ?? 'unreviewed'].label;

  const handleExportExecutivePdf = () => {
    if (scopedRecords.length === 0) return;
    const scopeParts: string[] = [];
    if (scopeState !== 'all') scopeParts.push(scopeState);
    if (scopeDistrict !== 'all') scopeParts.push(scopeDistrict);
    scopeParts.push(scopeWeek !== 'all' ? `IDSP Wk ${scopeWeek}` : 'IDSP Wk 1–13');
    if (scopeDisease !== 'all') scopeParts.push(scopeDisease);
    const scopeLabel = scopeParts.length > 1 ? scopeParts.join(' · ') : `All India · ${scopeParts[0]}`;

    const filterBits = [
      scopeState !== 'all' ? `State: ${scopeState}` : 'All States/UTs',
      scopeDistrict !== 'all' ? `District: ${scopeDistrict}` : null,
      scopeWeek !== 'all' ? `Week ${scopeWeek}` : 'Weeks 1–13',
      scopeDisease !== 'all' ? `Disease: ${scopeDisease}` : 'All Diseases',
    ].filter(Boolean);

    const scopedIds = new Set(scopedRecords.map(r => r.id));
    const analystNotes: ExecutiveAnalystNoteSummary[] = [];
    for (const [id, rec] of Object.entries(state.records)) {
      if (!scopedIds.has(id)) continue;
      if (rec.disposition === 'unreviewed' && rec.notes.length === 0) continue;
      const latest = rec.notes[rec.notes.length - 1];
      analystNotes.push({
        outbreakId: id,
        disposition: DISPOSITION_META[rec.disposition]?.label ?? rec.disposition,
        noteCount: rec.notes.length,
        latestNote: latest?.text ?? '',
        latestAuthor: latest?.authorLabel ?? 'Local analyst',
      });
    }

    const res = downloadExecutiveSummaryPdf({
      scopeLabel,
      filterSummary: filterBits.join(' | '),
      records: scopedRecords,
      weeklySummaries: summaries,
      audit,
      analystNotes,
      activeRecord,
    });

    logExport(
      `Exported executive PDF summary (${res.metrics.alerts} alerts, ${res.pageCount} pages): ${res.filename}`,
      activeRecord?.id
    );
    onClose();
  };

  const handleOpenPrintableBrief = () => {
    const qs = new URLSearchParams();
    if (scopeState !== 'all') qs.set('state', scopeState);
    if (scopeDistrict !== 'all') qs.set('district', scopeDistrict);
    if (scopeWeek !== 'all') qs.set('week', scopeWeek);
    if (scopeDisease !== 'all') qs.set('disease', scopeDisease);
    logExport(`Opened printable PDF brief builder (${scopedRecords.length} records).`);
    onClose();
    navigate(`/print-brief?${qs.toString()}`);
  };

  const handleExportScopedCsv = () => {
    const csv = exportRecordsToCsv(scopedRecords);
    const label = scopeState !== 'all' ? scopeState.toLowerCase().replace(/\s+/g, '-') : 'all-india';
    triggerDownload(
      `aarogynet-idsp-2026-${label}-${scopedRecords.length}rows.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    logExport(`Exported scoped dataset (${scopedRecords.length} records) as CSV.`);
    onClose();
  };

  const handleExportMd = () => {
    const md = buildInvestigationBriefMarkdown(
      target,
      recState?.notes ?? [],
      dispositionLabel,
      recState?.rationale
    );
    triggerDownload(`aarogynet-brief-${target.id.replace(/\//g, '_')}.md`, md, 'text/markdown;charset=utf-8');
    logExport(`Exported draft brief (${target.id}) as Markdown.`, target.id);
    onClose();
  };

  const handleExportJson = () => {
    const payload = {
      disclaimer:
        'Decision-support prototype export. Contains reported IDSP 2026 surveillance data (Weeks 1–13) and frontend-only analyst state. Not reviewed or certified by a qualified healthcare professional.',
      audit,
      scope: { scopeState, scopeDistrict, scopeWeek, scopeDisease },
      records: scopedRecords,
      analystAnnotations: state.records,
    };
    triggerDownload(`aarogynet-idsp-2026-bundle-${scopedRecords.length}rows.json`, JSON.stringify(payload, null, 2), 'application/json');
    logExport(`Exported JSON surveillance bundle (${scopedRecords.length} records).`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#1C242B]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-brief-title"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-xl rounded border border-[#DDD8CE] bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-[#DDD8CE] bg-[#EFECE6] px-6 py-4">
          <div>
            <h2 id="export-brief-title" className="font-serif text-lg font-bold text-[#1C242B]">
              One-Click Intelligence Brief &amp; Export
            </h2>
            <p className="mt-0.5 text-xs text-[#4A5560]">
              Scope your report by state, district, week, or disease. All drafts include IDSP provenance and review disclaimers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded p-1 text-[#4A5560] hover:bg-[#DDD8CE]/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          {/* Scope Selector */}
          <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1C242B]">
                Report Scope Filter
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#1E4D6B]">
                {scopedRecords.length} matching records
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                aria-label="Filter export by state"
                value={scopeState}
                onChange={e => {
                  setScopeState(e.target.value);
                  setScopeDistrict('all');
                }}
                className="rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
              >
                <option value="all">All States/UTs</option>
                {stateOptions.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <select
                aria-label="Filter export by district"
                value={scopeDistrict}
                onChange={e => setScopeDistrict(e.target.value)}
                className="rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
              >
                <option value="all">All Districts</option>
                {districtOptions.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
              <select
                aria-label="Filter export by week"
                value={scopeWeek}
                onChange={e => setScopeWeek(e.target.value)}
                className="rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
              >
                <option value="all">All Weeks (Wk 1–13)</option>
                {summaries.map(w => <option key={w.weekNumber} value={String(w.weekNumber)}>Week {w.weekNumber}</option>)}
              </select>
              <select
                aria-label="Filter export by disease"
                value={scopeDisease}
                onChange={e => setScopeDisease(e.target.value)}
                className="rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
              >
                <option value="all">All Diseases</option>
                {diseaseOptions.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>

          <div className="rounded border border-[#DFC7A0] bg-[#FBF4E8] p-3 text-xs leading-relaxed text-[#8A5300]">
            Generated reports carry the status <strong>Draft — Awaiting analyst review</strong> and do not represent official public-health certification.
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={scopedRecords.length === 0}
              onClick={handleExportExecutivePdf}
              className="flex w-full items-center justify-between rounded border border-[#14354A] bg-[#1E4D6B] px-4 py-3 text-left text-white transition-colors hover:bg-[#14354A] disabled:opacity-40"
            >
              <div>
                <div className="text-sm font-semibold">Export Executive PDF Summary</div>
                <div className="text-xs text-white/85">
                  Instant download: KPIs, weekly trend chart, key findings, priority signals &amp; provenance
                </div>
              </div>
              <FileDown className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={scopedRecords.length === 0}
              onClick={handleOpenPrintableBrief}
              className="flex w-full items-center justify-between rounded border border-[#1E4D6B] bg-[#E6EFF4] px-4 py-3 text-left text-[#14354A] transition-colors hover:bg-[#D4E4ED] disabled:opacity-40"
            >
              <div>
                <div className="text-sm font-semibold">Generate Printable PDF Brief</div>
                <div className="text-xs opacity-80">
                  Formatted multi-section report view for browser print / Save as PDF
                </div>
              </div>
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={scopedRecords.length === 0}
              onClick={handleExportScopedCsv}
              className="flex w-full items-center justify-between rounded border border-[#DDD8CE] bg-[#F7F6F2] px-4 py-3 text-left transition-colors hover:border-[#1E4D6B] disabled:opacity-40"
            >
              <div>
                <div className="text-sm font-semibold text-[#1C242B]">Scoped Dataset (.csv)</div>
                <div className="text-xs text-[#4A5560]">
                  Download {scopedRecords.length} filtered IDSP records with PDF page references
                </div>
              </div>
              <Download className="h-4 w-4 text-[#1E4D6B]" aria-hidden="true" />
            </button>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleExportMd}
                className="flex items-center justify-between rounded border border-[#DDD8CE] bg-white px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[#1E4D6B]"
              >
                <div>
                  <div className="font-semibold text-[#1C242B]">Single Record (.md)</div>
                  <div className="font-mono text-[10px] text-[#4A5560]">{target.id}</div>
                </div>
                <Download className="h-3.5 w-3.5 text-[#4A5560]" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={scopedRecords.length === 0}
                onClick={handleExportJson}
                className="flex items-center justify-between rounded border border-[#DDD8CE] bg-white px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[#1E4D6B] disabled:opacity-40"
              >
                <div>
                  <div className="font-semibold text-[#1C242B]">Audit Bundle (.json)</div>
                  <div className="text-[10px] text-[#4A5560]">{scopedRecords.length} rows + notes</div>
                </div>
                <Download className="h-3.5 w-3.5 text-[#4A5560]" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                window.setTimeout(() => window.print(), 120);
              }}
              className="flex w-full items-center justify-between rounded border border-[#DDD8CE] bg-white px-4 py-2 text-left text-xs text-[#4A5560] hover:border-[#1E4D6B] hover:text-[#1C242B]"
            >
              <span>Quick-print current screen</span>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

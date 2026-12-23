import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Database,
  ExternalLink,
  FileText,
  Layers,
  Search,
  Server,
} from 'lucide-react';
import {
  getDistrictCentroids,
  getExtractionAudit,
  getOutbreakRecordsSync,
  getWeeklySummaries,
} from '../services/surveillanceApi';
import {
  getDatasetRegistry,
  getRegistryDomains,
  week26MhPilot,
  dengueMortalityAudit,
  type DatasetStatus,
} from '../services/researchDataService';
import { DataStatusBadge } from '../components/DataStatusBadge';
import {
  DATA_DICTIONARY,
  buildDataQualityReport,
} from '../utils/intelligence';
import { formatNumber } from '../utils/format';
import { EditorialPageHeader } from '../components/EditorialPrimitives';

type TabId = 'audit' | 'registry' | 'dictionary' | 'methodology' | 'backend';

const TABS: { id: TabId; label: string; icon: typeof Database }[] = [
  { id: 'audit', label: 'Completeness & Audit', icon: CheckCircle2 },
  { id: 'registry', label: 'Source Registry (14)', icon: Database },
  { id: 'dictionary', label: 'Data Dictionary', icon: BookOpen },
  { id: 'methodology', label: 'Methodology & Formulas', icon: Layers },
  { id: 'backend', label: 'Future Backend Blueprint', icon: Server },
];

export function DataQualityPage() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<TabId>(
    initialTab === 'registry' || initialTab === 'dictionary' || initialTab === 'methodology' || initialTab === 'backend'
      ? initialTab
      : 'audit'
  );
  const [dictQuery, setDictQuery] = useState('');
  const [registryQuery, setRegistryQuery] = useState('');
  const [registryDomain, setRegistryDomain] = useState<string>('ALL');
  const [registryStatus, setRegistryStatus] = useState<string>('ALL');

  const registry = useMemo(() => getDatasetRegistry(), []);
  const registryDomains = useMemo(() => getRegistryDomains(), []);
  const registryStatuses = useMemo(
    () => Array.from(new Set(registry.map(r => r.dataStatus))) as DatasetStatus[],
    [registry]
  );
  const filteredRegistry = useMemo(() => {
    const q = registryQuery.trim().toLowerCase();
    return registry.filter(entry => {
      if (registryDomain !== 'ALL' && entry.domain !== registryDomain) return false;
      if (registryStatus !== 'ALL' && entry.dataStatus !== registryStatus) return false;
      if (!q) return true;
      return `${entry.datasetId} ${entry.datasetName} ${entry.domain} ${entry.sourceOrganization} ${entry.dataQualityNotes} ${entry.referencePeriod}`
        .toLowerCase()
        .includes(q);
    });
  }, [registry, registryDomain, registryStatus, registryQuery]);

  const records = getOutbreakRecordsSync();
  const summaries = getWeeklySummaries();
  const audit = getExtractionAudit();
  const centroids = getDistrictCentroids();

  const report = useMemo(
    () => buildDataQualityReport(records, centroids, audit),
    [records, centroids, audit]
  );

  const filteredDictionary = useMemo(() => {
    const q = dictQuery.trim().toLowerCase();
    if (!q) return DATA_DICTIONARY;
    return DATA_DICTIONARY.filter(e =>
      `${e.field} ${e.label} ${e.provenance} ${e.description}`.toLowerCase().includes(q)
    );
  }, [dictQuery]);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <EditorialPageHeader
        index="10"
        kicker="Transparency & governance · Dataset version 2026.W1–W13"
        title="Data quality & trust centre"
        description="Complete source provenance, field-level completeness checks, geographic resolution coverage, analytical formulas, and honest limitations behind every number in AarogyNet."
        accent="teal"
        actions={
          <a
            href={audit.sourceAssetPath}
            target="_blank"
            rel="noopener noreferrer"
            className="an-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Open Wk 1–8 baseline PDF (176 pp.; 304 pp. total)
          </a>
        }
      />

      {/* Hairline-Divided Verification Summary */}
      <section aria-label="Verification summary" className="an-panel mt-5 overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-y divide-[#DDD8CE] md:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
          <div className="p-4">
            <div className="text-[11px] font-medium text-[#4A5560]">Records verified</div>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[var(--an-teal-ink)]">
              {report.totalRecords}/{audit.expectedRecordsFromCharts}
            </div>
            <div className="mt-1 text-[10px] text-[#4A5560]">100% vs PDF charts</div>
          </div>
          <div className="p-4">
            <div className="text-[11px] font-medium text-[#4A5560]">Duplicate IDs</div>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[var(--an-teal-ink)]">
              {report.duplicateIds.length}
            </div>
            <div className="mt-1 text-[10px] text-[#4A5560]">{report.uniqueIds} unique identifiers</div>
          </div>
          <div className="p-4">
            <div className="text-[11px] font-medium text-[#4A5560]">Extraction anomalies</div>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[var(--an-teal-ink)]">
              {audit.anomalyCount}
            </div>
            <div className="mt-1 text-[10px] text-[#4A5560]">{audit.tablePagesParsed} table pages</div>
          </div>
          <div className="p-4">
            <div className="text-[11px] font-medium text-[#4A5560]">Late-reported rows</div>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[var(--an-amber-ink)]">
              {report.lateReportedCount}
            </div>
            <div className="mt-1 text-[10px] text-[#4A5560]">Report date kept null</div>
          </div>
          <div className="p-4">
            <div className="text-[11px] font-medium text-[#4A5560]">Median lag</div>
            <div className="an-kpi-value mt-1.5 text-2xl font-bold text-[#1C242B]">
              {report.medianLagDays !== null ? `${report.medianLagDays}d` : 'N/A'}
            </div>
            <div className="mt-1 text-[10px] text-[#4A5560]">Max {report.maxLagDays ?? '—'}d (paired dates)</div>
          </div>
          <div className="p-4">
            <div className="text-[11px] font-medium text-[#4A5560]">Total cases / deaths</div>
            <div className="an-kpi-value mt-1.5 text-xl font-bold text-[#1C242B]">
              {formatNumber(audit.totalCases)} / {audit.totalDeaths}
            </div>
            <div className="mt-1 text-[10px] text-[#4A5560]">{audit.uniqueStates} ST · {audit.uniqueDistricts} dist.</div>
          </div>
        </div>
      </section>

      {/* Data Provenance Taxonomy Legend & Module Links */}
      <section aria-label="Data provenance legend" className="an-panel-soft mt-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
            <span className="font-mono font-semibold text-[var(--an-ink)]">Provenance tags:</span>
            <span className="text-[var(--an-teal-ink)]"><strong>Observed</strong> — printed in official reports</span>
            <span className="text-[var(--an-research-ink)]"><strong>Derived</strong> — computed from observed rows</span>
            <span className="text-[var(--an-brand)]"><strong>Estimated</strong> — reanalysis / satellite</span>
            <span className="text-[var(--an-amber-ink)]"><strong>Forecast</strong> — damped illustrative projection</span>
            <span className="text-[var(--an-terracotta-ink)]"><strong>Simulated</strong> — scenario sensitivity only</span>
            <span className="text-[#4A5560]"><strong>Missing</strong> — preserved as null (never 0)</span>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3 text-[11px] font-semibold">
            <Link to="/reports" className="text-[var(--an-brand)] underline underline-offset-2">Reports</Link>
            <Link to="/evidence" className="text-[var(--an-brand)] underline underline-offset-2">Evidence</Link>
            <Link to="/history" className="text-[var(--an-brand)] underline underline-offset-2">History</Link>
            <Link to="/palette" className="text-[var(--an-brand)] underline underline-offset-2">Palettes</Link>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="mt-5 flex flex-wrap gap-1 border-b border-[#DDD8CE]" role="tablist" aria-label="Data quality sections">
        {TABS.map(item => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                active
                  ? 'border-[#1E4D6B] bg-white text-[#1E4D6B]'
                  : 'border-transparent text-[#4A5560] hover:text-[#1C242B]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'audit' && (
        <div className="mt-5 space-y-5">
          {/* Source provenance bar */}
          <section className="an-panel p-4">
            <h2 className="font-[var(--font-editorial)] text-base font-bold text-[#1C242B]">
              Source provenance &amp; dataset currency
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-3">
                <div className="text-[11px] font-medium text-[#4A5560]">Source file</div>
                <div className="mt-1 font-mono text-[11px] font-medium text-[#1C242B]">{audit.sourceFileName}</div>
              </div>
              <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-3">
                <div className="text-[11px] font-medium text-[#4A5560]">Reporting period</div>
                <div className="mt-1 font-medium text-[#1C242B]">{audit.dateCoverage.reportingPeriod}</div>
              </div>
              <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-3">
                <div className="text-[11px] font-medium text-[#4A5560]">Onset range</div>
                <div className="mt-1 font-mono text-[11px] font-medium text-[#1C242B]">
                  {audit.dateCoverage.earliestOnsetDate} → {audit.dateCoverage.latestOnsetDate}
                </div>
              </div>
              <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-3">
                <div className="text-[11px] font-medium text-[#4A5560]">Surveillance mode</div>
                <div className="mt-1 font-medium text-[var(--an-amber-ink)]">Static historical extract (not live)</div>
              </div>
            </div>
          </section>

          {/* Field completeness matrix */}
          <section className="an-panel p-4">
            <h2 className="font-[var(--font-editorial)] text-base font-bold text-[#1C242B]">
              Field-level completeness matrix
            </h2>
            <p className="mt-0.5 text-xs text-[#4A5560]">
              Missing values are preserved explicitly as null — never coerced to zero or substituted with unrelated dates.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DDD8CE] bg-[#EFECE6]/70 text-[11px] font-semibold text-[#4A5560]">
                    <th className="px-3 py-2.5">Field</th>
                    <th className="px-3 py-2.5">Provenance</th>
                    <th className="px-3 py-2.5 text-right">Present</th>
                    <th className="px-3 py-2.5 text-right">Missing</th>
                    <th className="px-3 py-2.5 w-44">Completeness</th>
                    <th className="px-3 py-2.5">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD8CE]">
                  {report.fieldCompleteness.map(row => (
                    <tr key={row.field}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-[#1C242B]">{row.label}</div>
                        <div className="font-mono text-[10px] text-[#4A5560]">{row.field}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] font-medium text-[#3B5B78]">{row.provenance}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.present}</td>
                      <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${row.missing > 0 ? 'font-semibold text-[#8A5300]' : 'text-[#4A5560]'}`}>
                        {row.missing}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded bg-[#EFECE6]">
                            <div
                              className="h-full rounded bg-[#1E4D6B]"
                              style={{
                                width: `${row.completenessPct}%`,
                                backgroundColor: row.completenessPct === 100 ? '#247C73' : '#1E4D6B',
                              }}
                            />
                          </div>
                          <span className="w-11 text-right font-mono text-[11px] tabular-nums">
                            {row.completenessPct.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-[#4A5560]">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Geo Resolution & Official Status Split */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded border border-[#DDD8CE] bg-white p-4">
              <h2 className="font-serif text-base font-bold text-[#1C242B]">
                Geographic Resolution Coverage ({audit.uniqueDistricts} Districts)
              </h2>
              <p className="mt-0.5 text-xs text-[#4A5560]">
                All markers represent approximate district centroids, never patient or facility addresses.
              </p>
              <ul className="mt-3 space-y-2.5">
                {report.geoResolutionBreakdown.map(g => (
                  <li key={g.resolution} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-mono text-[11px] text-[#1C242B]">{g.resolution}</span>
                      <span className="font-mono tabular-nums text-[#4A5560]">
                        {g.count} ({g.pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-[#EFECE6]">
                      <div className="h-full bg-[#3B5B78]" style={{ width: `${g.pct}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
              {report.unmappedDistricts.length > 0 && (
                <p className="mt-3 text-[11px] text-[#8A5300]">
                  Unmapped districts: {report.unmappedDistricts.join(', ')}
                </p>
              )}
            </section>

            <section className="rounded border border-[#DDD8CE] bg-white p-4">
              <h2 className="font-serif text-base font-bold text-[#1C242B]">
                Official IDSP Status Distribution
              </h2>
              <p className="mt-0.5 text-xs text-[#4A5560]">
                Printed verbatim from the source PDF. Analyst actions in AarogyNet are stored separately.
              </p>
              <ul className="mt-3 space-y-2.5">
                {report.statusBreakdown.map(st => (
                  <li key={st.status} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-semibold text-[#1C242B]">{st.status}</span>
                      <span className="font-mono tabular-nums text-[#4A5560]">
                        {st.count} records ({st.pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-[#EFECE6]">
                      <div className="h-full bg-[#1E4D6B]" style={{ width: `${st.pct}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-4 rounded border border-[#DFC7A0] bg-[#FBF4E8] p-3 text-[11px] text-[#8A5300]">
                <strong>Known Limitation:</strong> {report.repeatDistrictDiseasePairs} district–disease pairs recur across weeks. Because the PDF has no persistent cross-week outbreak key, these are flagged as co-occurrences rather than confirmed continuations.
              </div>
            </section>
          </div>

          {/* Weekly Cross-Validation Table */}
          <section className="rounded border border-[#DDD8CE] bg-white p-4">
            <h2 className="font-serif text-base font-bold text-[#1C242B]">
              Week-by-Week Cross-Validation Against PDF Cover Charts
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DDD8CE] bg-[#EFECE6]/70 text-[10px] font-semibold uppercase tracking-wide text-[#4A5560]">
                    <th className="px-3 py-2.5">Week</th>
                    <th className="px-3 py-2.5">Period</th>
                    <th className="px-3 py-2.5 text-right">Extracted / Chart N</th>
                    <th className="px-3 py-2.5 text-right">Regular</th>
                    <th className="px-3 py-2.5 text-right">Late</th>
                    <th className="px-3 py-2.5 text-right">Cases</th>
                    <th className="px-3 py-2.5 text-right">Deaths</th>
                    <th className="px-3 py-2.5 text-right">PDF Pages</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD8CE]">
                  {summaries.map(w => (
                    <tr key={w.weekNumber}>
                      <td className="px-3 py-2 font-mono font-semibold text-[#1E4D6B]">Wk {w.weekNumber}</td>
                      <td className="px-3 py-2 text-[#4A5560]">{w.periodLabel ?? '—'}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#2B6A5B]">
                        {w.extractedCount} / {w.expectedTotalAlerts ?? '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{w.onTimeCount}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#8A5300]">{w.lateReportedCount}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(w.totalCases)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{w.totalDeaths}</td>
                      <td className="px-3 py-2 text-right font-mono text-[11px] text-[#4A5560]">
                        p.{w.startPage}–{w.endPage}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Documented Limitations */}
          <section className="rounded border border-[#DFC7A0] bg-[#FBF4E8] p-4">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#8A5300]">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              Documented Source Limitations
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#5E3A00]">
              {audit.limitations.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {tab === 'registry' && (
        <div className="mt-5 space-y-5">
          {/* Document Hazards Callout */}
          <section className="rounded border border-[#DFC7A0] bg-[#FDF4E7] p-4">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#7C4D00]">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              Logged Source-Document Hazards &amp; Governance Gates
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 text-xs text-[#5E3A00] md:grid-cols-2 lg:grid-cols-4">
              <div className="rounded border border-[#E6C999] bg-white/80 p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[#8A5300]">Week 26 Chart Mismatch</div>
                <p className="mt-1 leading-relaxed">
                  Cover headline reports <strong>{week26MhPilot.bulletinHeadlineAlerts}</strong> alerts while disease-wise chart bars sum to <strong>{week26MhPilot.bulletinChartSumAlerts}</strong> (+15 difference). Preserved verbatim.
                </p>
              </div>
              <div className="rounded border border-[#E6C999] bg-white/80 p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[#8A5300]">Alert ID 1042 Gap</div>
                <p className="mt-1 leading-relaxed">
                  Sequence jumps from Raigad <span className="font-mono">1041</span> to Solapur <span className="font-mono">1043</span>. Missing row <span className="font-mono">1042</span> logged — never backfilled or assumed nil.
                </p>
              </div>
              <div className="rounded border border-[#E6C999] bg-white/80 p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[#8A5300]">NCVBDC vs MCCD Audit</div>
                <p className="mt-1 leading-relaxed">
                  2023 dengue deaths diverge <strong>{dengueMortalityAudit.mortalityAudit2023.rows[0].gapFactor}×</strong> nationally (485 vs 3,254) and <strong>{dengueMortalityAudit.mortalityAudit2023.rows[1].gapFactor}×</strong> in Maharashtra (55 vs 487).
                </p>
              </div>
              <div className="rounded border border-[#E6C999] bg-white/80 p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[#8A5300]">IHIP Auth-Gated Wall</div>
                <p className="mt-1 leading-relaxed">
                  Operational <span className="font-mono">ihip.mohfw.gov.in/vbd/</span> requires departmental login, OTP, and Aadhaar verification. Formal MoU required before live sync.
                </p>
              </div>
            </div>
          </section>

          {/* Search & Filters */}
          <section className="rounded border border-[#DDD8CE] bg-white p-4">
            <div className="flex flex-col gap-3 border-b border-[#DDD8CE] pb-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="font-serif text-base font-bold text-[#1C242B]">
                  Centralized Dataset &amp; Portal Registry ({filteredRegistry.length} of {registry.length})
                </h2>
                <p className="text-xs text-[#4A5560]">
                  Audit cutoff Dec 2026. Every dataset carries explicit verification status, period scope, and documented quality notes.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#4A5560]" aria-hidden="true" />
                  <input
                    type="search"
                    value={registryQuery}
                    onChange={e => setRegistryQuery(e.target.value)}
                    placeholder="Search dataset or org..."
                    aria-label="Search source registry"
                    className="w-full rounded border border-[#6E7780] bg-white py-1.5 pl-8 pr-3 text-xs text-[#1C242B]"
                  />
                </div>
                <select
                  aria-label="Filter by domain"
                  value={registryDomain}
                  onChange={e => setRegistryDomain(e.target.value)}
                  className="rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
                >
                  <option value="ALL">All Domains</option>
                  {registryDomains.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select
                  aria-label="Filter by verification status"
                  value={registryStatus}
                  onChange={e => setRegistryStatus(e.target.value)}
                  className="rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
                >
                  <option value="ALL">All Statuses</option>
                  {registryStatuses.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DDD8CE] bg-[#EFECE6]/70 text-[10px] font-semibold uppercase tracking-wide text-[#4A5560]">
                    <th className="px-3 py-2.5">Dataset ID &amp; Title</th>
                    <th className="px-3 py-2.5">Domain / Tier</th>
                    <th className="px-3 py-2.5">Reference Period</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Quality &amp; Compatibility Notes</th>
                    <th className="px-3 py-2.5 text-right">Official URL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD8CE]">
                  {filteredRegistry.map(entry => (
                    <tr key={entry.datasetId} className="align-top">
                      <td className="px-3 py-2.5 max-w-[240px]">
                        <div className="font-semibold text-[#1C242B]">{entry.datasetName}</div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#1E4D6B]">{entry.datasetId}</div>
                        <div className="mt-0.5 text-[10px] text-[#4A5560]">{entry.sourceOrganization}</div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-medium text-[#1C242B]">{entry.domain}</div>
                        <div className="text-[10px] text-[#4A5560]">{entry.tier}</div>
                      </td>
                      <td className="px-3 py-2.5 max-w-[160px] text-[11px] text-[#4A5560]">
                        {entry.referencePeriod}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <DataStatusBadge status={entry.dataStatus} compact />
                      </td>
                      <td className="px-3 py-2.5 max-w-[300px] text-[11px] leading-relaxed text-[#1C242B]">
                        {entry.dataQualityNotes}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <a
                          href={entry.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-[#DDD8CE] px-2 py-0.5 text-[10px] font-semibold text-[#1E4D6B] hover:border-[#1E4D6B]"
                        >
                          Source <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredRegistry.length === 0 && (
                <p className="py-6 text-center text-xs text-[#4A5560]">
                  No datasets match the active search or filters.
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'dictionary' && (
        <section className="mt-5 rounded border border-[#DDD8CE] bg-white p-4">
          <div className="flex flex-col gap-3 border-b border-[#DDD8CE] pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-base font-bold text-[#1C242B]">
                Live Data Dictionary ({filteredDictionary.length} of {DATA_DICTIONARY.length} fields)
              </h2>
              <p className="text-xs text-[#4A5560]">
                Every field is labeled as Observed (IDSP PDF), Derived (Frontend), Reference GeoJSON, or Local Analyst State.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#4A5560]" aria-hidden="true" />
              <input
                type="search"
                value={dictQuery}
                onChange={e => setDictQuery(e.target.value)}
                placeholder="Filter field or provenance..."
                aria-label="Filter data dictionary"
                className="w-full rounded border border-[#6E7780] bg-white py-1.5 pl-8 pr-3 text-xs text-[#1C242B]"
              />
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDD8CE] bg-[#EFECE6]/70 text-[10px] font-semibold uppercase tracking-wide text-[#4A5560]">
                  <th className="px-3 py-2.5">Field Key</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Provenance</th>
                  <th className="px-3 py-2.5">Nullable</th>
                  <th className="px-3 py-2.5">Description &amp; Limitations</th>
                  <th className="px-3 py-2.5">Example</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD8CE]">
                {filteredDictionary.map(entry => (
                  <tr key={entry.field} className="align-top">
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-[#1C242B]">{entry.label}</div>
                      <div className="font-mono text-[10px] text-[#1E4D6B]">{entry.field}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[#4A5560] whitespace-nowrap">{entry.type}</td>
                    <td className="px-3 py-2.5 text-[11px] font-medium text-[#3B5B78] whitespace-nowrap">{entry.provenance}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[#4A5560]">{entry.nullable ? 'Yes' : 'No'}</td>
                    <td className="px-3 py-2.5 text-[11px] leading-relaxed text-[#1C242B]">
                      {entry.description}
                      {entry.limitation && (
                        <div className="mt-1 text-[#8A5300]">Note: {entry.limitation}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[10px] text-[#4A5560] max-w-[160px] break-words">
                      {entry.example}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'methodology' && (
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded border border-[#DDD8CE] bg-white p-5">
            <h2 className="font-serif text-base font-bold text-[#1C242B]">
              1. Derived Severity Triage Heuristic (0–100)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4A5560]">
              Prioritizes analyst reading order only. Never replaces official government status or clinical triage.
            </p>
            <ul className="mt-3 space-y-1.5 text-xs text-[#1C242B]">
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Deaths:</span> +45 base plus min(20, deaths × 5)</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Priority pathogen:</span> +38 (Nipah, CCHF, Mpox, Rabies, Meningococcal, Zika, Cholera)</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Elevated epidemic-potential:</span> +14 (Measles, Shigellosis, Dengue, Hep A/E, Pertussis, P. falciparum)</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Case volume:</span> ≥150 (+28), ≥60 (+18), ≥25 (+10), &gt;0 (+4)</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Reporting timeliness:</span> Late table (+8) or lag ≥5 days (+6)</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Official status:</span> Under Surveillance (+5)</li>
            </ul>
            <p className="mt-3 rounded border border-[#DDD8CE] bg-[#F7F6F2] p-2.5 text-[11px] text-[#4A5560]">
              Tiers: Critical (deaths &gt; 0, high-consequence ≥38, or score ≥68) · Elevated (≥34 or ≥100 cases) · Watchlist (≥18, ≥25 cases, or late table) · Baseline (otherwise).
            </p>
          </section>

          <section className="rounded border border-[#DDD8CE] bg-white p-5">
            <h2 className="font-serif text-base font-bold text-[#1C242B]">
              2. Damped Linear Forecast &amp; Backtest
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4A5560]">
              Strictly illustrative projection computed from the 13 weekly IDSP observations.
            </p>
            <ul className="mt-3 space-y-1.5 text-xs text-[#1C242B]">
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Sufficiency gate:</span> Suppressed whenever fewer than 4 non-zero weeks or fewer than 10 total observations exist.</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Trend &amp; damping:</span> Ordinary least squares slope damped by φ = 0.75 per forecast week.</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Interval band:</span> ±1.28 × RMSE × √(1 + 0.45h) representing an illustrative 80% residual spread.</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Backtest:</span> Rolling 1-step-ahead MAE and MAPE computed across recent weeks using prior weeks only.</li>
            </ul>
            <p className="mt-3 rounded border border-[#DFC7A0] bg-[#FBF4E8] p-2.5 text-[11px] text-[#8A5300]">
              Short 13-week series cannot capture monsoon seasonality, holidays, or sudden point-source food poisoning spikes.
            </p>
          </section>

          <section className="rounded border border-[#DDD8CE] bg-white p-5">
            <h2 className="font-serif text-base font-bold text-[#1C242B]">
              3. Counterfactual Scenario Sensitivity Lab
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4A5560]">
              Deterministic planning envelope anchored to observed Week 8 cases (2,149 nationally).
            </p>
            <ul className="mt-3 space-y-1.5 text-xs text-[#1C242B]">
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Delay penalty:</span> 1 + (days × 0.022)</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Testing expansion:</span> 1 − (pct/100 × 0.28)</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Advisory adherence:</span> 1 − (pct/100 × 0.34)</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Mobility reduction:</span> 1 − (pct/100 × 0.42)</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Capacity buffer:</span> 1 − (pct/100 × 0.10)</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Uncertainty band:</span> ±20% illustrative sensitivity envelope around the scenario curve.</li>
            </ul>
          </section>

          <section className="rounded border border-[#DDD8CE] bg-white p-5">
            <h2 className="font-serif text-base font-bold text-[#1C242B]">
              4. Evidence-First Knowledge Graph &amp; Map Rules
            </h2>
            <ul className="mt-3 space-y-1.5 text-xs text-[#1C242B]">
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Solid edges:</span> Explicitly printed source relationships (State → District → Outbreak → Disease).</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Dashed edges:</span> Derived co-occurrence (same district &amp; disease across weeks; not lab-linked).</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Dotted edges:</span> Unconfirmed hypothesis (same state &amp; disease within 10 days).</li>
              <li><span className="font-mono font-semibold text-[#1E4D6B]">Hatched map polygons:</span> Zero reported alerts during the active filter — never rendered as “safe” or low-risk green.</li>
            </ul>
          </section>
        </div>
      )}

      {tab === 'backend' && (
        <section className="mt-5 space-y-4 rounded border border-[#DDD8CE] bg-white p-5">
          <div>
            <h2 className="font-serif text-base font-bold text-[#1C242B]">
              Future Backend &amp; Production Integration Architecture
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4A5560]">
              This prototype is intentionally frontend-only, isolated behind <code className="font-mono text-[#1E4D6B]">src/services/surveillanceApi.ts</code>. Replacing static JSON imports with authenticated REST/GraphQL endpoints requires no UI rewrites.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-4">
              <div className="font-mono text-[10px] font-semibold uppercase text-[#3B5B78]">Layer 1 · Ingestion</div>
              <h3 className="mt-1 text-sm font-bold text-[#1C242B]">Automated IDSP Pipeline</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4A5560]">
                Scheduled PDF/IHIP parser extracting weekly tables, validating row sums against cover-page N counts, assigning persistent cross-week outbreak keys, and archiving raw files for audit.
              </p>
            </div>
            <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-4">
              <div className="font-mono text-[10px] font-semibold uppercase text-[#3B5B78]">Layer 2 · Storage &amp; API</div>
              <h3 className="mt-1 text-sm font-bold text-[#1C242B]">PostGIS + Denominators</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4A5560]">
                PostgreSQL with PostGIS polygon joins, Census/projection population denominators to unlock incidence per 100k, and facility rosters to unlock true reporting completeness %.
              </p>
            </div>
            <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-4">
              <div className="font-mono text-[10px] font-semibold uppercase text-[#3B5B78]">Layer 3 · Governance</div>
              <h3 className="mt-1 text-sm font-bold text-[#1C242B]">RBAC &amp; Audit Trails</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4A5560]">
                OAuth2/OIDC role-based access separating District Rapid Response Teams, State Epidemiologists, and public viewers, moving analyst notes and brief approvals out of browser localStorage into an immutable server audit log.
              </p>
            </div>
          </div>

          <div className="rounded border border-[#DDD8CE] bg-[#EFECE6]/60 p-3.5 text-xs text-[#4A5560]">
            <strong className="text-[#1C242B]">Target Endpoints Mapped to Existing Service Layer:</strong>{' '}
            <span className="font-mono text-[11px]">GET /api/v1/outbreaks</span> ·{' '}
            <span className="font-mono text-[11px]">GET /api/v1/weeks/summaries</span> ·{' '}
            <span className="font-mono text-[11px]">GET /api/v1/audit/completeness</span> ·{' '}
            <span className="font-mono text-[11px]">POST /api/v1/outbreaks/:id/dispositions</span> ·{' '}
            <span className="font-mono text-[11px]">GET /api/v1/geo/boundaries</span>
          </div>
        </section>
      )}
    </div>
  );
}

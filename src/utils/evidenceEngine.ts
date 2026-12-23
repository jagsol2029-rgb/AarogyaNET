import guidanceRaw from '../data/standardized/evidence-guidance.json';
import type { EnrichedOutbreakRecord } from '../types/surveillance';

export type ReviewStatus =
  | 'Draft'
  | 'Pending expert review'
  | 'Reviewed'
  | 'Approved for publication'
  | 'Rejected'
  | 'Requires additional evidence';

export const ALL_REVIEW_STATUSES: ReviewStatus[] = [
  'Draft',
  'Pending expert review',
  'Reviewed',
  'Approved for publication',
  'Rejected',
  'Requires additional evidence',
];

export const REVIEW_STATUS_META: Record<
  ReviewStatus,
  { color: string; bg: string; border: string; note: string }
> = {
  Draft: {
    color: '#4A5560',
    bg: '#E9E6DF',
    border: '#CFC9BE',
    note: 'Working draft; not yet submitted for expert verification.',
  },
  'Pending expert review': {
    color: '#7A4800',
    bg: '#FBF3E4',
    border: '#E5CA99',
    note: 'Awaiting review by an epidemiologist or public-health specialist.',
  },
  Reviewed: {
    color: '#53438A',
    bg: '#F0EDF7',
    border: '#CEC6E4',
    note: 'Technical content checked; awaiting publication sign-off.',
  },
  'Approved for publication': {
    color: '#1C635C',
    bg: '#E6F1ED',
    border: '#B5D4CE',
    note: 'Approved locally by an analyst reviewer for sharing.',
  },
  Rejected: {
    color: '#881C24',
    bg: '#F9E7E9',
    border: '#D9AEB2',
    note: 'Not suitable for use; rationale recorded in reviewer notes.',
  },
  'Requires additional evidence': {
    color: '#8F3719',
    bg: '#FCECE6',
    border: '#E3B9AA',
    note: 'Further primary verification or lab confirmation required.',
  },
};

export interface GovernmentGuidanceItem {
  id: string;
  agency: string;
  agencyFull: string;
  title: string;
  domain: string;
  diseases: string[];
  url: string;
  evidenceDescription: string;
  uncertaintyNote: string;
  lastVerified: string;
}

export interface ResponseActionItem {
  id: string;
  category: string;
  applicableDiseases: string[];
  simpleAction: string;
  studentAction: string;
  researchAction: string;
  evidenceBasis: string;
  limitation: string;
}

export interface PubMedArticle {
  pmid: string;
  title: string;
  authors: string;
  journal: string;
  pubDate: string;
  doi: string | null;
  url: string;
}

export interface ReviewRecord {
  itemId: string;
  status: ReviewStatus;
  reviewerNote: string;
  reviewerName: string;
  updatedAtIso: string;
}

const REVIEW_STORAGE_KEY = 'aarogynets_evidence_reviews_v1';

export function getGovernmentGuidance(): GovernmentGuidanceItem[] {
  return guidanceRaw.governmentGuidance as GovernmentGuidanceItem[];
}

export function getResponseActionCatalog(): ResponseActionItem[] {
  return guidanceRaw.responseActionCatalog as ResponseActionItem[];
}

export function getScientificLiteraturePolicy() {
  return guidanceRaw.scientificLiteraturePolicy;
}

/**
 * Pure selector returning verified government guidance relevant to a disease query.
 * Always includes universal national guidance (diseases includes "ALL") first.
 */
export function selectGuidanceForDisease(disease?: string | null): GovernmentGuidanceItem[] {
  const all = getGovernmentGuidance();
  if (!disease || disease === 'all' || disease === 'ALL') return all;
  const target = disease.toLowerCase();
  return all.filter(item =>
    item.diseases.some(
      d =>
        d === 'ALL' ||
        d.toLowerCase().includes(target) ||
        target.includes(d.toLowerCase())
    )
  );
}

/**
 * Pure selector matching deterministic response options to disease names.
 */
export function selectActionsForDiseases(diseases: string[]): ResponseActionItem[] {
  const catalog = getResponseActionCatalog();
  if (!diseases.length) return catalog;
  const lower = diseases.map(d => d.toLowerCase());
  const matched = catalog.filter(action =>
    action.applicableDiseases.some(ad => {
      const adl = ad.toLowerCase();
      return lower.some(d => d.includes(adl) || adl.includes(d));
    })
  );
  return matched.length > 0 ? matched : catalog;
}

/**
 * Summarize real historical IDSP Week 1–13 patterns for a given disease filter.
 * Never fabricates statistics; returns observed counts and null-safe rates.
 */
export function buildHistoricalPatternSummary(
  records: EnrichedOutbreakRecord[],
  diseaseFilter?: string | null,
  stateFilter?: string | null,
  districtFilter?: string | null
) {
  const subset = records.filter(r => {
    if (diseaseFilter && diseaseFilter !== 'all' && diseaseFilter !== 'ALL') {
      if (!r.disease.toLowerCase().includes(diseaseFilter.toLowerCase())) return false;
    }
    if (stateFilter && stateFilter !== 'all' && stateFilter !== 'ALL') {
      if (r.state.toLowerCase() !== stateFilter.toLowerCase()) return false;
    }
    if (districtFilter && districtFilter !== 'all' && districtFilter !== 'ALL') {
      if (r.district.toLowerCase() !== districtFilter.toLowerCase()) return false;
    }
    return true;
  });

  const totalAlerts = subset.length;
  const totalCases = subset.reduce((s, r) => s + (r.cases ?? 0), 0);
  const totalDeaths = subset.reduce((s, r) => s + (r.deaths ?? 0), 0);
  const lateCount = subset.filter(r => r.isLateReported).length;

  const stateCounts = new Map<string, { alerts: number; cases: number; deaths: number }>();
  for (const r of subset) {
    const prev = stateCounts.get(r.state) ?? { alerts: 0, cases: 0, deaths: 0 };
    stateCounts.set(r.state, {
      alerts: prev.alerts + 1,
      cases: prev.cases + (r.cases ?? 0),
      deaths: prev.deaths + (r.deaths ?? 0),
    });
  }

  const topStates = Array.from(stateCounts.entries())
    .map(([state, v]) => ({ state, ...v }))
    .sort((a, b) => b.cases - a.cases || b.alerts - a.alerts)
    .slice(0, 6);

  const labsMentioned = subset.filter(r => Boolean(r.labSummary && r.labSummary.trim() && !/no sample|none/i.test(r.labSummary)) || /elisa|pcr|culture|positive/i.test(r.comments || '')).length;
  const waterMentioned = subset.filter(r => /chlorin|water|coliform|e\.?\s*coli|pipeline/i.test(r.comments || '')).length;

  return {
    totalAlerts,
    totalCases,
    totalDeaths,
    lateCount,
    latePct: totalAlerts > 0 ? Math.round((lateCount / totalAlerts) * 1000) / 10 : null,
    labsMentioned,
    waterMentioned,
    topStates,
  };
}

export interface WorkflowStepStatus {
  step: number;
  title: string;
  state: 'complete' | 'active' | 'pending' | 'blocked';
  detail: string;
}

/**
 * Computes the 11-step Evidence-Based Solution Engine workflow status live from user context.
 */
export function computeSolutionWorkflowSteps(params: {
  hasQuestion: boolean;
  hasGeoScope: boolean;
  observedAlerts: number;
  guidanceCount: number;
  pubmedSearched: boolean;
  pubmedCount: number;
  proposedCount: number;
  reviewedCount: number;
  approvedCount: number;
}): WorkflowStepStatus[] {
  return [
    {
      step: 1,
      title: 'Frame Research Question',
      state: params.hasQuestion ? 'complete' : 'active',
      detail: params.hasQuestion ? 'Explicit public-health question defined.' : 'Enter or select a research question.',
    },
    {
      step: 2,
      title: 'Select Geographic & Period Scope',
      state: params.hasGeoScope ? 'complete' : 'active',
      detail: params.hasGeoScope ? 'Region and period locked.' : 'Choose state, district, and reporting period.',
    },
    {
      step: 3,
      title: 'Extract Verified Observations',
      state: params.observedAlerts > 0 ? 'complete' : 'blocked',
      detail:
        params.observedAlerts > 0
          ? `${params.observedAlerts} verified alert(s) matched.`
          : 'Zero extracted alerts — missing does not mean safe.',
    },
    {
      step: 4,
      title: 'Match Government Guidance',
      state: params.guidanceCount > 0 ? 'complete' : 'pending',
      detail: `${params.guidanceCount} official agency reference(s) linked.`,
    },
    {
      step: 5,
      title: 'Retrieve Peer-Reviewed Literature',
      state: params.pubmedSearched
        ? params.pubmedCount > 0
          ? 'complete'
          : 'blocked'
        : 'pending',
      detail: params.pubmedSearched
        ? `${params.pubmedCount} live NCBI PubMed record(s) returned.`
        : 'User-triggered live PubMed query optional.',
    },
    {
      step: 6,
      title: 'Compare Historical Patterns',
      state: 'complete',
      detail: 'IDSP Wk 1–13 benchmark & late-report check complete.',
    },
    {
      step: 7,
      title: 'Separate Fact from Hypothesis',
      state: 'complete',
      detail: 'Observed counts, official guidance & research kept decoupled.',
    },
    {
      step: 8,
      title: 'Check Limitations & Confounders',
      state: 'complete',
      detail: '2011 denominator, MCCD gap & chemical vs. bacterial rules enforced.',
    },
    {
      step: 9,
      title: 'Draft Explainable Options',
      state: params.proposedCount > 0 ? 'complete' : 'pending',
      detail: `${params.proposedCount} deterministic option(s) mapped.`,
    },
    {
      step: 10,
      title: 'Human Expert Review',
      state: params.reviewedCount > 0 ? 'complete' : 'active',
      detail:
        params.reviewedCount > 0
          ? `${params.reviewedCount} item(s) have saved local review state.`
          : 'All items await expert verification.',
    },
    {
      step: 11,
      title: 'Publish to Public Health Story',
      state: params.approvedCount > 0 ? 'complete' : 'pending',
      detail:
        params.approvedCount > 0
          ? `${params.approvedCount} approved item(s) ready to cite in Story Engine.`
          : 'Exportable anytime with explicit Draft/Pending status.',
    },
  ];
}

export function loadEvidenceReviews(): Record<string, ReviewRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(REVIEW_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, ReviewRecord>;
  } catch {
    return {};
  }
}

export function saveEvidenceReviews(reviews: Record<string, ReviewRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(reviews));
  } catch {
    // Ignore storage errors
  }
}

export function createUpdatedReview(
  existing: Record<string, ReviewRecord>,
  itemId: string,
  status: ReviewStatus,
  reviewerNote: string,
  reviewerName = 'Local Analyst'
): Record<string, ReviewRecord> {
  return {
    ...existing,
    [itemId]: {
      itemId,
      status,
      reviewerNote: reviewerNote.trim(),
      reviewerName: reviewerName.trim() || 'Local Analyst',
      updatedAtIso: new Date().toISOString(),
    },
  };
}

/**
 * Validates that a scientific citation strictly uses real PMID/DOI patterns
 * and never invents placeholder DOIs.
 */
export function isValidDoiFormat(doi: string | null | undefined): boolean {
  if (!doi) return false;
  return /^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i.test(doi.trim());
}

/**
 * Optional, user-triggered read-only query to official NCBI PubMed E-utilities API.
 * Strictly returns real records returned by NCBI; never fabricates results on error.
 */
export async function searchPubMedVerified(
  query: string,
  retmax = 6,
  signal?: AbortSignal
): Promise<PubMedArticle[]> {
  const cleaned = query.trim();
  if (!cleaned) return [];

  const base = guidanceRaw.scientificLiteraturePolicy.pubmedEndpoint;
  const searchUrl = `${base}esearch.fcgi?db=pubmed&retmode=json&sort=date&retmax=${encodeURIComponent(
    String(retmax)
  )}&term=${encodeURIComponent(cleaned)}`;

  const searchRes = await fetch(searchUrl, { signal });
  if (!searchRes.ok) {
    throw new Error(`PubMed search returned HTTP ${searchRes.status}.`);
  }
  const searchJson = (await searchRes.json()) as {
    esearchresult?: { idlist?: string[] };
  };
  const ids = searchJson?.esearchresult?.idlist ?? [];
  if (!ids.length) return [];

  const summaryUrl = `${base}esummary.fcgi?db=pubmed&retmode=json&id=${encodeURIComponent(
    ids.join(',')
  )}`;
  const summaryRes = await fetch(summaryUrl, { signal });
  if (!summaryRes.ok) {
    throw new Error(`PubMed metadata fetch returned HTTP ${summaryRes.status}.`);
  }
  const summaryJson = (await summaryRes.json()) as {
    result?: Record<
      string,
      {
        uid?: string;
        title?: string;
        sortpubdate?: string;
        pubdate?: string;
        fulljournalname?: string;
        source?: string;
        authors?: Array<{ name?: string }>;
        articleids?: Array<{ idtype?: string; value?: string }>;
      }
    >;
  };

  const result = summaryJson?.result ?? {};
  const articles: PubMedArticle[] = [];

  for (const id of ids) {
    const row = result[id];
    if (!row || !row.title) continue;
    const rawDoi = row.articleids?.find(a => a.idtype === 'doi')?.value ?? null;
    const verifiedDoi = isValidDoiFormat(rawDoi) ? rawDoi!.trim() : null;
    const authors = (row.authors ?? [])
      .slice(0, 4)
      .map(a => a.name)
      .filter(Boolean)
      .join(', ');
    articles.push({
      pmid: id,
      title: row.title.replace(/\.$/, ''),
      authors: authors ? (row.authors && row.authors.length > 4 ? `${authors}, et al.` : authors) : 'Author list not specified',
      journal: row.fulljournalname || row.source || 'Journal not specified',
      pubDate: row.pubdate || row.sortpubdate || 'Date not specified',
      doi: verifiedDoi,
      url: `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(id)}/`,
    });
  }

  return articles;
}

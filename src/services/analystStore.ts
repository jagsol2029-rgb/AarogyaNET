import type {
  ActivityEvent,
  AnalystDisposition,
  AnalystStoreState,
  TriageFilters,
} from '../types/surveillance';

const STORAGE_KEY = 'aarogynets_analyst_state_v1';

export const DEFAULT_FILTERS: TriageFilters = {
  search: '',
  week: 'all',
  state: 'all',
  district: 'all',
  disease: 'all',
  status: 'all',
  severity: 'all',
  reportingMode: 'all',
  disposition: 'all',
};

const INITIAL_STATE: AnalystStoreState = {
  version: 1,
  records: {},
  savedFilters: [
    {
      id: 'preset-critical',
      name: 'Critical & fatal signals',
      filters: { ...DEFAULT_FILTERS, severity: 'critical' },
      createdAtIso: '2026-02-22T09:00:00+05:30',
    },
    {
      id: 'preset-late',
      name: 'Late-reported records',
      filters: { ...DEFAULT_FILTERS, reportingMode: 'late' },
      createdAtIso: '2026-02-22T09:00:00+05:30',
    },
  ],
  recentlyViewed: [],
  activityLog: [],
  onboardingDismissed: false,
  lastReadActivityAtIso: null,
};

export function loadAnalystState(): AnalystStoreState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<AnalystStoreState>;
    if (!parsed || parsed.version !== 1) return INITIAL_STATE;
    return {
      ...INITIAL_STATE,
      ...parsed,
      records: parsed.records ?? {},
      savedFilters: parsed.savedFilters ?? INITIAL_STATE.savedFilters,
      recentlyViewed: parsed.recentlyViewed ?? [],
      activityLog: parsed.activityLog ?? [],
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function saveAnalystState(state: AnalystStoreState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function withDisposition(
  state: AnalystStoreState,
  outbreakId: string,
  disposition: AnalystDisposition,
  rationale?: string
): AnalystStoreState {
  const now = new Date().toISOString();
  const existing = state.records[outbreakId] ?? {
    disposition: 'unreviewed' as AnalystDisposition,
    updatedAtIso: now,
    notes: [],
  };
  const labelMap: Record<AnalystDisposition, string> = {
    unreviewed: 'Reset to unreviewed',
    acknowledged: `Acknowledged ${outbreakId} for analyst review`,
    escalated: `Escalated ${outbreakId} for supervisory verification`,
    false_positive: `Marked ${outbreakId} as false positive`,
  };
  const event: ActivityEvent = {
    id: uid('act'),
    type:
      disposition === 'escalated'
        ? 'escalate'
        : disposition === 'false_positive'
          ? 'false_positive'
          : 'acknowledge',
    outbreakId,
    summary: rationale ? `${labelMap[disposition]} — "${rationale.slice(0, 70)}"` : labelMap[disposition],
    timestampIso: now,
  };
  return {
    ...state,
    records: {
      ...state.records,
      [outbreakId]: {
        ...existing,
        disposition,
        rationale: rationale ?? existing.rationale,
        updatedAtIso: now,
      },
    },
    activityLog: [event, ...state.activityLog].slice(0, 50),
  };
}

export function withNote(
  state: AnalystStoreState,
  outbreakId: string,
  text: string,
  authorLabel = 'Local Analyst'
): AnalystStoreState {
  const now = new Date().toISOString();
  const existing = state.records[outbreakId] ?? {
    disposition: 'unreviewed' as AnalystDisposition,
    updatedAtIso: now,
    notes: [],
  };
  const note = {
    id: uid('note'),
    outbreakId,
    text: text.trim(),
    authorLabel,
    createdAtIso: now,
  };
  const event: ActivityEvent = {
    id: uid('act'),
    type: 'note',
    outbreakId,
    summary: `Added note to ${outbreakId}`,
    timestampIso: now,
  };
  return {
    ...state,
    records: {
      ...state.records,
      [outbreakId]: {
        ...existing,
        updatedAtIso: now,
        notes: [note, ...existing.notes],
      },
    },
    activityLog: [event, ...state.activityLog].slice(0, 50),
  };
}

export function withRecentView(state: AnalystStoreState, outbreakId: string): AnalystStoreState {
  const deduped = [outbreakId, ...state.recentlyViewed.filter(id => id !== outbreakId)].slice(0, 8);
  return { ...state, recentlyViewed: deduped };
}

export function withSavedFilter(
  state: AnalystStoreState,
  name: string,
  filters: TriageFilters
): AnalystStoreState {
  const now = new Date().toISOString();
  const preset = {
    id: uid('preset'),
    name: name.trim(),
    filters: { ...filters },
    createdAtIso: now,
  };
  const event: ActivityEvent = {
    id: uid('act'),
    type: 'filter_saved',
    summary: `Saved filter view "${preset.name}"`,
    timestampIso: now,
  };
  return {
    ...state,
    savedFilters: [preset, ...state.savedFilters].slice(0, 12),
    activityLog: [event, ...state.activityLog].slice(0, 50),
  };
}

export function withoutSavedFilter(state: AnalystStoreState, id: string): AnalystStoreState {
  return {
    ...state,
    savedFilters: state.savedFilters.filter(p => p.id !== id),
  };
}

export function withExportLogged(state: AnalystStoreState, summary: string, outbreakId?: string): AnalystStoreState {
  const now = new Date().toISOString();
  const event: ActivityEvent = {
    id: uid('act'),
    type: 'export',
    outbreakId,
    summary,
    timestampIso: now,
  };
  return {
    ...state,
    activityLog: [event, ...state.activityLog].slice(0, 50),
  };
}

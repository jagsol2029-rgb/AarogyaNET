import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  loadAnalystState,
  saveAnalystState,
  withDisposition,
  withExportLogged,
  withNote,
  withRecentView,
  withSavedFilter,
  withoutSavedFilter,
} from '../services/analystStore';
import type {
  AnalystDisposition,
  AnalystStoreState,
  TriageFilters,
} from '../types/surveillance';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface AnalystContextValue {
  state: AnalystStoreState;
  setDisposition: (outbreakId: string, disposition: AnalystDisposition, rationale?: string) => void;
  addNote: (outbreakId: string, text: string) => void;
  recordView: (outbreakId: string) => void;
  saveFilterPreset: (name: string, filters: TriageFilters) => void;
  deleteFilterPreset: (id: string) => void;
  logExport: (summary: string, outbreakId?: string) => void;
  dismissOnboarding: () => void;
  markActivitiesRead: () => void;
  unreadActivityCount: number;
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
}

const AnalystContext = createContext<AnalystContextValue | null>(null);

export function AnalystProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AnalystStoreState>(() => loadAnalystState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    saveAnalystState(state);
  }, [state]);

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts(prev => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3600);
  }, []);

  const setDisposition = useCallback(
    (outbreakId: string, disposition: AnalystDisposition, rationale?: string) => {
      setState(prev => withDisposition(prev, outbreakId, disposition, rationale));
      const msg =
        disposition === 'acknowledged'
          ? `Acknowledged ${outbreakId} (official status unchanged).`
          : disposition === 'escalated'
            ? `Escalated ${outbreakId} for supervisory verification.`
            : disposition === 'false_positive'
              ? `Marked ${outbreakId} as false positive with rationale.`
              : `Updated analyst review state for ${outbreakId}.`;
      pushToast(msg, 'success');
    },
    [pushToast]
  );

  const addNote = useCallback(
    (outbreakId: string, text: string) => {
      if (!text.trim()) return;
      setState(prev => withNote(prev, outbreakId, text));
      pushToast(`Analyst note saved for ${outbreakId}.`, 'success');
    },
    [pushToast]
  );

  const recordView = useCallback((outbreakId: string) => {
    setState(prev => withRecentView(prev, outbreakId));
  }, []);

  const saveFilterPreset = useCallback(
    (name: string, filters: TriageFilters) => {
      if (!name.trim()) return;
      setState(prev => withSavedFilter(prev, name, filters));
      pushToast(`Saved filter "${name.trim()}".`, 'success');
    },
    [pushToast]
  );

  const deleteFilterPreset = useCallback(
    (id: string) => {
      setState(prev => withoutSavedFilter(prev, id));
      pushToast('Removed saved filter preset.', 'info');
    },
    [pushToast]
  );

  const logExport = useCallback(
    (summary: string, outbreakId?: string) => {
      setState(prev => withExportLogged(prev, summary, outbreakId));
      pushToast(summary, 'success');
    },
    [pushToast]
  );

  const dismissOnboarding = useCallback(() => {
    setState(prev => ({ ...prev, onboardingDismissed: true }));
  }, []);

  const markActivitiesRead = useCallback(() => {
    setState(prev => ({ ...prev, lastReadActivityAtIso: new Date().toISOString() }));
  }, []);

  const unreadActivityCount = state.activityLog.filter(ev => {
    if (!state.lastReadActivityAtIso) return true;
    return ev.timestampIso > state.lastReadActivityAtIso;
  }).length;

  return (
    <AnalystContext.Provider
      value={{
        state,
        setDisposition,
        addNote,
        recordView,
        saveFilterPreset,
        deleteFilterPreset,
        logExport,
        dismissOnboarding,
        markActivitiesRead,
        unreadActivityCount,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AnalystContext.Provider>
  );
}

export function useAnalystState(): AnalystContextValue {
  const ctx = useContext(AnalystContext);
  if (!ctx) throw new Error('useAnalystState must be used inside AnalystProvider');
  return ctx;
}

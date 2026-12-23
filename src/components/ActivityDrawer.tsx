import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Clock, History } from 'lucide-react';
import { useAnalystState } from '../hooks/useAnalystState';
import { getOutbreakById } from '../services/surveillanceApi';
import { formatTimestampIST } from '../utils/format';

export function ActivityDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, markActivitiesRead } = useAnalystState();
  const navigate = useNavigate();

  useEffect(() => {
    if (open) {
      markActivitiesRead();
    }
  }, [open, markActivitiesRead]);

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
      className="fixed inset-0 z-[1200] flex justify-end bg-[#1C242B]/30"
      role="dialog"
      aria-modal="true"
      aria-label="Analyst activity and recently viewed briefs"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l border-[#DDD8CE] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#DDD8CE] bg-[#EFECE6] px-5 py-4">
          <h2 className="font-serif text-lg font-bold text-[#1C242B]">Activity & Recent Views</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close activity drawer"
            className="rounded p-1.5 text-[#4A5560] hover:bg-[#DDD8CE]/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#DDD8CE]">
          <section className="p-5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#4A5560]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Recently Viewed Investigations
            </h3>
            {state.recentlyViewed.length === 0 ? (
              <p className="mt-2 text-xs text-[#4A5560]">
                Open any outbreak brief to keep a quick reference list here.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {state.recentlyViewed.map(id => {
                  const rec = getOutbreakById(id);
                  if (!rec) return null;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => {
                          navigate(`/investigation/${encodeURIComponent(id)}`);
                          onClose();
                        }}
                        className="w-full rounded border border-[#DDD8CE] bg-[#F7F6F2] px-3 py-2 text-left transition-colors hover:border-[#1E4D6B] hover:bg-[#E6EFF4]/50"
                      >
                        <div className="font-mono text-[11px] font-medium text-[#1E4D6B]">{rec.id}</div>
                        <div className="truncate text-xs font-medium text-[#1C242B]">
                          {rec.disease} · {rec.district}, {rec.state}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="p-5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#4A5560]">
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Analyst Activity Log (Local Browser Only)
            </h3>
            {state.activityLog.length === 0 ? (
              <p className="mt-2 text-xs text-[#4A5560]">
                Actions such as acknowledging records, saving filter presets, adding notes, or exporting briefs appear here.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {state.activityLog.map(ev => (
                  <li key={ev.id} className="border-b border-[#DDD8CE] pb-2 text-xs last:border-b-0">
                    <div className="text-[#1C242B]">{ev.summary}</div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#4A5560]">
                      <span className="font-mono">{formatTimestampIST(ev.timestampIso)}</span>
                      {ev.outbreakId && (
                        <button
                          type="button"
                          onClick={() => {
                            navigate(`/investigation/${encodeURIComponent(ev.outbreakId!)}`);
                            onClose();
                          }}
                          className="font-medium text-[#1E4D6B] hover:underline"
                        >
                          Open
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

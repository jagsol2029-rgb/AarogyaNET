import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'brand' | 'critical' | 'watchlist';
  requireRationale?: boolean;
  rationaleLabel?: string;
  rationalePlaceholder?: string;
  onConfirm: (rationale?: string) => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = 'brand',
  requireRationale = false,
  rationaleLabel = 'Rationale',
  rationalePlaceholder = 'Document evidence or reasoning for this analyst action...',
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [rationale, setRationale] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setRationale('');
      setError('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const btnBg =
    tone === 'critical'
      ? 'bg-[#881C24] hover:bg-[#6E151C]'
      : tone === 'watchlist'
        ? 'bg-[#8A5300] hover:bg-[#6D4100]'
        : 'bg-[#1E4D6B] hover:bg-[#14354A]';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (requireRationale && rationale.trim().length < 8) {
      setError('Please enter a rationale of at least 8 characters.');
      return;
    }
    onConfirm(rationale.trim() || undefined);
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#1C242B]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md rounded border border-[#DDD8CE] bg-white p-6 shadow-lg"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="confirm-dialog-title" className="font-serif text-lg font-bold text-[#1C242B]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="rounded p-1 text-[#4A5560] hover:bg-[#EFECE6] hover:text-[#1C242B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-[#4A5560]">{description}</p>

        {requireRationale && (
          <div className="mt-4">
            <label htmlFor="confirm-rationale" className="block text-xs font-semibold text-[#1C242B]">
              {rationaleLabel} <span className="text-[#881C24]">*</span>
            </label>
            <textarea
              id="confirm-rationale"
              rows={3}
              value={rationale}
              onChange={e => {
                setRationale(e.target.value);
                if (error) setError('');
              }}
              placeholder={rationalePlaceholder}
              className="mt-1.5 w-full rounded border border-[#6E7780] bg-white px-3 py-2 text-sm text-[#1C242B] placeholder:text-[#6E7780] focus:border-[#1E4D6B]"
            />
            {error && (
              <p className="mt-1 text-xs font-medium text-[#881C24]" role="alert">
                {error}
              </p>
            )}
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-3 border-t border-[#DDD8CE] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded border border-[#6E7780] bg-white px-4 py-2 text-xs font-semibold text-[#1C242B] transition-colors hover:bg-[#EFECE6]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className={`whitespace-nowrap rounded px-4 py-2 text-xs font-semibold text-white transition-colors ${btnBg}`}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

import { useId, useState, type ReactNode } from 'react';
import { HelpCircle } from 'lucide-react';

interface TooltipProps {
  term: string;
  definition: string;
  children?: ReactNode;
}

export function GlossaryTooltip({ term, definition, children }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <span
      className="relative inline-flex items-center gap-1 align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      {children}
      <button
        type="button"
        aria-label={`Explain ${term}`}
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={e => {
          e.stopPropagation();
          setOpen(v => !v);
        }}
        className="inline-flex h-4 w-4 items-center justify-center rounded text-[#4A5560] transition-colors hover:text-[#1E4D6B]"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded border border-[#6E7780] bg-white p-2.5 text-left text-xs font-normal leading-relaxed text-[#1C242B] shadow-md"
        >
          <span className="block font-semibold text-[#1E4D6B]">{term}</span>
          <span className="mt-0.5 block text-[#4A5560]">{definition}</span>
        </span>
      )}
    </span>
  );
}

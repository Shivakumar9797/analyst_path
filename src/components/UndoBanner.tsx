import { Undo2, X } from 'lucide-react';

interface UndoBannerProps {
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
}

export function UndoBanner({ message, onUndo, onDismiss }: UndoBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-auto sm:max-w-md z-50 flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-900 text-slate-50 dark:bg-slate-100 dark:text-slate-900 shadow-lg border border-slate-700 dark:border-slate-300"
    >
      <span className="text-sm font-medium truncate">{message}</span>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-700 dark:hover:bg-teal-600 transition-colors whitespace-nowrap"
        >
          <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
          Undo
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-white dark:text-slate-600 dark:hover:text-slate-950"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

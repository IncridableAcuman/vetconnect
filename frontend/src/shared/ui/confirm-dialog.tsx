import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from './button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Minimal accessible confirmation dialog (no extra dependency). Escape cancels,
 * the backdrop is inert while a destructive action is pending, and the primary
 * action shows a loading state so it cannot be double-submitted.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Tasdiqlash',
  cancelLabel = 'Bekor qilish',
  destructive = false,
  pending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, pending, onCancel]);

  if (!open) return null;

  return (
    <div className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        className="animate-dialog-in w-full max-w-md rounded-2xl border border-line bg-white p-5 shadow-xl"
      >
        <h2 id="confirm-dialog-title" className="text-lg font-bold text-ink">{title}</h2>
        <p id="confirm-dialog-description" className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>{cancelLabel}</Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className={destructive ? 'bg-danger text-white hover:bg-danger/90' : undefined}
          >
            {pending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Bajarilmoqda…</> : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

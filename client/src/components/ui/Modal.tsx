import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Button } from './Button';

type ModalProps = {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  confirmLabel?: string;
  onConfirm?: () => void;
  danger?: boolean;
  /** When false, only title + children render (use for forms with their own actions). */
  showActions?: boolean;
  panelClassName?: string;
};

export function Modal({
  open,
  title,
  children,
  onClose,
  confirmLabel,
  onConfirm,
  danger = false,
  showActions = true,
  panelClassName,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div
        className={
          panelClassName ||
          'w-full max-w-lg rounded-xl bg-white p-5 shadow-xl'
        }
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="modal-title" className="text-xl text-[var(--color-ink)]">
          {title}
        </h2>
        <div className="mt-3 text-sm text-[var(--color-muted)]">{children}</div>
        {showActions ? (
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            {onConfirm && confirmLabel ? (
              <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
                {confirmLabel}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

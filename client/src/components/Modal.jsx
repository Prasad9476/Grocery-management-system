import { useEffect, useRef, useCallback } from 'react';

export const Modal = ({ title, open, onClose, children, onSubmit, submitLabel = 'Save Changes', size = 'md' }) => {
  const dialogRef = useRef(null);
  const busyRef = useRef(false);

  const handleSubmit = useCallback(() => {
    if (busyRef.current) return;
    busyRef.current = true;
    try { onSubmit?.(); } finally { busyRef.current = false; }
  }, [onSubmit]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open) { busyRef.current = false; dialogRef.current?.focus(); }
  }, [open]);

  if (!open) return null;

  const sizes = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl'
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="presentation"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`w-full ${sizes[size]} rounded-[32px] border border-white/10 bg-slate-950/98 p-6 shadow-glow max-h-[90vh] overflow-y-auto outline-none`}
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 id="modal-title" className="text-xl font-semibold text-slate-100">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-slate-400 hover:bg-slate-900 hover:text-slate-100 transition-colors"
          >
            ✕
          </button>
        </div>
        <div className="mb-5">{children}</div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-2xl border border-slate-700 px-5 py-2 text-sm text-slate-200 hover:bg-slate-900 transition-colors"
          >
            Cancel
          </button>
          <button
            id="modal-submit-btn"
            type="button"
            onClick={handleSubmit}
            className="rounded-2xl bg-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 hover:bg-sky-400 transition-colors"
          >
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ConfirmModal = ({ open, onClose, onConfirm, title = 'Are you sure?', message, confirmLabel = 'Delete', variant = 'danger' }) => {
  const dialogRef = useRef(null);
  const busyRef = useRef(false);

  const handleConfirm = useCallback(() => {
    if (busyRef.current) return;
    busyRef.current = true;
    try { onConfirm?.(); } finally { busyRef.current = false; }
  }, [onConfirm]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open) { busyRef.current = false; dialogRef.current?.focus(); }
  }, [open]);

  if (!open) return null;

  const variants = {
    danger: { btn: 'bg-rose-500 hover:bg-rose-400 shadow-rose-500/20' },
    warning: { btn: 'bg-amber-500 hover:bg-amber-400 shadow-amber-500/20 text-slate-950' },
  };
  const v = variants[variant] || variants.danger;

  return (
    <div
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="presentation"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-msg"
        className="w-full max-w-md rounded-[32px] border border-white/10 bg-slate-950/98 p-6 shadow-glow outline-none"
      >
        <h2 id="confirm-title" className="text-lg font-semibold text-slate-100 mb-2">{title}</h2>
        {message && <p id="confirm-msg" className="text-sm text-slate-400 mb-6">{message}</p>}
        <div className="flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-2xl border border-slate-700 px-5 py-2 text-sm text-slate-200 hover:bg-slate-900 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className={`rounded-2xl px-5 py-2 text-sm font-semibold text-white shadow-lg transition-colors ${v.btn}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

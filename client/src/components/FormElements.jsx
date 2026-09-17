import { useId } from 'react';

const Spinner = () => (
  <svg className="animate-spin inline-block h-4 w-4" viewBox="0 0 24 24" fill="none">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
  </svg>
);

export const Button = ({ children, variant = 'primary', size = 'md', loading = false, ...props }) => {
  const variants = {
    primary: 'bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-lg shadow-sky-500/20',
    secondary: 'bg-slate-800 hover:bg-slate-700 text-slate-100 shadow-sm shadow-slate-950/20',
    danger: 'bg-rose-500 hover:bg-rose-400 text-white shadow-lg shadow-rose-500/20',
    success: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20',
    outline: 'border border-sky-500 text-sky-400 hover:bg-sky-500/10',
    ghost: 'text-slate-400 hover:bg-slate-900 hover:text-white'
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2',
    lg: 'px-6 py-3 text-lg'
  };

  return (
    <button
      className={`rounded-2xl font-semibold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2 ${variants[variant]} ${sizes[size]}`}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
};

export const FormInput = ({ label, type = 'text', error, id: idProp, ...props }) => {
  const autoId = useId();
  const id = idProp || autoId;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="mb-4">
      {label && <label htmlFor={id} className="block text-slate-200 font-semibold mb-1.5 text-sm">{label}</label>}
      <input
        id={id}
        type={type}
        aria-describedby={errorId}
        aria-invalid={!!error}
        className={`w-full rounded-2xl border bg-slate-900/80 px-4 py-2.5 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 transition-colors ${
          error ? 'border-rose-500' : 'border-slate-700 hover:border-slate-600'
        }`}
        {...props}
      />
      {error && <span id={errorId} className="text-rose-400 text-xs mt-1 block" role="alert">{error}</span>}
    </div>
  );
};

export const FormSelect = ({ label, error, children, id: idProp, ...props }) => {
  const autoId = useId();
  const id = idProp || autoId;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="mb-4">
      {label && <label htmlFor={id} className="block text-slate-200 font-semibold mb-1.5 text-sm">{label}</label>}
      <select
        id={id}
        aria-describedby={errorId}
        aria-invalid={!!error}
        className={`w-full rounded-2xl border bg-slate-900/80 px-4 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 transition-colors ${
          error ? 'border-rose-500' : 'border-slate-700 hover:border-slate-600'
        }`}
        {...props}
      >
        {children}
      </select>
      {error && <span id={errorId} className="text-rose-400 text-xs mt-1 block" role="alert">{error}</span>}
    </div>
  );
};

export const FormTextarea = ({ label, error, id: idProp, ...props }) => {
  const autoId = useId();
  const id = idProp || autoId;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="mb-4">
      {label && <label htmlFor={id} className="block text-slate-200 font-semibold mb-1.5 text-sm">{label}</label>}
      <textarea
        id={id}
        aria-describedby={errorId}
        aria-invalid={!!error}
        className={`w-full rounded-2xl border bg-slate-900/80 px-4 py-2.5 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 transition-colors resize-y ${
          error ? 'border-rose-500' : 'border-slate-700 hover:border-slate-600'
        }`}
        rows={3}
        {...props}
      />
      {error && <span id={errorId} className="text-rose-400 text-xs mt-1 block" role="alert">{error}</span>}
    </div>
  );
};

export const Badge = ({ children, variant = 'default' }) => {
  const variants = {
    default: 'bg-slate-800 text-slate-300',
    success: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/20',
    warning: 'bg-amber-500/15 text-amber-300 border border-amber-500/20',
    danger: 'bg-rose-500/15 text-rose-300 border border-rose-500/20',
    info: 'bg-sky-500/15 text-sky-300 border border-sky-500/20',
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${variants[variant]}`}>
      {children}
    </span>
  );
};

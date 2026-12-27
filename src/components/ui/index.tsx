import React from 'react';
import { UploadCloud, X } from 'lucide-react';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-white/70 bg-[#f7f9f5]/80 shadow-[0_6px_24px_rgba(30,36,43,0.05)] backdrop-blur-md sm:rounded-[20px] dark:rounded-2xl dark:border-white/10 dark:bg-slate-900/60 dark:shadow-[0_8px_30px_rgba(0,0,0,0.32)] dark:backdrop-blur-xl ${className}`}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary:
      'bg-[#1e242b] text-white hover:bg-[#2c343e] disabled:bg-[#1e242b]/50 border-transparent dark:bg-blue-600 dark:hover:bg-blue-700 dark:disabled:bg-blue-400',
    secondary:
      'bg-[#f7f9f5] text-[#1e242b] border-[#d7ddd0] hover:bg-[#eaeee6] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600 dark:hover:bg-slate-700',
    danger:
      'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-400 border-transparent',
    ghost:
      'bg-transparent text-[#4b5563] border-transparent hover:bg-[#e2e7dc]/70 dark:text-slate-300 dark:hover:bg-slate-800',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-base',
  };
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#5880da]/40 disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function ResultBadge({ result }: { result: string }) {
  const upper = result.toUpperCase();
  if (upper === 'PASS') {
    return (
      <span className="inline-flex items-center rounded-full bg-[#c9f17e] px-2.5 py-0.5 text-xs font-semibold text-[#1e242b] dark:bg-emerald-900/50 dark:text-emerald-300">
        PASS
      </span>
    );
  }
  if (upper === 'FAIL') {
    return (
      <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800 dark:bg-red-900/50 dark:text-red-300">
        FAIL
      </span>
    );
  }
  if (upper === 'ATKT') {
    return (
      <span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300">
        ATKT
      </span>
    );
  }
  if (upper === 'ABSENT' || upper === 'WITHDRAWN') {
    return (
      <span className="inline-flex items-center rounded-full bg-[#f5d64e] px-2.5 py-0.5 text-xs font-semibold text-[#1e242b] dark:bg-amber-900/50 dark:text-amber-300">
        {upper}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[#e2e7dc] px-2.5 py-0.5 text-xs font-semibold text-[#1e242b] dark:bg-slate-800 dark:text-slate-300">
      {result || '—'}
    </span>
  );
}

export function GroupBadge({ group }: { group: string }) {
  const isDS = group.trim().toLowerCase() === 'data science';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        isDS
          ? 'bg-[#5880da] text-white dark:bg-indigo-900/50 dark:text-indigo-300'
          : 'bg-[#bcdbfa] text-[#1e242b] dark:bg-sky-900/50 dark:text-sky-300'
      }`}
    >
      {group || '—'}
    </span>
  );
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="w-full">
      {label && (
        <div className="mb-1 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>{label}</span>
          <span className="font-semibold tabular-nums">{Math.round(pct)}%</span>
        </div>
      )}
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className="h-full rounded-full bg-blue-600 transition-all duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  onUploadClick,
}: {
  title: string;
  description: string;
  onUploadClick?: () => void;
}) {
  return (
    <Card className="mx-auto my-8 flex max-w-lg flex-col items-center justify-center p-10 text-center">
      <div className="mb-4 rounded-2xl bg-blue-50 p-4 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
        <UploadCloud className="h-10 w-10" />
      </div>
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{description}</p>
      {onUploadClick && (
        <Button variant="primary" className="mt-6" onClick={onUploadClick}>
          Upload Result File
        </Button>
      )}
    </Card>
  );
}

// Global LIFO stack so pressing Escape closes only the topmost open modal.
const modalCloseStack: Array<() => void> = [];
let escapeBound = false;

function handleGlobalModalEscape(e: KeyboardEvent) {
  if (e.key !== 'Escape') return;
  if (modalCloseStack.length === 0) return;
  e.preventDefault();
  e.stopPropagation();
  const top = modalCloseStack[modalCloseStack.length - 1];
  top?.();
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-4xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    if (!escapeBound) {
      window.addEventListener('keydown', handleGlobalModalEscape, true);
      escapeBound = true;
    }
    const handler = () => onCloseRef.current();
    modalCloseStack.push(handler);
    return () => {
      const idx = modalCloseStack.lastIndexOf(handler);
      if (idx !== -1) modalCloseStack.splice(idx, 1);
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1e242b]/35 p-0 backdrop-blur-md backdrop-saturate-150 sm:items-center sm:p-4 dark:bg-slate-950/65"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[92vh] w-full ${maxWidth} flex-col overflow-hidden rounded-t-[26px] border border-white/80 bg-gradient-to-br from-white/78 via-[#f7f9f5]/70 to-[#e6f0fb]/64 shadow-[0_24px_64px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl backdrop-saturate-150 sm:max-h-[88vh] sm:rounded-[26px] dark:rounded-t-2xl dark:border-white/15 dark:from-slate-900/75 dark:via-slate-900/65 dark:to-slate-800/68 dark:shadow-[0_28px_72px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.14)] sm:dark:rounded-2xl`}
      >
        <div className="flex items-start justify-between border-b border-white/60 bg-white/35 px-3.5 py-3 backdrop-blur-md sm:px-5 sm:py-4 dark:border-white/10 dark:bg-white/[0.04]">
          <div className="min-w-0 pr-2">
            <h3 className="truncate text-sm font-bold text-[#1e242b] sm:text-base dark:text-slate-100">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-[11px] font-medium text-[#5c6670] sm:text-xs dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 rounded-full p-1.5 text-[#5c6670] hover:bg-[#d7ddd0]/70 hover:text-[#1e242b] dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-auto p-3 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

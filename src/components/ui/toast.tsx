'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

interface ToastAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  action?: ToastAction;
}

export interface ToastContextValue {
  notify: (input: Omit<ToastItem, 'id'>) => void;
  toast: (input: Omit<ToastItem, 'id'>) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (input: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...input, id }]);
      setTimeout(() => dismiss(id), 4200);
    },
    [dismiss],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      notify,
      toast: notify,
      success: (title, description) => notify({ variant: 'success', title, description }),
      error: (title, description) => notify({ variant: 'error', title, description }),
      info: (title, description) => notify({ variant: 'info', title, description }),
    }),
    [notify],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-[90] flex w-full max-w-sm flex-col gap-2"
      >
        <AnimatePresence>
          {toasts.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-[var(--radius-md)] surface-glass-strong p-3.5 shadow-[var(--shadow-elevated)]',
                item.variant === 'error' && 'border-[var(--status-danger)]/45',
                item.variant === 'success' && 'border-[var(--accent-solid)]/45',
              )}
            >
              <span className="mt-0.5 shrink-0">
                {item.variant === 'success' && (
                  <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" />
                )}
                {item.variant === 'error' && (
                  <AlertCircle className="h-4 w-4 text-[var(--status-danger)]" />
                )}
                {item.variant === 'info' && (
                  <Info className="h-4 w-4 text-[var(--status-info)]" />
                )}
                {item.variant === 'warning' && (
                  <AlertCircle className="h-4 w-4 text-[var(--status-warning)]" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--text-primary)]">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">{item.description}</p>
                )}
                {item.action && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        item.action?.onClick?.();
                        dismiss(item.id);
                      }}
                      className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-teal)] hover:brightness-110 cursor-pointer"
                    >
                      {item.action.label}
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

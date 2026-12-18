"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";

export type ToastVariant = "success" | "error" | "info";

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** ms; errors default to longer. */
  duration?: number;
  /** Button inside the toast (e.g. "Undo"); the toast closes after the click. */
  action?: ToastAction;
}

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem extends Required<Pick<ToastOptions, "title" | "variant" | "duration">> {
  id: number;
  description?: string;
  action?: ToastAction;
}

type ToastFn = ((opts: ToastOptions) => number) & {
  success: (title: string, description?: string) => number;
  error: (title: string, description?: string) => number;
  info: (title: string, description?: string) => number;
  dismiss: (id: number) => void;
};

const ToastContext = React.createContext<ToastFn | null>(null);

const MAX_VISIBLE = 4;
let toastSeq = 0;
const DEFAULT_DURATION: Record<ToastVariant, number> = { success: 3500, info: 4000, error: 6000 };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const [mounted, setMounted] = React.useState(false);
  const { t } = useTranslation();

  React.useEffect(() => setMounted(true), []);

  const dismiss = React.useCallback((id: number) => {
    setToasts((list) => list.filter((x) => x.id !== id));
  }, []);

  const toast = React.useMemo<ToastFn>(() => {
    const push = (opts: ToastOptions) => {
      const id = ++toastSeq;
      const variant = opts.variant ?? "info";
      const item: ToastItem = {
        id,
        title: opts.title,
        description: opts.description,
        variant,
        duration: opts.duration ?? DEFAULT_DURATION[variant],
        action: opts.action,
      };
      setToasts((list) => [...list, item].slice(-MAX_VISIBLE));
      return id;
    };
    return Object.assign(push, {
      success: (title: string, description?: string) => push({ title, description, variant: "success" }),
      error: (title: string, description?: string) => push({ title, description, variant: "error" }),
      info: (title: string, description?: string) => push({ title, description, variant: "info" }),
      dismiss,
    });
  }, [dismiss]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {mounted &&
        createPortal(
          <section
            aria-label={t("toast.region")}
            className="pointer-events-none fixed bottom-4 right-4 z-[150] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
          >
            <AnimatePresence initial={false}>
              {toasts.map((item) => (
                <ToastCard key={item.id} item={item} onDismiss={() => dismiss(item.id)} closeLabel={t("common.close")} />
              ))}
            </AnimatePresence>
          </section>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

const icons: Record<ToastVariant, React.ElementType> = { success: CheckCircle2, error: XCircle, info: Info };
const iconTone: Record<ToastVariant, string> = {
  success: "text-success",
  error: "text-destructive",
  info: "text-primary",
};

function ToastCard({ item, onDismiss, closeLabel }: { item: ToastItem; onDismiss: () => void; closeLabel: string }) {
  const [paused, setPaused] = React.useState(false);
  const remaining = React.useRef(item.duration);
  const startedAt = React.useRef(0);

  React.useEffect(() => {
    if (paused) return;
    startedAt.current = Date.now();
    const timer = setTimeout(onDismiss, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt.current;
    };
  }, [paused, onDismiss]);

  const Icon = icons[item.variant];

  return (
    <motion.div
      layout
      role={item.variant === "error" ? "alert" : "status"}
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 24, transition: { duration: duration.fast } }}
      transition={{ duration: duration.slow, ease: ease.out }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="pointer-events-auto relative flex items-start gap-3 rounded-lg border border-border bg-popover p-3 pr-10 text-popover-foreground shadow-overlay"
    >
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", iconTone[item.variant])} aria-hidden />
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-medium leading-5">{item.title}</p>
        {item.description && <p className="text-[13px] leading-5 text-muted-foreground">{item.description}</p>}
        {item.action && (
          <button
            type="button"
            onClick={() => {
              item.action?.onClick();
              onDismiss();
            }}
            className="-ml-1 mt-1 rounded-md px-1 py-0.5 text-[13px] font-medium text-primary outline-none transition-colors duration-150 hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
          >
            {item.action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={closeLabel}
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  );
}

export function useToast(): ToastFn {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within a ToastProvider");
  return ctx;
}

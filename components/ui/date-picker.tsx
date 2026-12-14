"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { popover } from "@/lib/motion";
import { parseLocalDate, resolveLocale, toLocalISODate } from "@/lib/format";
import { useSettings } from "@/providers/settings-provider";

interface DatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (date: string) => void;
  className?: string;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function DatePicker({ value, onChange, className }: DatePickerProps) {
  const { settings } = useSettings();
  const { t, i18n } = useTranslation();
  const locale = resolveLocale(i18n.language);
  const dateFormat = settings?.dateFormat || "US";

  const [isOpen, setIsOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  const initial = value ? parseLocalDate(value) : new Date();
  const [month, setMonth] = React.useState(initial.getMonth());
  const [year, setYear] = React.useState(initial.getFullYear());

  React.useEffect(() => {
    if (!isOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  const monthLabel = capitalize(new Date(year, month, 1).toLocaleDateString(locale, { month: "long", year: "numeric" }));
  const dayNames = React.useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        capitalize(new Date(2024, 0, 7 + i).toLocaleDateString(locale, { weekday: "short" }).replace(/\./g, "").slice(0, 2))
      ),
    [locale]
  );

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setMonth(d.getMonth());
    setYear(d.getFullYear());
  };

  const select = (d: Date) => {
    onChange(toLocalISODate(d));
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const todayIso = toLocalISODate(new Date());
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let display = t("common.date");
  if (value) {
    const [y, m, d] = value.split("-");
    display = dateFormat === "BR" ? `${d}/${m}/${y}` : `${m}/${d}/${y}`;
  }

  const navBtn =
    "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const quickBtn =
    "flex-1 rounded-md bg-muted/70 py-1.5 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-accent outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className={cn("relative", className)} ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => {
          // Re-centre the calendar on the selected value when opening.
          if (!isOpen && value) {
            const d = parseLocalDate(value);
            setMonth(d.getMonth());
            setYear(d.getFullYear());
          }
          setIsOpen(!isOpen);
        }}
        className={cn(
          "flex h-10 w-full items-center gap-2 rounded-md border border-input bg-background/40 px-3 text-sm",
          "transition-[border-color,box-shadow] duration-150 hover:border-muted-foreground/40",
          "outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30",
          isOpen && "border-ring ring-2 ring-ring/30"
        )}
      >
        <CalendarIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className={cn("truncate tabular-nums", value ? "text-foreground" : "text-muted-foreground")}>{display}</span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-label={t("common.date")}
            variants={popover}
            initial="hidden"
            animate="show"
            exit="exit"
            style={{ transformOrigin: "top left" }}
            className="absolute left-0 top-full z-50 mt-2 w-[272px] rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-overlay"
          >
            <div className="mb-3 flex gap-2 border-b border-border pb-3">
              <button type="button" className={quickBtn} onClick={() => select(new Date())}>
                {t("common.today")}
              </button>
              <button
                type="button"
                className={quickBtn}
                onClick={() => {
                  const d = new Date();
                  d.setDate(d.getDate() - 1);
                  select(d);
                }}
              >
                {t("common.yesterday")}
              </button>
            </div>

            <div className="mb-2 flex items-center justify-between">
              <button type="button" className={navBtn} onClick={() => shiftMonth(-1)} aria-label={t("common.previousMonth")}>
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm font-semibold" aria-live="polite">{monthLabel}</span>
              <button type="button" className={navBtn} onClick={() => shiftMonth(1)} aria-label={t("common.nextMonth")}>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-1 grid grid-cols-7 gap-1" aria-hidden>
              {dayNames.map((d, i) => (
                <span key={i} className="text-center text-[10px] font-medium text-muted-foreground">
                  {d}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: firstDay }, (_, i) => (
                <span key={`b-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1;
                const date = new Date(year, month, day, 12);
                const iso = toLocalISODate(date);
                const selected = iso === value;
                const today = iso === todayIso;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => select(date)}
                    aria-pressed={selected}
                    aria-label={date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                    className={cn(
                      "flex h-8 w-full items-center justify-center rounded-md text-[13px] tabular-nums transition-colors duration-150",
                      "outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "bg-primary font-semibold text-primary-foreground"
                        : today
                          ? "bg-primary/10 font-semibold text-primary hover:bg-primary/15"
                          : "text-foreground hover:bg-accent"
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

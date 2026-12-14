"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/providers/settings-provider";

interface TimePickerProps {
  value: string; // "HH:MM" (24h internally)
  onChange: (time: string) => void;
  className?: string;
}

export function TimePicker({ value, onChange, className }: TimePickerProps) {
  const { settings } = useSettings();
  const is12hFormat = settings?.timeFormat === "12h";

  const [internalH, internalM] = (value || "00:00").split(":");
  let parsedHour = parseInt(internalH, 10);
  if (isNaN(parsedHour)) parsedHour = 0;
  const mm = internalM || "00";

  const isPM = parsedHour >= 12;
  const displayHour = is12hFormat
    ? (parsedHour % 12 === 0 ? 12 : parsedHour % 12).toString()
    : parsedHour.toString().padStart(2, "0");

  const [localHour, setLocalHour] = React.useState(displayHour);
  const [localMinute, setLocalMinute] = React.useState(mm);

  const minuteRef = React.useRef<HTMLInputElement>(null);
  const hourRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    let ph = parseInt(value.split(":")[0] || "0", 10);
    if (isNaN(ph)) ph = 0;
    const pm = value.split(":")[1] || "00";
    
    setLocalMinute(pm);
    
    if (is12hFormat) {
      setLocalHour((ph % 12 === 0 ? 12 : ph % 12).toString());
    } else {
      setLocalHour(ph.toString().padStart(2, "0"));
    }
  }, [value, is12hFormat]);

  const commitChange = (h: string, m: string, pmMode: boolean) => {
    let parsedH = parseInt(h, 10);
    if (isNaN(parsedH)) parsedH = 0;
    let parsedM = parseInt(m, 10);
    if (isNaN(parsedM)) parsedM = 0;

    if (is12hFormat) {
      if (parsedH === 12) {
        parsedH = pmMode ? 12 : 0;
      } else if (pmMode) {
        parsedH += 12;
      }
    }

    parsedH = Math.max(0, Math.min(23, parsedH));
    parsedM = Math.max(0, Math.min(59, parsedM));

    onChange(`${String(parsedH).padStart(2, "0")}:${String(parsedM).padStart(2, "0")}`);
  };

  const handleHourChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, "");
    setLocalHour(val);
    
    if (val.length === 2 && parseInt(val, 10) >= (is12hFormat ? 1 : 0)) {
      minuteRef.current?.focus();
    }
  };

  const adjustHour = (delta: number) => {
    let h = parseInt(localHour, 10);
    if (isNaN(h)) h = is12hFormat ? 12 : 0;
    
    if (is12hFormat) {
      h += delta;
      if (h > 12) h = 1;
      if (h < 1) h = 12;
      setLocalHour(h.toString());
    } else {
      h += delta;
      if (h > 23) h = 0;
      if (h < 0) h = 23;
      setLocalHour(h.toString().padStart(2, "0"));
    }
    commitChange(h.toString(), localMinute, isPM);
  };

  const adjustMinute = (delta: number) => {
    let m = parseInt(localMinute, 10);
    if (isNaN(m)) m = 0;
    
    m += delta;
    if (m > 59) m = 0;
    if (m < 0) m = 59;
    
    const padded = m.toString().padStart(2, "0");
    setLocalMinute(padded);
    commitChange(localHour, padded, isPM);
  };

  const handleHourKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      adjustHour(1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      adjustHour(-1);
    } else if (e.key === "ArrowRight" && localHour.length === 2) {
      minuteRef.current?.focus();
    }
  };

  const handleMinuteKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      adjustMinute(1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      adjustMinute(-1);
    } else if (e.key === "ArrowLeft" && localMinute.length === 0) {
      hourRef.current?.focus();
    } else if (e.key === "Backspace" && localMinute.length === 0) {
      hourRef.current?.focus();
    }
  };

  // React registers wheel listeners as passive, so preventDefault() there is
  // ignored and the page scrolls. Attach a native non-passive listener instead.
  const containerRef = React.useRef<HTMLDivElement>(null);
  const wheelRef = React.useRef({ adjustHour, adjustMinute });
  React.useLayoutEffect(() => {
    wheelRef.current = { adjustHour, adjustMinute };
  });
  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      const target = e.target as Node;
      const dir = e.deltaY < 0 ? 1 : -1;
      if (hourRef.current?.contains(target)) {
        e.preventDefault();
        wheelRef.current.adjustHour(dir);
      } else if (minuteRef.current?.contains(target)) {
        e.preventDefault();
        wheelRef.current.adjustMinute(dir);
      }
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, []);

  const handleHourBlur = () => {
    let parsedH = parseInt(localHour, 10);
    if (isNaN(parsedH)) parsedH = is12hFormat ? 12 : 0;
    
    if (is12hFormat) {
      parsedH = Math.max(1, Math.min(12, parsedH));
      setLocalHour(parsedH.toString());
    } else {
      parsedH = Math.max(0, Math.min(23, parsedH));
      setLocalHour(parsedH.toString().padStart(2, "0"));
    }
    commitChange(parsedH.toString(), localMinute, isPM);
  };

  const handleMinuteChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, "");
    setLocalMinute(val);
  };

  const handleMinuteBlur = () => {
    let parsedM = parseInt(localMinute, 10);
    if (isNaN(parsedM)) parsedM = 0;
    parsedM = Math.max(0, Math.min(59, parsedM));
    const padded = parsedM.toString().padStart(2, "0");
    setLocalMinute(padded);
    commitChange(localHour, padded, isPM);
  };

  const toggleAmPm = () => {
    commitChange(localHour, localMinute, !isPM);
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex h-10 w-full items-center gap-1 rounded-md border border-input bg-background/40 px-3 text-sm",
        "transition-[border-color,box-shadow] duration-150 hover:border-muted-foreground/40",
        "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30",
        className
      )}
    >
      <Clock className="mr-1 h-4 w-4 shrink-0 text-muted-foreground" />
      
      <input
        ref={hourRef}
        type="text"
        inputMode="numeric"
        value={localHour}
        onChange={handleHourChange}
        onBlur={handleHourBlur}
        onKeyDown={handleHourKeyDown}
        className="h-7 w-full min-w-0 flex-1 cursor-ns-resize rounded-sm bg-transparent p-0 text-center font-medium tabular-nums text-foreground outline-none transition-colors duration-150 hover:bg-accent/60 focus:bg-primary/10 selection:bg-primary/20"
        maxLength={2}
      />
      <span className="shrink-0 font-medium text-muted-foreground">:</span>
      <input
        ref={minuteRef}
        type="text"
        inputMode="numeric"
        value={localMinute}
        onChange={handleMinuteChange}
        onBlur={handleMinuteBlur}
        onKeyDown={handleMinuteKeyDown}
        className="h-7 w-full min-w-0 flex-1 cursor-ns-resize rounded-sm bg-transparent p-0 text-center font-medium tabular-nums text-foreground outline-none transition-colors duration-150 hover:bg-accent/60 focus:bg-primary/10 selection:bg-primary/20"
        maxLength={2}
      />
      
      {is12hFormat && (
        <button
          type="button"
          onClick={toggleAmPm}
          className="ml-1 shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground transition-colors duration-150 hover:bg-primary/15 hover:text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {isPM ? "PM" : "AM"}
        </button>
      )}

    </div>
  );
}

"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";

import { useTranslation } from "react-i18next";
import { useSettings } from "@/providers/settings-provider";
import { useToast } from "@/providers/toast-provider";
import { BrandMark } from "@/components/ui/brand-mark";


export function GlobalLoader() {
  const { isLoading: isSettingsLoading, loadError } = useSettings();
  const toast = useToast();
  const { t } = useTranslation();

  // Startup continues with the defaults; say so once.
  React.useEffect(() => {
    if (loadError) toast.error(t("settings.loadFailed"), loadError);
  }, [loadError, toast, t]);
  const [minTimeElapsed, setMinTimeElapsed] = React.useState(false);

  React.useEffect(() => {
    // Short minimum so the splash never flashes; settings usually load faster.
    const timer = setTimeout(() => setMinTimeElapsed(true), 400);
    return () => clearTimeout(timer);
  }, []);

  const showLoader = !minTimeElapsed || isSettingsLoading;

  return (
    <AnimatePresence>
      {showLoader && (
        <motion.div
          key="global-loader"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          role="status"
          aria-label="FlowLedger"
          className="fixed inset-0 z-[9999] bg-background flex flex-col items-center justify-center pointer-events-none"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.04, opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="flex flex-col items-center gap-6"
          >
            <div className="relative w-28 h-28 rounded-3xl overflow-hidden border border-border/50 emissive-border flex items-center justify-center p-5">
              <BrandMark size={72} className="h-full w-full object-contain" />
            </div>
            
            <motion.div 
               initial={{ opacity: 0, y: 10 }}
               animate={{ opacity: 1, y: 0 }}
               transition={{ delay: 0.2, duration: 0.4 }}
               className="flex flex-col items-center gap-2"
            >
              <h1 className="text-2xl font-bold tracking-tight text-foreground">FlowLedger</h1>
              
              <div className="flex items-center gap-2 mt-2">
                {[0, 1, 2].map((i) => (
                  <motion.div 
                    key={i}
                    animate={{ scale: [1, 1.5, 1], opacity: [0.3, 1, 0.3] }} 
                    transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.2 }} 
                    className="w-1.5 h-1.5 rounded-full bg-primary" 
                  />
                ))}
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

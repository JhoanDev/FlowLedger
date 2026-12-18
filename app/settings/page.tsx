"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Download,
  FileSpreadsheet,
  Monitor,
  Moon,
  Palette,
  ShieldAlert,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { AppLayout } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/ui/brand-mark";
import { duration, ease, fadeUp, stagger } from "@/lib/motion";
import { emphasize } from "@/lib/rich-text";
import { useSettings } from "@/providers/settings-provider";
import { useToast } from "@/providers/toast-provider";
import { exportDataVault, exportSessionsCsv, importDataVault, wipeAllData } from "@/services/settingsService";
import type { AppSettings, DateFormatOption, LanguageOption, ThemeOption, TimeFormatOption } from "@/types";

const appVersion = process.env.NEXT_PUBLIC_APP_VERSION || "";

/* ─── Layout helpers ────────────────────────────────────────────── */

function Section({
  icon: Icon,
  title,
  tone,
  children,
}: {
  icon: React.ElementType;
  title: string;
  tone?: "danger";
  children: React.ReactNode;
}) {
  return (
    <motion.section variants={fadeUp} className="space-y-3">
      <h2
        className={cn(
          "flex items-center gap-2 px-1 text-xs font-medium",
          tone === "danger" ? "text-destructive" : "text-muted-foreground"
        )}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {title}
      </h2>
      <div
        className={cn(
          "divide-y rounded-lg border bg-card emissive-border",
          tone === "danger" ? "divide-destructive/20 border-destructive/30" : "divide-border border-border"
        )}
      >
        {children}
      </div>
    </motion.section>
  );
}

function Row({
  label,
  description,
  control,
  htmlFor,
}: {
  label: string;
  description?: React.ReactNode;
  control: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="@container">
      <div className="flex flex-col gap-3 px-4 py-3 @md:flex-row @md:items-center @md:justify-between @md:gap-6 @md:px-5">
        <div className="min-w-0 space-y-0.5">
          {htmlFor ? (
            <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
              {label}
            </label>
          ) : (
            <p className="text-sm font-medium text-foreground">{label}</p>
          )}
          {description && (
            <p className="text-[13px] leading-5 text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        <div className="shrink-0">{control}</div>
      </div>
    </div>
  );
}

/* ─── Page ──────────────────────────────────────────────────────── */

export default function SettingsPage() {
  const { settings, loadError, updateSetting } = useSettings();
  const { t } = useTranslation();
  const toast = useToast();

  const [isExporting, setIsExporting] = React.useState(false);
  const [isExportingCsv, setIsExportingCsv] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);
  const [showWipeDialog, setShowWipeDialog] = React.useState(false);
  const [savedPulse, setSavedPulse] = React.useState(0);
  const strictId = React.useId();
  const notifId = React.useId();

  // Hide the "Saved" pill 1.8s after the latest change.
  React.useEffect(() => {
    if (!savedPulse) return;
    const timer = setTimeout(() => setSavedPulse(0), 1800);
    return () => clearTimeout(timer);
  }, [savedPulse]);

  const handleUpdate = async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    if (!settings || settings[key] === value) return;
    try {
      await updateSetting(key, value);
      setSavedPulse((n) => n + 1);
    } catch (err) {
      toast.error(t("toast.settingsFailed"), err instanceof Error ? err.message : undefined);
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    const result = await exportDataVault();
    setIsExporting(false);
    if (result === "success") toast.success(t("toast.exportSuccess"));
    else if (result === "failed") toast.error(t("toast.exportFailed"), t("toast.tryAgain"));
  };

  const handleExportCsv = async () => {
    setIsExportingCsv(true);
    const { status, count } = await exportSessionsCsv();
    setIsExportingCsv(false);
    if (status === "success") toast.success(t("toast.csvExported", { count }));
    else if (status === "failed") toast.error(t("toast.exportFailed"), t("toast.tryAgain"));
  };

  const handleImport = async () => {
    setIsImporting(true);
    const result = await importDataVault();
    setIsImporting(false);
    if (result === "success") toast.success(t("toast.restoreSuccess"), t("toast.restoreSuccessDesc"));
    else if (result === "failed") toast.error(t("toast.restoreFailed"), t("toast.tryAgain"));
  };

  const handleWipeConfirm = async () => {
    let ok = false;
    try {
      ok = await wipeAllData();
    } catch (err) {
      toast.error(t("toast.wipeFailed"), err instanceof Error ? err.message : t("toast.tryAgain"));
      throw err; // keeps the confirm dialog open
    }
    if (ok) toast.success(t("toast.wipeSuccess"));
    else toast.error(t("toast.wipeFailed"), t("toast.tryAgain"));
  };

  const savedIndicator = (
    <AnimatePresence>
      {savedPulse > 0 && (
        <motion.span
          key="saved"
          role="status"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: duration.base, ease: ease.out }}
          className="inline-flex items-center gap-1.5 rounded-full bg-success-muted px-2.5 py-1 text-xs font-medium text-success-muted-foreground"
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
          {t("settings.saved")}
        </motion.span>
      )}
    </AnimatePresence>
  );

  return (
    <AppLayout fit title={t("settings.title")} subtitle={t("settings.subtitle")} actions={savedIndicator}>
      <motion.div variants={stagger(0.05)} initial="hidden" animate="show" className="flex w-full max-w-3xl flex-col gap-8 desktop:h-full @3xl:max-w-none">
        {loadError && (
          <FormError>
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {t("settings.loadFailed")}
          </FormError>
        )}
        <div className="grid grid-cols-1 items-start gap-8 @3xl:grid-cols-2 desktop:min-h-0 desktop:flex-1 desktop:grid-rows-[minmax(0,1fr)] desktop:items-stretch">
        <div className="flex min-h-0 min-w-0 flex-col gap-8 desktop:overflow-y-auto">
        <Section icon={Palette} title={t("settings.appearance")}>
          <Row
            label={t("settings.theme")}
            description={t("settings.themeDesc")}
            control={
              <SegmentedControl<ThemeOption>
                size="sm"
                value={settings?.theme ?? "system"}
                onChange={(v) => handleUpdate("theme", v)}
                aria-label={t("settings.theme")}
                options={[
                  { value: "light", label: t("settings.light"), icon: Sun },
                  { value: "dark", label: t("settings.dark"), icon: Moon },
                  { value: "system", label: t("settings.system"), icon: Monitor },
                ]}
              />
            }
          />
          <Row
            label={t("settings.language")}
            description={t("settings.languageDesc")}
            control={
              <SegmentedControl<LanguageOption>
                size="sm"
                value={settings?.language ?? "en"}
                onChange={(v) => handleUpdate("language", v)}
                aria-label={t("settings.language")}
                options={[
                  { value: "en", label: "English" },
                  { value: "pt", label: "Português" },
                ]}
              />
            }
          />
        </Section>

        <Section icon={Clock} title={t("settings.session")}>
          <Row
            label={t("settings.timeFormat")}
            description={t("settings.timeFormatDesc")}
            control={
              <SegmentedControl<TimeFormatOption>
                size="sm"
                value={settings?.timeFormat ?? "24h"}
                onChange={(v) => handleUpdate("timeFormat", v)}
                aria-label={t("settings.timeFormat")}
                options={[
                  { value: "12h", label: "12h · 2:30 PM" },
                  { value: "24h", label: "24h · 14:30" },
                ]}
              />
            }
          />
          <Row
            label={t("settings.dateFormat")}
            description={t("settings.dateFormatDesc")}
            control={
              <SegmentedControl<DateFormatOption>
                size="sm"
                value={settings?.dateFormat ?? "BR"}
                onChange={(v) => handleUpdate("dateFormat", v)}
                aria-label={t("settings.dateFormat")}
                options={[
                  { value: "US", label: "MM/DD" },
                  { value: "BR", label: "DD/MM" },
                ]}
              />
            }
          />
          <Row
            label={t("settings.strictMode")}
            description={t("settings.strictModeDesc")}
            htmlFor={strictId}
            control={
              <Switch
                id={strictId}
                checked={!!settings?.strictModeDefault}
                onCheckedChange={(v) => handleUpdate("strictModeDefault", v)}
                aria-label={t("settings.strictMode")}
              />
            }
          />
          <Row
            label={t("settings.notifications")}
            description={t("settings.notificationsDesc")}
            htmlFor={notifId}
            control={
              <Switch
                id={notifId}
                checked={settings?.notificationsEnabled !== false}
                onCheckedChange={(v) => handleUpdate("notificationsEnabled", v)}
                aria-label={t("settings.notifications")}
              />
            }
          />
        </Section>

        </div>
        <div className="flex min-h-0 min-w-0 flex-col gap-8 desktop:overflow-y-auto">
        <Section icon={Database} title={t("settings.data")}>
          <div className="px-4 py-3 sm:px-5">
            <p className="flex items-start gap-2 rounded-md bg-success-muted/60 px-3 py-2 text-[13px] leading-5 text-success-muted-foreground">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {t("settings.dataVaultDesc")}
            </p>
          </div>
          <Row
            label={t("settings.export")}
            description={t("settings.exportDesc")}
            control={
              <Button variant="outline" size="sm" onClick={handleExport} loading={isExporting}>
                {!isExporting && <Upload className="h-4 w-4" />}
                {isExporting ? t("settings.exporting") : t("settings.export")}
              </Button>
            }
          />
          <Row
            label={t("settings.exportCsv")}
            description={t("settings.exportCsvDesc")}
            control={
              <Button variant="outline" size="sm" onClick={handleExportCsv} loading={isExportingCsv}>
                {!isExportingCsv && <FileSpreadsheet className="h-4 w-4" />}
                {isExportingCsv ? t("settings.exporting") : t("settings.exportCsv")}
              </Button>
            }
          />
          <Row
            label={t("settings.restore")}
            description={t("settings.restoreDesc")}
            control={
              <Button variant="outline" size="sm" onClick={handleImport} loading={isImporting}>
                {!isImporting && <Download className="h-4 w-4" />}
                {isImporting ? t("settings.restoring") : t("settings.restore")}
              </Button>
            }
          />
        </Section>

        <Section icon={AlertTriangle} title={t("settings.dangerZone")} tone="danger">
          <Row
            label={t("settings.wipeData")}
            description={t("settings.wipeDesc")}
            control={
              <Button variant="destructive" size="sm" onClick={() => setShowWipeDialog(true)}>
                <Trash2 className="h-4 w-4" />
                {t("settings.wipeData")}
              </Button>
            }
          />
        </Section>
        </div>
        </div>

        <motion.footer variants={fadeUp} className="flex items-center gap-3 px-1 pt-2 text-xs text-muted-foreground">
          <BrandMark size={24} />
          <div>
            <p className="font-medium text-foreground">
              FlowLedger{appVersion && <span className="ml-1.5 font-normal text-muted-foreground">{t("settings.version", { version: appVersion })}</span>}
            </p>
            <p>{t("settings.localFirst")}</p>
          </div>
        </motion.footer>
      </motion.div>

      <ConfirmDialog
        open={showWipeDialog}
        onOpenChange={setShowWipeDialog}
        tone="destructive"
        icon={ShieldAlert}
        title={t("settings.wipeConfirmTitle")}
        description={emphasize(t("settings.wipeConfirmDesc"))}
        confirmLabel={t("settings.wipeConfirmBtn")}
        onConfirm={handleWipeConfirm}
      />
    </AppLayout>
  );
}

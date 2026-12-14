import { cn } from "@/lib/utils";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

/**
 * FlowLedger logo mark, swapping light/dark artwork with the theme.
 * Native <img> on purpose: the app is a static export served by Tauri,
 * so next/image optimisation is unavailable (see CLAUDE.md).
 */
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${basePath}/flowledger-mark-light.svg`}
        alt=""
        width={size}
        height={size}
        className={cn("pointer-events-none block shrink-0 dark:hidden", className)}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${basePath}/flowledger-mark-dark.svg`}
        alt=""
        width={size}
        height={size}
        className={cn("pointer-events-none hidden shrink-0 dark:block", className)}
      />
    </>
  );
}

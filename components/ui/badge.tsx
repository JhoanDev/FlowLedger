import * as React from "react";
import { cn } from "@/lib/utils";

type BadgeVariant = "default" | "secondary" | "outline" | "work" | "study" | "success" | "warning" | "destructive";

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: BadgeVariant;
}

const variants: Record<BadgeVariant, string> = {
  default: "border-transparent bg-primary-muted text-primary-muted-foreground",
  secondary: "border-transparent bg-muted text-muted-foreground",
  outline: "border-border text-foreground",
  work: "border-transparent bg-work-muted text-work-muted-foreground",
  study: "border-transparent bg-study-muted text-study-muted-foreground",
  success: "border-transparent bg-success-muted text-success-muted-foreground",
  warning: "border-transparent bg-warning/15 text-warning",
  destructive: "border-transparent bg-destructive-muted text-destructive-muted-foreground",
};

function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-medium leading-4 [&>svg]:h-3 [&>svg]:w-3",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export { Badge };

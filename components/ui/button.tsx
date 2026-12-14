"use client";

import * as React from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";

type Variant = "default" | "secondary" | "outline" | "ghost" | "subtle" | "destructive" | "link";
type Size = "sm" | "default" | "lg" | "icon" | "icon-sm";

export interface ButtonProps extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: Variant;
  size?: Size;
  /** Shows a spinner, sets aria-busy and disables the button. */
  loading?: boolean;
  children?: React.ReactNode;
}

const variants: Record<Variant, string> = {
  default: "bg-primary text-primary-foreground shadow-soft hover:bg-primary/90",
  secondary: "bg-muted text-foreground hover:bg-accent",
  outline: "border border-border bg-transparent text-foreground hover:bg-accent/60 hover:border-muted-foreground/30",
  ghost: "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
  subtle: "bg-primary/10 text-primary hover:bg-primary/15",
  destructive: "bg-destructive text-destructive-foreground shadow-soft hover:bg-destructive/90",
  link: "h-auto px-0 text-primary underline-offset-4 hover:underline",
};

const sizes: Record<Size, string> = {
  sm: "h-9 gap-1.5 px-3 text-[13px]",
  default: "h-10 gap-2 px-4 text-sm",
  lg: "h-11 gap-2 px-5 text-sm",
  icon: "h-10 w-10",
  "icon-sm": "h-8 w-8",
};

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", loading = false, disabled, children, ...props }, ref) => {
    const isDisabled = disabled || loading;
    return (
      <motion.button
        ref={ref}
        whileTap={isDisabled ? undefined : { scale: 0.97 }}
        transition={spring.snappy}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(
          "inline-flex select-none items-center justify-center whitespace-nowrap rounded-md font-medium",
          "transition-colors duration-150 ease-out cursor-pointer",
          "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0",
          sizes[size],
          variants[variant],
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {children}
      </motion.button>
    );
  }
);
Button.displayName = "Button";

export { Button };

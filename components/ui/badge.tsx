import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/*
 * Roarington badge spec: --badge-bg / --badge-border / --badge-text, radius 4px.
 * Semantic variants use the 400 step for text and a low-alpha 500 fill, which is
 * the pairing that holds up on the near-black ground.
 */
const badgeVariants = cva(
  "inline-flex items-center rounded-sm border px-2 py-0.5 text-[11px] font-medium tracking-[0.02em] transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-border/[0.14] bg-secondary text-secondary-foreground",
        outline: "border-border/[0.28] text-foreground",
        accent: "border-transparent bg-brand text-black",
        destructive: "border-transparent bg-destructive text-destructive-foreground",
        success: "border-success-500/30 bg-success-500/15 text-success-400",
        warning: "border-warning-500/30 bg-warning-500/15 text-warning-400",
        danger: "border-danger-500/30 bg-danger-500/15 text-danger-400",
        info: "border-info-500/30 bg-info-500/15 text-info-400",
        neutral: "border-border/[0.14] bg-white/5 text-muted-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/*
 * Roarington button spec:
 *   --button-radius        var(--radius-8)   → rounded-lg
 *   --button-text-weight   550               → font-button
 *   --button-text-case     none              → no uppercase
 *   --button-text-size/tracking per size     → xs 12/0.24 · sm 13/0.26 · md 14/0.28 · lg 16/0.32
 *   --button-primary-text  var(--black)      → orange fill, black label
 *   --button-ghost-radius  0px               → ghost is square
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-button transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:bg-gray-800 disabled:text-gray-400",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-brand-hover",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-border/[0.14] bg-transparent hover:bg-secondary hover:border-border/[0.28]",
        secondary: "border border-border/[0.14] bg-secondary text-secondary-foreground hover:bg-gray-800",
        ghost: "rounded-none font-ghost hover:bg-secondary",
        link: "text-brand underline-offset-4 hover:underline",
        accent: "bg-brand text-black hover:bg-brand-hover",
      },
      size: {
        default: "h-9 px-4 py-2 text-[14px] tracking-[0.28px]",
        sm: "h-8 px-3 text-[13px] tracking-[0.26px]",
        xs: "h-7 px-2.5 text-[12px] tracking-[0.24px]",
        lg: "h-11 px-8 text-[16px] tracking-[0.32px]",
        icon: "h-9 w-9 rounded-sm",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
Button.displayName = "Button";

export { buttonVariants };

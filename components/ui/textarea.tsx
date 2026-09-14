import * as React from "react";
import { cn } from "@/lib/utils";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "flex min-h-[80px] w-full px-3 py-2 text-sm transition-colors rounded-sm border border-gray-600 bg-gray-900/95 placeholder:text-gray-500 hover:border-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:border-gray-700 disabled:text-gray-700",
        className
      )}
      {...props}
    />
  )
);
Textarea.displayName = "Textarea";

"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    // The app is locked to Roarington's dark `orange-black` theme, so the
    // theme is stated rather than read. Previously this called next-themes'
    // useTheme() and fell back to "system" — without a provider that fallback
    // would hand light-mode toasts to anyone on a light-mode OS.
    <SonnerToaster
      theme="dark"
      position="top-right"
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "font-sans !bg-popover !text-foreground !border-border/[0.14] !rounded-lg",
          description: "!text-muted-foreground",
          actionButton: "!bg-brand !text-black",
          cancelButton: "!bg-secondary !text-foreground",
          success: "!text-success-400",
          error: "!text-danger-400",
          warning: "!text-warning-400",
          info: "!text-info-400",
        },
      }}
    />
  );
}

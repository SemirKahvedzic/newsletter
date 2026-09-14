import { cn } from "@/lib/utils";

type Props = {
  /** Small label above the title — the section this page belongs to. */
  eyebrow?: string;
  title: React.ReactNode;
  /** One or two sentences explaining what the page is for. */
  lede?: React.ReactNode;
  /** Actions aligned to the right of the title on wide viewports. */
  actions?: React.ReactNode;
  /** Detail pages sit one level down and take a smaller title. */
  size?: "page" | "detail";
  className?: string;
};

/**
 * The standard page header — eyebrow, display title, optional lede and actions.
 *
 * This markup was previously copy-pasted across every dashboard page, which let
 * the type scale drift. Keeping it here means the heading rhythm is defined once.
 */
export function PageHeader({
  eyebrow,
  title,
  lede,
  actions,
  size = "page",
  className,
}: Props) {
  return (
    <header
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1
          className={cn(
            "font-display tracking-tight",
            size === "page" ? "text-3xl" : "text-2xl sm:text-3xl",
            eyebrow && "mt-1",
          )}
        >
          {title}
        </h1>
        {lede ? (
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{lede}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

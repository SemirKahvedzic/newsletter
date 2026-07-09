"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Copy, Loader2, SpellCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type StyleCheckIssue = { quote: string; problem: string; rule: string };
type StyleCheckResult = { compliant: boolean; issues: StyleCheckIssue[]; corrected: string };

const MAX_CHARS = 5000;

export function StyleCheck() {
  const [text, setText] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<StyleCheckResult | null>(null);

  async function check() {
    const trimmed = text.trim();
    if (!trimmed) {
      toast.error("Paste some text to check.");
      return;
    }
    setChecking(true);
    setResult(null);
    try {
      const res = await fetch("/api/style-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Check failed");
      setResult(data.result as StyleCheckResult);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setChecking(false);
    }
  }

  async function copyCorrected() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.corrected);
      toast.success("Corrected text copied");
    } catch {
      toast.error("Copy failed");
    }
  }

  function useCorrected() {
    if (!result) return;
    setText(result.corrected);
    setResult(null);
    toast.success("Applied corrected text");
  }

  const over = text.length > MAX_CHARS;

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-display text-xl tracking-tight">Guideline check</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Paste any English text — a caption, a line of copy — and check it against the editorial style guide before you publish it.
        </p>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="eyebrow">Text to check</p>
              <span
                className={cn(
                  "font-mono text-[11px] tabular-nums",
                  over ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {text.length}/{MAX_CHARS}
              </span>
            </div>
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              placeholder="Paste English text to verify against the style guide…"
              className={cn(over && "border-destructive focus-visible:ring-destructive")}
            />
          </div>

          <div className="flex justify-end">
            <Button onClick={check} disabled={checking || over || text.trim().length === 0}>
              {checking ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <SpellCheck className="mr-2 h-4 w-4" />
              )}
              Check guidelines
            </Button>
          </div>

          {result ? (
            <div className="space-y-4 border-t pt-4">
              {result.compliant ? (
                <div className="flex items-center gap-2 rounded-md border border-emerald-600/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  Follows the guidelines — nothing to change.
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 rounded-md border border-amber-600/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-500">
                    <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                    {result.issues.length} issue{result.issues.length === 1 ? "" : "s"} against the guidelines.
                  </div>

                  {result.issues.length > 0 ? (
                    <ul className="space-y-2">
                      {result.issues.map((issue, i) => (
                        <li key={i} className="rounded-md border bg-secondary/30 px-3 py-2 text-sm">
                          {issue.quote ? (
                            <p className="font-mono text-[13px] text-destructive">“{issue.quote}”</p>
                          ) : null}
                          <p className="mt-1">{issue.problem}</p>
                          {issue.rule ? (
                            <p className="mt-0.5 text-xs text-muted-foreground">Rule: {issue.rule}</p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <p className="eyebrow">Corrected version</p>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={copyCorrected} title="Copy corrected text">
                          <Copy className="mr-2 h-3 w-3" />
                          Copy
                        </Button>
                        <Button variant="outline" size="sm" onClick={useCorrected} title="Replace the text above">
                          <ClipboardCheck className="mr-2 h-3 w-3" />
                          Use this
                        </Button>
                      </div>
                    </div>
                    <Textarea value={result.corrected} readOnly rows={5} className="bg-muted/40" />
                  </div>
                </>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}

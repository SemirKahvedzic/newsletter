"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, FileUp, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import type { TonePreset } from "@prisma/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type Seo = { seoTitle: string; seoDescription: string; abstract: string };

type Result = {
  filename: string;
  originalText: string;
  translatedText: string;
  seo: Seo;
  sizes: { originalChars: number; translatedChars: number };
};

type Props = { tonePresets: TonePreset[] };

const ACCEPTED = ".docx,.txt,.md";

const LIMITS = {
  seoTitle: 60,
  seoDescription: 160,
  abstract: 150,
} as const;

export function TranslateDocClient({ tonePresets }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [editedTitle, setEditedTitle] = useState("");
  const [editedTranslation, setEditedTranslation] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [abstract, setAbstract] = useState("");
  const [tonePresetId, setTonePresetId] = useState<string | null>(null);

  async function handleFile(file: File) {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (tonePresetId) fd.append("tonePresetId", tonePresetId);

      const res = await fetch("/api/translate-document", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Translation failed");

      const r = data as Result;
      setResult(r);
      setEditedTranslation(r.translatedText);
      setEditedTitle(deriveTitle(r.filename, r.translatedText));
      setSeoTitle(r.seo.seoTitle);
      setSeoDescription(r.seo.seoDescription);
      setAbstract(r.seo.abstract);
      toast.success("Translated + SEO generated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  async function regenerateSeo() {
    if (!result) return;
    setRegenerating(true);
    try {
      const res = await fetch("/api/translate-document/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titleEn: editedTitle,
          bodyEn: editedTranslation,
          tonePresetId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      setSeoTitle(data.seo.seoTitle);
      setSeoDescription(data.seo.seoDescription);
      setAbstract(data.seo.abstract);
      toast.success("Regenerated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setRegenerating(false);
    }
  }

  async function downloadDocx() {
    if (!result) return;
    setBusy(true);
    try {
      const res = await fetch("/api/translate-document/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editedTitle,
          body: editedTranslation,
          seoTitle: seoTitle || undefined,
          seoDescription: seoDescription || undefined,
          abstract: abstract || undefined,
          filename: result.filename.replace(/\.[^.]+$/, "-EN.docx"),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Could not generate document");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.filename.replace(/\.[^.]+$/, "-EN.docx");
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function copyToClipboard() {
    try {
      const payload =
        `${editedTitle}\n\n` +
        `SEO TITLE: ${seoTitle}\n` +
        `SEO DESCRIPTION: ${seoDescription}\n` +
        `ABSTRACT: ${abstract}\n\n` +
        editedTranslation;
      await navigator.clipboard.writeText(payload);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Copy failed");
    }
  }

  function reset() {
    setResult(null);
    setEditedTranslation("");
    setEditedTitle("");
    setSeoTitle("");
    setSeoDescription("");
    setAbstract("");
  }

  // ────────────────────────────────────────────────────────────────────
  // Empty / loading state
  // ────────────────────────────────────────────────────────────────────

  if (!result) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex flex-col items-center justify-center rounded-md border-2 border-dashed p-16 text-center transition-colors ${
              dragging ? "border-champagne bg-champagne/10" : "border-border"
            }`}
          >
            {busy ? (
              <>
                <Loader2 className="mb-4 h-10 w-10 animate-spin text-champagne" strokeWidth={1.5} />
                <p className="font-display text-lg">Translating + generating SEO…</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Usually 15–45 seconds depending on length.
                </p>
              </>
            ) : (
              <>
                <FileUp className="mb-4 h-10 w-10 text-muted-foreground" strokeWidth={1.5} />
                <p className="font-display text-xl">Drop your Italian document here</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  .docx, .txt, or .md — up to 10MB
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  accept={ACCEPTED}
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                  }}
                />
                <Button className="mt-6" size="lg" onClick={() => fileRef.current?.click()}>
                  <FileUp className="mr-2 h-4 w-4" /> Browse files
                </Button>
              </>
            )}
          </div>

          {tonePresets.length > 1 ? (
            <div className="mt-6 grid items-end gap-3 sm:grid-cols-[1fr_220px]">
              <div>
                <Label>Voice (optional)</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tone preset for translation, SEO, and abstract.
                </p>
              </div>
              <Select
                value={tonePresetId ?? "__default__"}
                onValueChange={(v) => setTonePresetId(v === "__default__" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">House default</SelectItem>
                  {tonePresets.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  // ────────────────────────────────────────────────────────────────────
  // Result state
  // ────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-champagne/10 px-4 py-3">
        <div className="flex items-center gap-3">
          <Sparkles className="h-5 w-5 text-champagne" strokeWidth={1.5} />
          <div>
            <p className="font-medium">{result.filename}</p>
            <p className="text-xs text-muted-foreground">
              {result.sizes.originalChars.toLocaleString()} → {result.sizes.translatedChars.toLocaleString()} characters
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={copyToClipboard}>
            <Copy className="mr-2 h-3 w-3" /> Copy all
          </Button>
          <Button onClick={downloadDocx} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
            Download .docx
          </Button>
          <Button variant="ghost" size="icon" onClick={reset} title="Start over">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Metadata</p>
            <Button variant="outline" size="sm" onClick={regenerateSeo} disabled={regenerating}>
              {regenerating ? (
                <Loader2 className="mr-2 h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-3 w-3" />
              )}
              Regenerate SEO + abstract
            </Button>
          </div>

          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={editedTitle} onChange={(e) => setEditedTitle(e.target.value)} />
          </div>

          <CharField
            label="SEO title"
            hint="Shown in Google's blue link. Keep under ~60 chars."
            limit={LIMITS.seoTitle}
            value={seoTitle}
            onChange={setSeoTitle}
          />
          <CharField
            label="SEO description"
            hint="Snippet under the link in search results. ~150–160 chars."
            limit={LIMITS.seoDescription}
            value={seoDescription}
            onChange={setSeoDescription}
            multiline
          />
          <CharField
            label="Abstract"
            hint="Editorial hook for cards and previews. Hard limit 150."
            limit={LIMITS.abstract}
            value={abstract}
            onChange={setAbstract}
            multiline
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-2 pt-6">
            <Label>Italian (original)</Label>
            <Textarea value={result.originalText} readOnly rows={24} className="bg-muted/40 font-sans" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-2 pt-6">
            <Label>English (translated — edit before downloading if you like)</Label>
            <Textarea
              value={editedTranslation}
              onChange={(e) => setEditedTranslation(e.target.value)}
              rows={24}
              className="font-sans"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function CharField({
  label,
  hint,
  limit,
  value,
  onChange,
  multiline,
}: {
  label: string;
  hint?: string;
  limit: number;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
}) {
  const len = value.length;
  const over = len > limit;
  const warn = !over && len > limit * 0.9;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <Label>{label}</Label>
        <span
          className={cn(
            "font-mono text-[11px] tabular-nums",
            over ? "text-destructive" : warn ? "text-amber-600 dark:text-amber-500" : "text-muted-foreground"
          )}
        >
          {len}/{limit}
        </span>
      </div>
      {multiline ? (
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={2}
          className={cn(over && "border-destructive focus-visible:ring-destructive")}
        />
      ) : (
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(over && "border-destructive focus-visible:ring-destructive")}
        />
      )}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function deriveTitle(filename: string, text: string): string {
  const firstLine = text.split("\n").find((l) => l.trim().length > 0)?.trim() ?? "";
  if (firstLine && firstLine.length <= 120) return firstLine;
  return filename.replace(/\.[^.]+$/, "");
}

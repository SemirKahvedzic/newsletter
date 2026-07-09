"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Copy,
  Download,
  FileText,
  FileUp,
  Loader2,
  Mail,
  MoreVertical,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { TonePreset } from "@prisma/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatDate, truncate } from "@/lib/utils";
import { StyleRulesDialog, type StyleGuideRules } from "./StyleRulesDialog";

type Seo = {
  title: string;
  seoTitle: string;
  seoDescription: string;
  abstract: string;
  newsletterTitle: string;
  newsletterSummary: string;
};

type Social = {
  text: string;
  hashtags: string[];
};

type Result = {
  filename: string;
  originalText: string;
  translatedText: string;
  seo: Seo;
  social: Social;
  sizes: { originalChars: number; translatedChars: number };
};

export type SavedDoc = {
  id: string;
  filename: string;
  title: string;
  seoTitle: string | null;
  seoDescription: string | null;
  abstract: string | null;
  originalChars: number;
  translatedChars: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  lastEditedBy: string | null;
  canDelete: boolean;
  newsletters: { id: string; title: string }[];
};

type Props = {
  tonePresets: TonePreset[];
  savedDocs: SavedDoc[];
  styleGuide: StyleGuideRules;
  canEditStyleGuide: boolean;
};

const ACCEPTED = ".docx,.txt,.md";

// How many saved translations (date view) or newsletter groups (newsletter
// view) to show per page.
const SAVED_PAGE_SIZE = 20;

const LIMITS = {
  seoTitle: 60,
  seoDescription: 160,
  abstract: 150,
  newsletterTitle: 70,
  newsletterSummary: 280,
  socialText: 200,
} as const;

export function TranslateDocClient({ tonePresets, savedDocs, styleGuide, canEditStyleGuide }: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [regeneratingSocial, setRegeneratingSocial] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [editedTitle, setEditedTitle] = useState("");
  const [editedTranslation, setEditedTranslation] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [abstract, setAbstract] = useState("");
  const [newsletterTitle, setNewsletterTitle] = useState("");
  const [newsletterSummary, setNewsletterSummary] = useState("");
  const [socialText, setSocialText] = useState("");
  const [socialHashtags, setSocialHashtags] = useState("");
  const [tonePresetId, setTonePresetId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  function snapshotKey(): string {
    return JSON.stringify({
      editedTitle,
      editedTranslation,
      seoTitle,
      seoDescription,
      abstract,
      newsletterTitle,
      newsletterSummary,
      socialText,
      socialHashtags,
    });
  }
  const dirty = savedId !== null && snapshotKey() !== savedSnapshot;

  async function persist(initial: Result, options?: { initialTitle?: string; initialSeo?: Seo }) {
    const seo = options?.initialSeo ?? initial.seo;
    const title =
      options?.initialTitle ?? (seo.title?.trim() || deriveTitle(initial.filename, initial.translatedText));
    const socialTextValue = initial.social?.text ?? "";
    const socialHashtagsValue = initial.social?.hashtags?.join(" ") ?? "";
    try {
      const res = await fetch("/api/translated-documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: initial.filename,
          title,
          originalText: initial.originalText,
          translatedText: initial.translatedText,
          seoTitle: seo.seoTitle || null,
          seoDescription: seo.seoDescription || null,
          abstract: seo.abstract || null,
          newsletterTitle: seo.newsletterTitle || null,
          newsletterSummary: seo.newsletterSummary || null,
          socialText: socialTextValue || null,
          socialHashtags: socialHashtagsValue || null,
          tonePresetId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      setSavedId(data.doc.id);
      setSavedSnapshot(
        JSON.stringify({
          editedTitle: title,
          editedTranslation: initial.translatedText,
          seoTitle: seo.seoTitle,
          seoDescription: seo.seoDescription,
          abstract: seo.abstract,
          newsletterTitle: seo.newsletterTitle,
          newsletterSummary: seo.newsletterSummary,
          socialText: socialTextValue,
          socialHashtags: socialHashtagsValue,
        })
      );
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    }
  }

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
      const initialTitle = r.seo.title?.trim() || deriveTitle(r.filename, r.translatedText);
      setResult(r);
      setEditedTranslation(r.translatedText);
      setEditedTitle(initialTitle);
      setSeoTitle(r.seo.seoTitle);
      setSeoDescription(r.seo.seoDescription);
      setAbstract(r.seo.abstract);
      setNewsletterTitle(r.seo.newsletterTitle);
      setNewsletterSummary(r.seo.newsletterSummary);
      setSocialText(r.social?.text ?? "");
      setSocialHashtags(r.social?.hashtags?.join(" ") ?? "");

      // Auto-save so a navigation away doesn't lose work
      await persist(r, { initialTitle, initialSeo: r.seo });
      toast.success("Translated + saved");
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

  // Manual first save — used when the auto-save after translation didn't run
  // or failed (so there is no savedId yet). Saves the current edited state.
  async function saveNow() {
    if (!result || savedId) return;
    setSaving(true);
    try {
      const res = await fetch("/api/translated-documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: result.filename,
          title: editedTitle.trim() || deriveTitle(result.filename, editedTranslation),
          originalText: result.originalText,
          translatedText: editedTranslation,
          seoTitle: seoTitle || null,
          seoDescription: seoDescription || null,
          abstract: abstract || null,
          newsletterTitle: newsletterTitle || null,
          newsletterSummary: newsletterSummary || null,
          socialText: socialText || null,
          socialHashtags: socialHashtags || null,
          tonePresetId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      setSavedId(data.doc.id);
      setSavedSnapshot(snapshotKey());
      toast.success("Saved");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function saveChanges() {
    if (!savedId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/translated-documents/${savedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editedTitle,
          translatedText: editedTranslation,
          seoTitle: seoTitle || null,
          seoDescription: seoDescription || null,
          abstract: abstract || null,
          newsletterTitle: newsletterTitle || null,
          newsletterSummary: newsletterSummary || null,
          socialText: socialText || null,
          socialHashtags: socialHashtags || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      setSavedSnapshot(snapshotKey());
      toast.success("Changes saved");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function openSaved(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/translated-documents/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      const d = data.doc;
      const socialHashtagsValue = d.socialHashtags ?? "";
      const r: Result = {
        filename: d.filename,
        originalText: d.originalText,
        translatedText: d.translatedText,
        seo: {
          title: d.title ?? "",
          seoTitle: d.seoTitle ?? "",
          seoDescription: d.seoDescription ?? "",
          abstract: d.abstract ?? "",
          newsletterTitle: d.newsletterTitle ?? "",
          newsletterSummary: d.newsletterSummary ?? "",
        },
        social: {
          text: d.socialText ?? "",
          hashtags: socialHashtagsValue.split(/\s+/).filter(Boolean),
        },
        sizes: { originalChars: d.originalChars, translatedChars: d.translatedChars },
      };
      setResult(r);
      setEditedTitle(d.title);
      setEditedTranslation(d.translatedText);
      setSeoTitle(d.seoTitle ?? "");
      setSeoDescription(d.seoDescription ?? "");
      setAbstract(d.abstract ?? "");
      setNewsletterTitle(d.newsletterTitle ?? "");
      setNewsletterSummary(d.newsletterSummary ?? "");
      setSocialText(d.socialText ?? "");
      setSocialHashtags(socialHashtagsValue);
      setSavedId(d.id);
      setSavedSnapshot(
        JSON.stringify({
          editedTitle: d.title,
          editedTranslation: d.translatedText,
          seoTitle: d.seoTitle ?? "",
          seoDescription: d.seoDescription ?? "",
          abstract: d.abstract ?? "",
          newsletterTitle: d.newsletterTitle ?? "",
          newsletterSummary: d.newsletterSummary ?? "",
          socialText: d.socialText ?? "",
          socialHashtags: socialHashtagsValue,
        })
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function deleteSaved(id: string, name: string) {
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/translated-documents/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed");
      }
      // If we're viewing this doc, clear the editor
      if (savedId === id) reset();
      toast.success("Deleted");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setDeletingId(null);
    }
  }

  async function bulkDeleteSaved(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    setBulkDeleting(true);
    try {
      const results = await Promise.allSettled(
        ids.map((id) =>
          fetch(`/api/translated-documents/${id}`, { method: "DELETE" }).then((res) => {
            if (!res.ok) throw new Error();
          }),
        ),
      );
      const ok = results.filter((r) => r.status === "fulfilled").length;
      const fail = results.length - ok;
      // If the doc open in the editor was deleted, clear it.
      if (savedId && ids.includes(savedId)) reset();
      if (ok > 0) toast.success(`Deleted ${ok} document${ok === 1 ? "" : "s"}`);
      if (fail > 0) toast.error(`${fail} could not be deleted`);
      router.refresh();
    } finally {
      setBulkDeleting(false);
    }
  }

  async function downloadSaved(id: string, filename: string) {
    try {
      const res = await fetch(`/api/translated-documents/${id}/download`);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename.replace(/\.[^.]+$/, "") + "-EN.docx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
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
      if (data.seo.title) setEditedTitle(data.seo.title);
      setSeoTitle(data.seo.seoTitle);
      setSeoDescription(data.seo.seoDescription);
      setAbstract(data.seo.abstract);
      setNewsletterTitle(data.seo.newsletterTitle);
      setNewsletterSummary(data.seo.newsletterSummary);
      toast.success("Regenerated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setRegenerating(false);
    }
  }

  async function regenerateSocial() {
    if (!result) return;
    setRegeneratingSocial(true);
    try {
      const res = await fetch("/api/translate-document/social", {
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
      setSocialText(data.social.text);
      setSocialHashtags((data.social.hashtags as string[]).join(" "));
      toast.success("Regenerated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setRegeneratingSocial(false);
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
        `ABSTRACT: ${abstract}\n` +
        `NEWSLETTER TITLE: ${newsletterTitle}\n` +
        `NEWSLETTER SUMMARY: ${newsletterSummary}\n\n` +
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
    setNewsletterTitle("");
    setNewsletterSummary("");
    setSocialText("");
    setSocialHashtags("");
    setSavedId(null);
    setSavedSnapshot("");
  }

  // ──────────────────────────────────────────────────────────────────────
  // Render
  // ──────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-8">
      {!result ? (
        <Card>
          <CardContent className="pt-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => !busy && fileRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed p-10 text-center transition-colors sm:p-16 ${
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
                  <p className="font-display text-xl">
                    <span className="hidden [@media(hover:hover)]:inline">Drop your Italian document here</span>
                    <span className="[@media(hover:hover)]:hidden">Tap to upload an Italian document</span>
                  </p>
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
                  <Button
                    className="mt-6"
                    size="lg"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileRef.current?.click();
                    }}
                  >
                    <FileUp className="mr-2 h-4 w-4" /> Browse files
                  </Button>
                </>
              )}
            </div>

            <div className="mt-6 space-y-3">
              {tonePresets.length > 1 ? (
                <div className="grid items-end gap-3 sm:grid-cols-[1fr_220px]">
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
              <div className="flex justify-end">
                <StyleRulesDialog initial={styleGuide} canEdit={canEditStyleGuide} />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        // ── Editor for the currently-active translation ─────────────────
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-champagne/10 px-4 py-3">
            <div className="flex items-center gap-3">
              <Sparkles className="h-5 w-5 text-champagne" strokeWidth={1.5} />
              <div>
                <p className="font-medium">{result.filename}</p>
                <p className="text-xs text-muted-foreground">
                  {result.sizes.originalChars.toLocaleString()} → {result.sizes.translatedChars.toLocaleString()} characters
                  {savedId ? ` · ${dirty ? "unsaved changes" : "saved"}` : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!savedId ? (
                <Button variant="outline" size="sm" onClick={saveNow} disabled={saving} title="Save">
                  {saving ? <Loader2 className="h-3 w-3 animate-spin sm:mr-2" /> : <Save className="h-3 w-3 sm:mr-2" />}
                  <span className="hidden sm:inline">Save</span>
                </Button>
              ) : dirty ? (
                <Button variant="outline" size="sm" onClick={saveChanges} disabled={saving} title="Save changes">
                  {saving ? <Loader2 className="h-3 w-3 animate-spin sm:mr-2" /> : <Save className="h-3 w-3 sm:mr-2" />}
                  <span className="hidden sm:inline">Save changes</span>
                </Button>
              ) : (
                <span
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                  title="Saved automatically"
                >
                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-500" />
                  <span className="hidden sm:inline">Saved</span>
                </span>
              )}
              <Button variant="ghost" size="sm" onClick={copyToClipboard} title="Copy all">
                <Copy className="h-3 w-3 sm:mr-2" />
                <span className="hidden sm:inline">Copy all</span>
              </Button>
              <Button onClick={downloadDocx} disabled={busy} title="Download .docx">
                {busy ? <Loader2 className="h-4 w-4 animate-spin sm:mr-2" /> : <Download className="h-4 w-4 sm:mr-2" />}
                <span className="hidden sm:inline">Download .docx</span>
              </Button>
              <Button variant="ghost" size="icon" onClick={reset} title="Close editor">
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
                  Regenerate title + SEO + newsletter
                </Button>
              </div>

              <div className="space-y-2">
                <Label>Title</Label>
                <Input value={editedTitle} onChange={(e) => setEditedTitle(e.target.value)} />
              </div>

              <CharField label="SEO title" hint="Shown in Google's blue link. Keep under ~60 chars." limit={LIMITS.seoTitle} value={seoTitle} onChange={setSeoTitle} />
              <CharField label="SEO description" hint="Snippet under the link in search results. ~150–160 chars." limit={LIMITS.seoDescription} value={seoDescription} onChange={setSeoDescription} multiline />
              <CharField label="Abstract" hint="Editorial hook for cards and previews. Hard limit 150." limit={LIMITS.abstract} value={abstract} onChange={setAbstract} multiline />
            </CardContent>
          </Card>

          {/* Newsletter copy — created here during translation, pulled verbatim
              into a newsletter item when this story is picked for an issue. */}
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div>
                <p className="eyebrow">Newsletter</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Title and summary used when this story goes into a newsletter issue. Pulled straight from here — no separate generation on the Newsletter page.
                </p>
              </div>

              <CharField label="Newsletter title" hint="Headline for this story's slot in the email. Title Case." limit={LIMITS.newsletterTitle} value={newsletterTitle} onChange={setNewsletterTitle} />
              <CharField label="Newsletter summary" hint="Short hook that makes the reader click through. Hard limit 280." limit={LIMITS.newsletterSummary} value={newsletterSummary} onChange={setNewsletterSummary} multiline />
            </CardContent>
          </Card>

          {/* Social copy — one short caption + hashtags, created here during
              translation and pulled into the Social page (no re-generation). */}
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">Social</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    One short caption used across LinkedIn, Instagram, and Facebook. Pulled straight from here on the Social page — no separate generation.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={regenerateSocial} disabled={regeneratingSocial}>
                  {regeneratingSocial ? (
                    <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-2 h-3 w-3" />
                  )}
                  Regenerate social
                </Button>
              </div>

              <CharField label="Social text" hint="Short, platform-agnostic caption. Hard limit 200." limit={LIMITS.socialText} value={socialText} onChange={setSocialText} multiline />
              <div className="space-y-2">
                <Label>Hashtags</Label>
                <Input value={socialHashtags} onChange={(e) => setSocialHashtags(e.target.value)} placeholder="#LuxuryAutomotive #Roarington" />
                <p className="text-xs text-muted-foreground">Space-separated. Pasted alongside the caption on the Social page.</p>
              </div>
            </CardContent>
          </Card>

          {/* Mobile + iPad portrait: tabbed view — switch between Italian and English */}
          <Tabs defaultValue="en" className="lg:hidden">
            <TabsList className="grid h-auto w-full grid-cols-2">
              <TabsTrigger value="it" className="py-2">Italian</TabsTrigger>
              <TabsTrigger value="en" className="py-2">English</TabsTrigger>
            </TabsList>
            <TabsContent value="it">
              <Card>
                <CardContent className="space-y-2 pt-6">
                  <Label>Italian (original)</Label>
                  <Textarea value={result.originalText} readOnly rows={18} className="bg-muted/40 font-sans" />
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="en">
              <Card>
                <CardContent className="space-y-2 pt-6">
                  <Label>English (translated — edit before downloading if you like)</Label>
                  <Textarea
                    value={editedTranslation}
                    onChange={(e) => setEditedTranslation(e.target.value)}
                    rows={18}
                    className="font-sans"
                  />
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Desktop: side-by-side */}
          <div className="hidden gap-4 lg:grid lg:grid-cols-2">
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
      )}

      {/* ── Saved translations list ──────────────────────────────────── */}
      <SavedDocsSection
        savedDocs={savedDocs}
        savedId={savedId}
        busy={busy}
        deletingId={deletingId}
        bulkDeleting={bulkDeleting}
        onOpen={openSaved}
        onDownload={downloadSaved}
        onDelete={deleteSaved}
        onBulkDelete={bulkDeleteSaved}
      />
    </div>
  );
}

// ─── Saved docs list with newsletter grouping ──────────────────────────────

function SavedDocsSection({
  savedDocs,
  savedId,
  busy,
  deletingId,
  bulkDeleting,
  onOpen,
  onDownload,
  onDelete,
  onBulkDelete,
}: {
  savedDocs: SavedDoc[];
  savedId: string | null;
  busy: boolean;
  deletingId: string | null;
  bulkDeleting: boolean;
  onOpen: (id: string) => void;
  onDownload: (id: string, filename: string) => void;
  onDelete: (id: string, title: string) => void;
  onBulkDelete: (ids: string[]) => Promise<void>;
}) {
  const [groupBy, setGroupBy] = useState<"date" | "newsletter">("date");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function switchGroupBy(next: "date" | "newsletter") {
    setGroupBy(next);
    setPage(1);
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function bulkDelete() {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    if (!confirm(`Delete ${ids.length} document${ids.length === 1 ? "" : "s"}? This cannot be undone.`)) {
      return;
    }
    await onBulkDelete(ids);
    setSelected(new Set());
  }

  const grouped = useMemo(() => {
    if (groupBy !== "newsletter") return null;
    const byNewsletter = new Map<string, { id: string; title: string; docs: SavedDoc[] }>();
    const orphans: SavedDoc[] = [];
    for (const d of savedDocs) {
      if (d.newsletters.length === 0) {
        orphans.push(d);
        continue;
      }
      for (const n of d.newsletters) {
        const existing = byNewsletter.get(n.id);
        if (existing) existing.docs.push(d);
        else byNewsletter.set(n.id, { id: n.id, title: n.title, docs: [d] });
      }
    }
    const groups = Array.from(byNewsletter.values()).sort((a, b) =>
      a.title.localeCompare(b.title),
    );
    return { groups, orphans };
  }, [groupBy, savedDocs]);

  const renderRow = (d: SavedDoc, showChips = true) => (
    <div
      key={d.id}
      className={cn(
        "flex items-center gap-3 px-4 py-3 transition-colors",
        savedId === d.id ? "bg-champagne/10" : "",
      )}
    >
      <Checkbox
        checked={selected.has(d.id)}
        onCheckedChange={() => toggleSelected(d.id)}
        disabled={!d.canDelete || bulkDeleting}
        aria-label={d.canDelete ? `Select ${d.title}` : "You can only delete your own documents"}
        title={d.canDelete ? undefined : "You can only delete your own documents"}
      />
      <FileText className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpen(d.id)}
          disabled={busy}
          className="block w-full truncate text-left text-sm font-medium hover:underline disabled:opacity-60"
          title="Open in editor"
        >
          {d.title}
        </button>
        <p className="truncate text-[11px] text-muted-foreground">
          {d.filename} · {d.translatedChars.toLocaleString()} chars · Created by {d.createdBy} · {formatDate(d.createdAt)}
          {d.lastEditedBy && d.updatedAt !== d.createdAt
            ? ` · Last edited by ${d.lastEditedBy} · ${formatDate(d.updatedAt)}`
            : ""}
        </p>
        {showChips && d.newsletters.length > 0 ? (
          <p className="mt-1 flex flex-wrap items-center gap-1">
            {d.newsletters.map((n) => (
              <span
                key={n.id}
                className="inline-flex items-center gap-1 rounded-sm bg-champagne/30 px-1.5 py-0.5 text-[10px] font-medium text-foreground"
                title={`In newsletter: ${n.title}`}
              >
                <Mail className="h-2.5 w-2.5" strokeWidth={2} />
                {truncate(n.title, 32)}
              </span>
            ))}
          </p>
        ) : null}
        {d.abstract ? (
          <p className="mt-1 truncate text-[11px] italic text-muted-foreground">
            {truncate(d.abstract, 120)}
          </p>
        ) : null}
      </div>
      {/* Desktop: inline action buttons */}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onDownload(d.id, d.filename)}
        title="Download .docx"
        className="hidden sm:inline-flex"
      >
        <Download className="mr-2 h-3 w-3" />
        .docx
      </Button>
      {d.canDelete ? (
        <Button
          variant="ghost"
          size="icon"
          className="hidden text-destructive hover:text-destructive sm:inline-flex"
          onClick={() => onDelete(d.id, d.title)}
          disabled={deletingId === d.id}
          title="Delete"
        >
          {deletingId === d.id ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Trash2 className="h-4 w-4" />
          )}
        </Button>
      ) : null}

      {/* Mobile: overflow menu */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="sm:hidden"
            aria-label="More actions"
            disabled={deletingId === d.id}
          >
            {deletingId === d.id ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <MoreVertical className="h-4 w-4" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onDownload(d.id, d.filename)}>
            <Download className="mr-2 h-3.5 w-3.5" />
            Download .docx
          </DropdownMenuItem>
          {d.canDelete ? (
            <DropdownMenuItem
              onSelect={() => onDelete(d.id, d.title)}
              disabled={deletingId === d.id}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="mr-2 h-3.5 w-3.5" />
              Delete
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  // Pagination unit differs per view: individual documents (date) vs.
  // newsletter groups (newsletter). Orphaned docs count as one trailing block.
  const newsletterBlocks =
    groupBy === "newsletter" && grouped
      ? [
          ...grouped.groups.map((g) => ({ kind: "group" as const, group: g })),
          ...(grouped.orphans.length > 0
            ? [{ kind: "orphans" as const, docs: grouped.orphans }]
            : []),
        ]
      : [];

  const totalItems = groupBy === "newsletter" ? newsletterBlocks.length : savedDocs.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / SAVED_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const sliceStart = (currentPage - 1) * SAVED_PAGE_SIZE;
  const sliceEnd = sliceStart + SAVED_PAGE_SIZE;
  const pageDocs = savedDocs.slice(sliceStart, sliceEnd);
  const pageBlocks = newsletterBlocks.slice(sliceStart, sliceEnd);

  // Bulk selection applies to what's visible on the current page. In newsletter
  // view a doc can appear in several groups, so dedupe by id before counting.
  const visibleDocs =
    groupBy === "newsletter"
      ? Array.from(
          new Map(
            pageBlocks
              .flatMap((b) => (b.kind === "group" ? b.group.docs : b.docs))
              .map((d) => [d.id, d] as const),
          ).values(),
        )
      : pageDocs;
  const selectableIds = visibleDocs.filter((d) => d.canDelete).map((d) => d.id);
  const allSelectableSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const someSelected = selected.size > 0 && !allSelectableSelected;

  function toggleAllVisible() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allSelectableSelected) selectableIds.forEach((id) => next.delete(id));
      else selectableIds.forEach((id) => next.add(id));
      return next;
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl tracking-tight">Saved translations</h2>
        <div className="flex items-center gap-3">
          <div className="flex rounded-sm border bg-card p-0.5">
            <button
              type="button"
              onClick={() => switchGroupBy("date")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs transition-colors",
                groupBy === "date" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Calendar className="h-3 w-3" strokeWidth={1.5} /> Date
            </button>
            <button
              type="button"
              onClick={() => switchGroupBy("newsletter")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs transition-colors",
                groupBy === "newsletter" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Mail className="h-3 w-3" strokeWidth={1.5} /> Newsletter
            </button>
          </div>
          <span className="text-xs text-muted-foreground">
            {savedDocs.length} document{savedDocs.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {savedDocs.length > 0 && (selectableIds.length > 0 || selected.size > 0) ? (
        <div className="flex items-center gap-3 rounded-md border bg-secondary/30 px-4 py-2">
          <label className="flex items-center gap-2">
            <Checkbox
              checked={allSelectableSelected ? true : someSelected ? "indeterminate" : false}
              onCheckedChange={toggleAllVisible}
              disabled={selectableIds.length === 0 || bulkDeleting}
              aria-label="Select all deletable documents on this page"
            />
            <span className="text-xs text-muted-foreground">
              {selected.size > 0 ? `${selected.size} selected` : "Select all"}
            </span>
          </label>
          {selected.size > 0 ? (
            <>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={bulkDelete}
                disabled={bulkDeleting}
              >
                {bulkDeleting ? (
                  <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                ) : (
                  <Trash2 className="mr-2 h-3 w-3" />
                )}
                Delete {selected.size}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto"
                onClick={() => setSelected(new Set())}
                disabled={bulkDeleting}
              >
                <X className="mr-1 h-3 w-3" /> Clear
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      {savedDocs.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Translate a document above and it'll appear here automatically.
          </CardContent>
        </Card>
      ) : groupBy === "date" || !grouped ? (
        <Card>
          <CardContent className="divide-y p-0">{pageDocs.map((d) => renderRow(d))}</CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {pageBlocks.map((block) =>
            block.kind === "group" ? (
              <div key={block.group.id} className="space-y-2">
                <p className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                  <Mail className="h-3 w-3" strokeWidth={1.5} />
                  {block.group.title}
                  <span className="text-foreground/40">·</span>
                  <span className="font-mono tabular-nums">{block.group.docs.length}</span>
                </p>
                <Card>
                  <CardContent className="divide-y p-0">
                    {block.group.docs.map((d) => renderRow(d, false))}
                  </CardContent>
                </Card>
              </div>
            ) : (
              <div key="__orphans__" className="space-y-2">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">
                  Not in any newsletter · {block.docs.length}
                </p>
                <Card>
                  <CardContent className="divide-y p-0">
                    {block.docs.map((d) => renderRow(d, false))}
                  </CardContent>
                </Card>
              </div>
            ),
          )}
        </div>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPage(currentPage - 1)}
            disabled={currentPage <= 1}
          >
            <ArrowLeft className="mr-1 h-3 w-3" /> Previous
          </Button>
          <span className="text-muted-foreground">
            Page {currentPage} / {totalPages}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPage(currentPage + 1)}
            disabled={currentPage >= totalPages}
          >
            Next <ArrowRight className="ml-1 h-3 w-3" />
          </Button>
        </div>
      ) : null}
    </section>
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

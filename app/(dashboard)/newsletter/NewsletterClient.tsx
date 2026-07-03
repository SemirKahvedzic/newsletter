"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Code2,
  Copy,
  CopyPlus,
  Download,
  FileText,
  Loader2,
  Mail,
  MessageSquare,
  MoreVertical,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { TonePreset } from "@prisma/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatDate, truncate } from "@/lib/utils";
import { LibraryImagePicker, type LibraryImage } from "@/components/social/LibraryImagePicker";
import { Image as ImageIcon } from "lucide-react";
import { DEFAULT_FOOTER_HTML } from "@/lib/services/newsletter-footer-default";

// Monaco can't run on the server (uses window/document); dynamic import avoids
// the SSR boundary and keeps the bundle out of the initial dashboard chunk.
const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false });

export type TranslatedDoc = {
  id: string;
  title: string;
  filename: string;
  abstract: string | null;
  translatedChars: number;
  createdAt: string;
  createdBy: string;
  isOwn: boolean;
};

export type SavedNewsletter = {
  id: string;
  title: string;
  intro: string;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  lastEditedBy: string | null;
  canDelete: boolean;
};

type Item = {
  documentId: string | null;
  title: string;
  summary: string;
  buttonText: string;
  imageUrl: string | null;
  linkUrl: string | null;
};

type EditorState = {
  newsletterId: string | null;
  title: string;
  subtitle: string;
  heroImageUrl: string | null;
  intro: string;
  introButtonText: string;
  introButtonUrl: string;
  items: Item[];
  footerHtml: string;
  createdBy: string | null;
  createdAt: string | null;
  lastEditedBy: string | null;
  updatedAt: string | null;
};

const LIMITS = {
  title: 80,
  subtitle: 60,
  intro: 1500,
  itemTitle: 70,
  summary: 1200,
  buttonText: 60,
} as const;

const DEFAULT_SUBTITLE = "Weekly News";

const REQUIRED = 5;

// How many saved newsletters to show per page.
const SAVED_PAGE_SIZE = 20;

const EMPTY_EDITOR: EditorState = {
  newsletterId: null,
  title: "",
  subtitle: DEFAULT_SUBTITLE,
  heroImageUrl: null,
  intro: "",
  introButtonText: "",
  introButtonUrl: "",
  items: [],
  footerHtml: "",
  createdBy: null,
  createdAt: null,
  lastEditedBy: null,
  updatedAt: null,
};

type ImagePickerTarget = { kind: "hero" } | { kind: "item"; index: number };

type Props = {
  tonePresets: TonePreset[];
  docs: TranslatedDoc[];
  savedNewsletters: SavedNewsletter[];
};

export function NewsletterClient({ tonePresets, docs, savedNewsletters }: Props) {
  const router = useRouter();
  const [tonePresetId, setTonePresetId] = useState<string | null>(null);

  // Picker state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);

  // Editor state
  const [editor, setEditor] = useState<EditorState>(EMPTY_EDITOR);
  const [snapshot, setSnapshot] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<ImagePickerTarget | null>(null);
  const [savedPage, setSavedPage] = useState(1);

  // Paginate the saved list client-side. currentPage is clamped so deleting the
  // last item on the final page can't strand the user on an empty page.
  const savedTotalPages = Math.max(1, Math.ceil(savedNewsletters.length / SAVED_PAGE_SIZE));
  const savedCurrentPage = Math.min(savedPage, savedTotalPages);
  const pagedNewsletters = savedNewsletters.slice(
    (savedCurrentPage - 1) * SAVED_PAGE_SIZE,
    savedCurrentPage * SAVED_PAGE_SIZE,
  );

  const editing = editor.items.length === REQUIRED;
  const editorKey = JSON.stringify(editor);
  const dirty = editing && snapshot !== "" && editorKey !== snapshot;

  function toggle(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= REQUIRED) {
        toast.error(`Pick exactly ${REQUIRED} stories — deselect one first.`);
        return prev;
      }
      return [...prev, id];
    });
  }

  function moveSelected(id: string, direction: -1 | 1) {
    setSelectedIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = prev.slice();
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }

  const selectedDocs = useMemo(() => {
    const map = new Map(docs.map((d) => [d.id, d]));
    return selectedIds.map((id) => map.get(id)).filter((d): d is TranslatedDoc => Boolean(d));
  }, [selectedIds, docs]);

  async function generate() {
    if (selectedIds.length !== REQUIRED) {
      toast.error(`Pick exactly ${REQUIRED} translated stories.`);
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch("/api/newsletters/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentIds: selectedIds, tonePresetId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generation failed");

      const items: Item[] = data.template.items.map((it: Item, i: number) => ({
        documentId: selectedIds[i],
        title: it.title,
        summary: it.summary,
        buttonText: it.buttonText,
        imageUrl: null,
        linkUrl: null,
      }));
      const next: EditorState = {
        newsletterId: null,
        title: `Roarington Newsletter — ${formatDate(new Date())}`,
        subtitle: DEFAULT_SUBTITLE,
        heroImageUrl: null,
        intro: data.template.intro,
        introButtonText: "",
        introButtonUrl: "",
        items,
        footerHtml: DEFAULT_FOOTER_HTML,
        createdBy: null,
        createdAt: null,
        lastEditedBy: null,
        updatedAt: null,
      };
      setEditor(next);
      setSnapshot(JSON.stringify(next));
      toast.success("Template generated");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setGenerating(false);
    }
  }

  async function saveNew() {
    setSaving(true);
    try {
      const res = await fetch("/api/newsletters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editor.title,
          subtitle: editor.subtitle?.trim() || null,
          heroImageUrl: editor.heroImageUrl || null,
          intro: editor.intro,
          introButtonText: editor.introButtonText.trim() || null,
          introButtonUrl: editor.introButtonUrl.trim() || null,
          footerHtml: editor.footerHtml.trim() || null,
          tonePresetId,
          items: editor.items,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      const next = { ...editor, newsletterId: data.newsletter.id };
      setEditor(next);
      setSnapshot(JSON.stringify(next));
      toast.success("Newsletter saved");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  async function saveChanges() {
    if (!editor.newsletterId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/newsletters/${editor.newsletterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editor.title,
          subtitle: editor.subtitle?.trim() || null,
          heroImageUrl: editor.heroImageUrl || null,
          intro: editor.intro,
          introButtonText: editor.introButtonText.trim() || null,
          introButtonUrl: editor.introButtonUrl.trim() || null,
          footerHtml: editor.footerHtml.trim() || null,
          items: editor.items,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      setSnapshot(JSON.stringify(editor));
      toast.success("Changes saved");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  async function regenerate() {
    if (selectedIds.length !== REQUIRED) {
      toast.error("Original selection of 5 stories is needed to regenerate.");
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch("/api/newsletters/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentIds: selectedIds, tonePresetId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generation failed");
      const items: Item[] = data.template.items.map((it: Item, i: number) => ({
        documentId: selectedIds[i],
        title: it.title,
        summary: it.summary,
        buttonText: it.buttonText,
        // Preserve any per-item image / link the user already picked
        imageUrl: editor.items[i]?.imageUrl ?? null,
        linkUrl: editor.items[i]?.linkUrl ?? null,
      }));
      setEditor((prev) => ({
        ...prev,
        intro: data.template.intro,
        items,
      }));
      toast.success("Regenerated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setGenerating(false);
    }
  }

  async function openSaved(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/newsletters/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      const n = data.newsletter;
      const items: Item[] = (n.items as Array<{
        documentId: string | null;
        title: string;
        summary: string;
        buttonText: string;
        imageUrl: string | null;
        linkUrl: string | null;
      }>).map((it) => ({
        documentId: it.documentId,
        title: it.title,
        summary: it.summary,
        buttonText: it.buttonText,
        imageUrl: it.imageUrl ?? null,
        linkUrl: it.linkUrl ?? null,
      }));
      const next: EditorState = {
        newsletterId: n.id,
        title: n.title,
        subtitle: n.subtitle ?? DEFAULT_SUBTITLE,
        heroImageUrl: n.heroImageUrl ?? null,
        intro: n.intro,
        introButtonText: n.introButtonText ?? "",
        introButtonUrl: n.introButtonUrl ?? "",
        items,
        footerHtml: n.footerHtml ?? "",
        createdBy: n.owner ? (n.owner.name ?? n.owner.email) : null,
        createdAt: n.createdAt ?? null,
        lastEditedBy: n.lastEditedBy ? (n.lastEditedBy.name ?? n.lastEditedBy.email) : null,
        updatedAt: n.updatedAt ?? null,
      };
      setEditor(next);
      setSnapshot(JSON.stringify(next));
      setSelectedIds(items.map((it) => it.documentId).filter((v): v is string => Boolean(v)));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusyId(null);
    }
  }

  async function cloneSaved(id: string) {
    setCloningId(id);
    try {
      const res = await fetch(`/api/newsletters/${id}/clone`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Clone failed");
      toast.success("Cloned — opening the copy");
      router.refresh();
      await openSaved(data.newsletter.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Clone failed");
    } finally {
      setCloningId(null);
    }
  }

  async function deleteSaved(id: string, title: string) {
    if (!confirm(`Delete "${title}"? This cannot be undone.`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/newsletters/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed");
      }
      if (editor.newsletterId === id) reset();
      toast.success("Deleted");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setDeletingId(null);
    }
  }

  async function downloadHtml(id: string, title: string) {
    try {
      const res = await fetch(`/api/newsletters/${id}/export`);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safe = title.replace(/[^a-z0-9-_ ]/gi, "").trim().replace(/\s+/g, "-") || "newsletter";
      a.href = url;
      a.download = `${safe}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  }

  async function copyAll() {
    try {
      const payload =
        `${editor.title}\n\nINTRO:\n${editor.intro}\n\n` +
        editor.items
          .map(
            (it, i) =>
              `--- ITEM ${i + 1} ---\nTITLE: ${it.title}\nSUMMARY: ${it.summary}\nBUTTON: ${it.buttonText}`,
          )
          .join("\n\n");
      await navigator.clipboard.writeText(payload);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Copy failed");
    }
  }

  function reset() {
    setEditor(EMPTY_EDITOR);
    setSnapshot("");
    setSelectedIds([]);
  }

  function updateItem(idx: number, patch: Partial<Item>) {
    setEditor((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  }

  function handlePicked(picked: LibraryImage[]) {
    const first = picked[0];
    if (!first || !pickerTarget) return;
    if (pickerTarget.kind === "hero") {
      setEditor((prev) => ({ ...prev, heroImageUrl: first.url }));
    } else {
      updateItem(pickerTarget.index, { imageUrl: first.url });
    }
  }

  // ──────────────────────────────────────────────────────────────────────
  // Render
  // ──────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-8">
      {editing ? (
        <EditorView
          editor={editor}
          dirty={dirty}
          saving={saving}
          generating={generating}
          selectedDocs={selectedDocs}
          onTitle={(v) => setEditor((p) => ({ ...p, title: v }))}
          onSubtitle={(v) => setEditor((p) => ({ ...p, subtitle: v }))}
          onIntro={(v) => setEditor((p) => ({ ...p, intro: v }))}
          onIntroButtonText={(v) => setEditor((p) => ({ ...p, introButtonText: v }))}
          onIntroButtonUrl={(v) => setEditor((p) => ({ ...p, introButtonUrl: v }))}
          onClearHero={() => setEditor((p) => ({ ...p, heroImageUrl: null }))}
          onPickHero={() => setPickerTarget({ kind: "hero" })}
          onPickItemImage={(i) => setPickerTarget({ kind: "item", index: i })}
          onClearItemImage={(i) => updateItem(i, { imageUrl: null })}
          onItemChange={updateItem}
          onFooterHtmlChange={(v) => setEditor((p) => ({ ...p, footerHtml: v }))}
          onSaveNew={saveNew}
          onSaveChanges={saveChanges}
          onRegenerate={regenerate}
          onCopy={copyAll}
          onDownload={() =>
            editor.newsletterId ? downloadHtml(editor.newsletterId, editor.title) : null
          }
          onClose={reset}
        />
      ) : (
        <PickerView
          docs={docs}
          selectedIds={selectedIds}
          tonePresets={tonePresets}
          tonePresetId={tonePresetId}
          setTonePresetId={setTonePresetId}
          onToggle={toggle}
          onMove={moveSelected}
          onGenerate={generate}
          generating={generating}
        />
      )}

      {/* Saved newsletters list */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl tracking-tight">Saved newsletters</h2>
          <span className="text-xs text-muted-foreground">
            {savedNewsletters.length} issue{savedNewsletters.length === 1 ? "" : "s"}
          </span>
        </div>
        {savedNewsletters.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Generate a newsletter above and it'll appear here automatically.
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="divide-y p-0">
              {pagedNewsletters.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 transition-colors",
                    editor.newsletterId === n.id ? "bg-champagne/10" : "",
                  )}
                >
                  <Mail className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => openSaved(n.id)}
                      disabled={busyId === n.id}
                      className="block w-full truncate text-left text-sm font-medium hover:underline disabled:opacity-60"
                      title="Open in editor"
                    >
                      {n.title}
                    </button>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {n.itemCount} item{n.itemCount === 1 ? "" : "s"} · Created by {n.createdBy} · {formatDate(n.createdAt)}
                      {n.lastEditedBy && n.updatedAt !== n.createdAt
                        ? ` · Last edited by ${n.lastEditedBy} · ${formatDate(n.updatedAt)}`
                        : ""}
                    </p>
                    {n.intro ? (
                      <p className="mt-1 truncate text-[11px] italic text-muted-foreground">
                        {truncate(n.intro, 140)}
                      </p>
                    ) : null}
                  </div>
                  {busyId === n.id ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  ) : null}

                  {/* Desktop: inline action buttons */}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => router.push(`/newsletter/${n.id}`)}
                    title="Open review (comments + preview links)"
                    className="hidden sm:inline-flex"
                  >
                    <MessageSquare className="mr-2 h-3 w-3" />
                    Review
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => cloneSaved(n.id)}
                    disabled={cloningId === n.id}
                    title="Clone as a new draft (keeps template, comments and preview links are not copied)"
                    className="hidden sm:inline-flex"
                  >
                    {cloningId === n.id ? (
                      <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                    ) : (
                      <CopyPlus className="mr-2 h-3 w-3" />
                    )}
                    Clone
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => downloadHtml(n.id, n.title)}
                    title="Download HTML"
                    className="hidden sm:inline-flex"
                  >
                    <Download className="mr-2 h-3 w-3" />
                    .html
                  </Button>
                  {n.canDelete ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="hidden text-destructive hover:text-destructive sm:inline-flex"
                      onClick={() => deleteSaved(n.id, n.title)}
                      disabled={deletingId === n.id}
                      title="Delete"
                    >
                      {deletingId === n.id ? (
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
                        disabled={deletingId === n.id || cloningId === n.id}
                      >
                        {deletingId === n.id || cloningId === n.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <MoreVertical className="h-4 w-4" />
                        )}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => router.push(`/newsletter/${n.id}`)}>
                        <MessageSquare className="mr-2 h-3.5 w-3.5" />
                        Review
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => cloneSaved(n.id)}
                        disabled={cloningId === n.id}
                      >
                        <CopyPlus className="mr-2 h-3.5 w-3.5" />
                        Clone
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => downloadHtml(n.id, n.title)}>
                        <Download className="mr-2 h-3.5 w-3.5" />
                        Download .html
                      </DropdownMenuItem>
                      {n.canDelete ? (
                        <DropdownMenuItem
                          onSelect={() => deleteSaved(n.id, n.title)}
                          disabled={deletingId === n.id}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 className="mr-2 h-3.5 w-3.5" />
                          Delete
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {savedTotalPages > 1 ? (
          <div className="flex items-center justify-between text-sm">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSavedPage(savedCurrentPage - 1)}
              disabled={savedCurrentPage <= 1}
            >
              <ArrowLeft className="mr-1 h-3 w-3" /> Previous
            </Button>
            <span className="text-muted-foreground">
              Page {savedCurrentPage} / {savedTotalPages}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSavedPage(savedCurrentPage + 1)}
              disabled={savedCurrentPage >= savedTotalPages}
            >
              Next <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
          </div>
        ) : null}
      </section>

      <LibraryImagePicker
        open={pickerTarget !== null}
        onOpenChange={(o) => {
          if (!o) setPickerTarget(null);
        }}
        maxSelectable={1}
        onPick={handlePicked}
      />
    </div>
  );
}

// ─── Picker ──────────────────────────────────────────────────────────────

function PickerView({
  docs,
  selectedIds,
  tonePresets,
  tonePresetId,
  setTonePresetId,
  onToggle,
  onMove,
  onGenerate,
  generating,
}: {
  docs: TranslatedDoc[];
  selectedIds: string[];
  tonePresets: TonePreset[];
  tonePresetId: string | null;
  setTonePresetId: (id: string | null) => void;
  onToggle: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onGenerate: () => void;
  generating: boolean;
}) {
  const ready = selectedIds.length === REQUIRED;

  if (docs.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          You don't have any translated documents yet. Translate at least {REQUIRED} stories first.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Step 1</p>
              <h2 className="font-display text-xl tracking-tight">Pick {REQUIRED} stories</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Click the checkboxes in the order you want them in the email. Use the arrows to reorder.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "rounded-sm border px-3 py-1 text-xs font-mono tabular-nums",
                  ready ? "border-champagne/60 bg-champagne/10 text-foreground" : "text-muted-foreground",
                )}
              >
                {selectedIds.length} / {REQUIRED}
              </span>
              <Button onClick={onGenerate} disabled={!ready || generating}>
                {generating ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="mr-2 h-4 w-4" />
                )}
                Generate template
              </Button>
            </div>
          </div>

          {tonePresets.length > 1 ? (
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_220px]">
              <div>
                <Label>Voice (optional)</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tone preset for the intro and per-story copy.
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
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="divide-y p-0">
          {docs.map((d) => {
            const idx = selectedIds.indexOf(d.id);
            const picked = idx !== -1;
            return (
              <div
                key={d.id}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 transition-colors",
                  picked ? "bg-champagne/10" : "",
                )}
              >
                <Checkbox
                  checked={picked}
                  onCheckedChange={() => onToggle(d.id)}
                  aria-label={`Select ${d.title}`}
                />
                <FileText className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">
                      {picked ? (
                        <span className="mr-2 inline-block rounded-sm bg-champagne/40 px-1.5 py-0.5 text-[10px] font-mono">
                          #{idx + 1}
                        </span>
                      ) : null}
                      {d.title}
                    </p>
                    {!d.isOwn ? (
                      <span className="shrink-0 rounded-sm bg-stone-200 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-stone-700">
                        by {d.createdBy}
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {d.filename} · {d.translatedChars.toLocaleString()} chars · {formatDate(d.createdAt)}
                  </p>
                  {d.abstract ? (
                    <p className="mt-1 truncate text-[11px] italic text-muted-foreground">
                      {truncate(d.abstract, 120)}
                    </p>
                  ) : null}
                </div>
                {picked ? (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Move up"
                      disabled={idx === 0}
                      onClick={() => onMove(d.id, -1)}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Move down"
                      disabled={idx === selectedIds.length - 1}
                      onClick={() => onMove(d.id, 1)}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Editor ──────────────────────────────────────────────────────────────

function EditorView({
  editor,
  dirty,
  saving,
  generating,
  selectedDocs,
  onTitle,
  onSubtitle,
  onIntro,
  onIntroButtonText,
  onIntroButtonUrl,
  onClearHero,
  onPickHero,
  onPickItemImage,
  onClearItemImage,
  onItemChange,
  onFooterHtmlChange,
  onSaveNew,
  onSaveChanges,
  onRegenerate,
  onCopy,
  onDownload,
  onClose,
}: {
  editor: EditorState;
  dirty: boolean;
  saving: boolean;
  generating: boolean;
  selectedDocs: TranslatedDoc[];
  onTitle: (v: string) => void;
  onSubtitle: (v: string) => void;
  onIntro: (v: string) => void;
  onIntroButtonText: (v: string) => void;
  onIntroButtonUrl: (v: string) => void;
  onClearHero: () => void;
  onPickHero: () => void;
  onPickItemImage: (idx: number) => void;
  onClearItemImage: (idx: number) => void;
  onItemChange: (idx: number, patch: Partial<Item>) => void;
  onFooterHtmlChange: (v: string) => void;
  onSaveNew: () => void;
  onSaveChanges: () => void;
  onRegenerate: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onClose: () => void;
}) {
  const saved = editor.newsletterId !== null;
  const [isNarrow, setIsNarrow] = useState(false);
  useEffect(() => {
    // Monaco's chrome (line numbers, gutter, scrollbars) is unusable on touch.
    // Fall back to a plain textarea when the viewport can't accommodate it.
    const mq = window.matchMedia("(max-width: 767px)");
    setIsNarrow(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsNarrow(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-champagne/10 px-4 py-3">
        <div className="flex items-center gap-3">
          <Sparkles className="h-5 w-5 text-champagne" strokeWidth={1.5} />
          <div>
            <p className="font-medium">Newsletter template</p>
            <p className="text-xs text-muted-foreground">
              {editor.items.length} stories · {saved ? (dirty ? "unsaved changes" : "saved") : "draft"}
            </p>
            {editor.createdBy ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Created by {editor.createdBy}
                {editor.createdAt ? ` · ${formatDate(editor.createdAt)}` : ""}
                {editor.lastEditedBy && editor.updatedAt && editor.updatedAt !== editor.createdAt
                  ? ` · Last edited by ${editor.lastEditedBy} · ${formatDate(editor.updatedAt)}`
                  : ""}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={onRegenerate} disabled={generating} title="Regenerate">
            {generating ? (
              <Loader2 className="h-3 w-3 animate-spin sm:mr-2" />
            ) : (
              <RefreshCw className="h-3 w-3 sm:mr-2" />
            )}
            <span className="hidden sm:inline">Regenerate</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={onCopy} title="Copy all">
            <Copy className="h-3 w-3 sm:mr-2" />
            <span className="hidden sm:inline">Copy all</span>
          </Button>
          {!saved ? (
            <Button onClick={onSaveNew} disabled={saving} title="Save newsletter">
              {saving ? <Loader2 className="h-4 w-4 animate-spin sm:mr-2" /> : <Save className="h-4 w-4 sm:mr-2" />}
              <span className="hidden sm:inline">Save newsletter</span>
            </Button>
          ) : (
            <>
              {dirty ? (
                <Button variant="outline" size="sm" onClick={onSaveChanges} disabled={saving} title="Save changes">
                  {saving ? <Loader2 className="h-3 w-3 animate-spin sm:mr-2" /> : <Save className="h-3 w-3 sm:mr-2" />}
                  <span className="hidden sm:inline">Save changes</span>
                </Button>
              ) : null}
              <Button onClick={onDownload} title="Download HTML">
                <Download className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Download HTML</span>
              </Button>
            </>
          )}
          <Button variant="ghost" size="icon" onClick={onClose} title="Close editor">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <p className="eyebrow">Header</p>
          <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
            <div className="space-y-2">
              <Label>Newsletter title</Label>
              <Input value={editor.title} onChange={(e) => onTitle(e.target.value)} maxLength={LIMITS.title + 20} />
            </div>
            <div className="space-y-2">
              <Label>Subtitle pill</Label>
              <Input
                value={editor.subtitle}
                onChange={(e) => onSubtitle(e.target.value)}
                maxLength={LIMITS.subtitle}
                placeholder={DEFAULT_SUBTITLE}
              />
            </div>
          </div>

          <ImageField
            label="Hero banner image (renders at 600×300 in email)"
            url={editor.heroImageUrl}
            onPick={onPickHero}
            onClear={onClearHero}
            aspect="2/1"
          />

          <CharField
            label="Intro"
            hint="3–5 sentences. Sets the mood for the issue."
            limit={LIMITS.intro}
            value={editor.intro}
            onChange={onIntro}
            multiline
            rows={5}
          />

          <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
            <CharField
              label="Intro button text (optional)"
              limit={LIMITS.buttonText}
              value={editor.introButtonText}
              onChange={onIntroButtonText}
            />
            <div className="space-y-2">
              <Label>Intro button URL</Label>
              <Input
                type="url"
                value={editor.introButtonUrl}
                onChange={(e) => onIntroButtonUrl(e.target.value)}
                placeholder="https://www.roarington.com/…"
                maxLength={2000}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <p className="eyebrow">Stories</p>
        {editor.items.map((it, i) => {
          const source = selectedDocs[i];
          return (
            <Card key={i}>
              <CardContent className="space-y-3 pt-6">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    <span className="mr-2 inline-block rounded-sm bg-champagne/40 px-1.5 py-0.5 font-mono text-[10px]">
                      #{i + 1}
                    </span>
                    {source ? `Source: ${source.title}` : "Source: (unlinked)"}
                  </p>
                </div>

                <ImageField
                  label="Story image (renders at 600×300 in email)"
                  url={it.imageUrl}
                  onPick={() => onPickItemImage(i)}
                  onClear={() => onClearItemImage(i)}
                  aspect="2/1"
                />

                <CharField
                  label="Title"
                  value={it.title}
                  onChange={(v) => onItemChange(i, { title: v })}
                />
                <CharField
                  label="Summary"
                  hint="Paragraph or two of editorial body. Blank lines separate paragraphs in the rendered email."
                  limit={LIMITS.summary}
                  value={it.summary}
                  onChange={(v) => onItemChange(i, { summary: v })}
                  multiline
                  rows={5}
                />

                <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
                  <CharField
                    label="Button text"
                    limit={LIMITS.buttonText}
                    value={it.buttonText}
                    onChange={(v) => onItemChange(i, { buttonText: v })}
                  />
                  <div className="space-y-2">
                    <Label>Button link URL</Label>
                    <Input
                      type="url"
                      value={it.linkUrl ?? ""}
                      onChange={(e) => onItemChange(i, { linkUrl: e.target.value || null })}
                      placeholder="https://www.roarington.com/…"
                      maxLength={2000}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardContent className="space-y-3 pt-6">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <p className="eyebrow">Footer & featured block (HTML)</p>
              <p className="text-[11px] text-muted-foreground">
                Free-form HTML rendered below the stories. Replaces the default featured + footer.
                Leave blank to use the auto-generated footer.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                if (editor.footerHtml.trim() && !confirm("Replace current footer HTML with the default template?")) return;
                onFooterHtmlChange(DEFAULT_FOOTER_HTML);
              }}
              title="Replace with default template"
            >
              <RotateCcw className="mr-2 h-3 w-3" />
              Load default
            </Button>
          </div>

          <div className="overflow-hidden rounded-md border">
            <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Code2 className="h-3 w-3" /> HTML
              </span>
              <span>{editor.footerHtml.length.toLocaleString()} chars</span>
            </div>
            {isNarrow ? (
              <Textarea
                value={editor.footerHtml}
                onChange={(e) => onFooterHtmlChange(e.target.value)}
                rows={16}
                spellCheck={false}
                className="rounded-none border-0 font-mono text-[13px] focus-visible:ring-0"
                placeholder="<div>…custom footer HTML…</div>"
              />
            ) : (
              <MonacoEditor
                height="420px"
                defaultLanguage="html"
                value={editor.footerHtml}
                onChange={(v) => onFooterHtmlChange(v ?? "")}
                theme="vs"
                options={{
                  minimap: { enabled: false },
                  fontSize: 13,
                  wordWrap: "on",
                  lineNumbers: "on",
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 2,
                }}
              />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ImageField({
  label,
  url,
  onPick,
  onClear,
  aspect,
}: {
  label: string;
  url: string | null;
  onPick: () => void;
  onClear: () => void;
  aspect: string;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {url ? (
        <div className="space-y-2">
          <div
            className="relative w-full overflow-hidden rounded-md border bg-muted"
            style={{ aspectRatio: aspect }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="h-full w-full object-cover" />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onPick}>
              <ImageIcon className="mr-2 h-3.5 w-3.5" /> Replace
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={onClear}>
              <X className="mr-2 h-3.5 w-3.5" /> Remove
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={onPick}>
          <ImageIcon className="mr-2 h-3.5 w-3.5" /> Pick image from library
        </Button>
      )}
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
  rows = 2,
}: {
  label: string;
  hint?: string;
  limit?: number;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  rows?: number;
}) {
  const len = value.length;
  const over = limit !== undefined && len > limit;
  const warn = limit !== undefined && !over && len > limit * 0.9;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <Label>{label}</Label>
        {limit !== undefined ? (
          <span
            className={cn(
              "font-mono text-[11px] tabular-nums",
              over ? "text-destructive" : warn ? "text-amber-600 dark:text-amber-500" : "text-muted-foreground",
            )}
          >
            {len}/{limit}
          </span>
        ) : null}
      </div>
      {multiline ? (
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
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

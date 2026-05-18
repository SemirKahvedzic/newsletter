"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  FileText,
  FolderOpen,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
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
import { cn, formatDate, truncate } from "@/lib/utils";

export type TranslatedDoc = {
  id: string;
  title: string;
  filename: string;
  abstract: string | null;
  translatedChars: number;
  createdAt: string;
};

export type SavedNewsletter = {
  id: string;
  title: string;
  intro: string;
  itemCount: number;
  createdAt: string;
};

type Item = {
  documentId: string | null;
  title: string;
  summary: string;
  buttonText: string;
};

type EditorState = {
  newsletterId: string | null;
  title: string;
  intro: string;
  items: Item[];
};

const LIMITS = {
  title: 80,
  intro: 500,
  itemTitle: 70,
  summary: 280,
  buttonText: 25,
} as const;

const REQUIRED = 5;

const EMPTY_EDITOR: EditorState = {
  newsletterId: null,
  title: "",
  intro: "",
  items: [],
};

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
      }));
      const next: EditorState = {
        newsletterId: null,
        title: `Roarington Newsletter — ${formatDate(new Date())}`,
        intro: data.template.intro,
        items,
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
          intro: editor.intro,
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
          intro: editor.intro,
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
      const items: Item[] = (n.items as Array<{ documentId: string | null; title: string; summary: string; buttonText: string }>).map(
        (it) => ({
          documentId: it.documentId,
          title: it.title,
          summary: it.summary,
          buttonText: it.buttonText,
        }),
      );
      const next: EditorState = {
        newsletterId: n.id,
        title: n.title,
        intro: n.intro,
        items,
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
          onIntro={(v) => setEditor((p) => ({ ...p, intro: v }))}
          onItemChange={updateItem}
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
              {savedNewsletters.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 transition-colors",
                    editor.newsletterId === n.id ? "bg-champagne/10" : "",
                  )}
                >
                  <Mail className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{n.title}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {n.itemCount} item{n.itemCount === 1 ? "" : "s"} · {formatDate(n.createdAt)}
                    </p>
                    {n.intro ? (
                      <p className="mt-1 truncate text-[11px] italic text-muted-foreground">
                        {truncate(n.intro, 140)}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openSaved(n.id)}
                    disabled={busyId === n.id}
                    title="Open in editor"
                  >
                    {busyId === n.id ? (
                      <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                    ) : (
                      <FolderOpen className="mr-2 h-3 w-3" />
                    )}
                    Open
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => router.push(`/newsletter/${n.id}`)}
                    title="Open review (comments + preview links)"
                  >
                    <MessageSquare className="mr-2 h-3 w-3" />
                    Review
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => downloadHtml(n.id, n.title)}
                    title="Download HTML"
                  >
                    <Download className="mr-2 h-3 w-3" />
                    .html
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive"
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
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </section>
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
                  <p className="truncate text-sm font-medium">
                    {picked ? (
                      <span className="mr-2 inline-block rounded-sm bg-champagne/40 px-1.5 py-0.5 text-[10px] font-mono">
                        #{idx + 1}
                      </span>
                    ) : null}
                    {d.title}
                  </p>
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
  onIntro,
  onItemChange,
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
  onIntro: (v: string) => void;
  onItemChange: (idx: number, patch: Partial<Item>) => void;
  onSaveNew: () => void;
  onSaveChanges: () => void;
  onRegenerate: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onClose: () => void;
}) {
  const saved = editor.newsletterId !== null;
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
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onRegenerate} disabled={generating}>
            {generating ? (
              <Loader2 className="mr-2 h-3 w-3 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-3 w-3" />
            )}
            Regenerate
          </Button>
          <Button variant="ghost" size="sm" onClick={onCopy}>
            <Copy className="mr-2 h-3 w-3" /> Copy all
          </Button>
          {!saved ? (
            <Button onClick={onSaveNew} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save newsletter
            </Button>
          ) : (
            <>
              {dirty ? (
                <Button variant="outline" size="sm" onClick={onSaveChanges} disabled={saving}>
                  {saving ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <Save className="mr-2 h-3 w-3" />}
                  Save changes
                </Button>
              ) : null}
              <Button onClick={onDownload}>
                <Download className="mr-2 h-4 w-4" /> Download HTML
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
          <div className="space-y-2">
            <Label>Newsletter title</Label>
            <Input value={editor.title} onChange={(e) => onTitle(e.target.value)} maxLength={LIMITS.title + 20} />
          </div>
          <CharField
            label="Intro"
            hint="3–5 sentences. Sets the mood for the issue."
            limit={LIMITS.intro}
            value={editor.intro}
            onChange={onIntro}
            multiline
            rows={4}
          />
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
                <CharField
                  label="Title"
                  limit={LIMITS.itemTitle}
                  value={it.title}
                  onChange={(v) => onItemChange(i, { title: v })}
                />
                <CharField
                  label="Summary (2–3 sentences)"
                  limit={LIMITS.summary}
                  value={it.summary}
                  onChange={(v) => onItemChange(i, { summary: v })}
                  multiline
                  rows={3}
                />
                <CharField
                  label="Button text"
                  limit={LIMITS.buttonText}
                  value={it.buttonText}
                  onChange={(v) => onItemChange(i, { buttonText: v })}
                />
              </CardContent>
            </Card>
          );
        })}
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
  rows = 2,
}: {
  label: string;
  hint?: string;
  limit: number;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  rows?: number;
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
            over ? "text-destructive" : warn ? "text-amber-600 dark:text-amber-500" : "text-muted-foreground",
          )}
        >
          {len}/{limit}
        </span>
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

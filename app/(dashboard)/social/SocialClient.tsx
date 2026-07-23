"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Facebook,
  Hash,
  ImagePlus,
  Images,
  Instagram,
  Linkedin,
  Loader2,
  RefreshCw,
  Save,
  Share2,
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { cn, formatDate, truncate } from "@/lib/utils";
import { normalizeTypography } from "@/lib/text/typography";
import { LibraryImagePicker, type LibraryImage } from "@/components/social/LibraryImagePicker";
import {
  FacebookPreview,
  InstagramPreview,
  LinkedInPreview,
} from "@/components/social/PlatformPreview";

export type TranslatedDoc = {
  id: string;
  title: string;
  filename: string;
  abstract: string | null;
  // Unified social copy generated at translation time — the Social page pulls
  // this in instead of re-generating.
  socialText: string | null;
  socialHashtags: string | null;
  translatedChars: number;
  createdAt: string;
  createdBy: string;
  isOwn: boolean;
};

export type SavedSocialPost = {
  id: string;
  sourceTitle: string;
  hasLinkedin: boolean;
  hasInstagram: boolean;
  hasFacebook: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  lastEditedBy: string | null;
  canDelete: boolean;
};

type Platform = "linkedin" | "instagram" | "facebook";

type PlatformContent = {
  body: string;
  tags: string; // space-separated hashtag string for direct paste
  images: LibraryImage[];
};

type EditorState = {
  postId: string | null;
  documentId: string | null;
  sourceTitle: string;
  linkedin: PlatformContent | null;
  instagram: PlatformContent | null;
  facebook: PlatformContent | null;
  createdBy: string | null;
  createdAt: string | null;
  lastEditedBy: string | null;
  updatedAt: string | null;
};

const EMPTY_EDITOR: EditorState = {
  postId: null,
  documentId: null,
  sourceTitle: "",
  linkedin: null,
  instagram: null,
  facebook: null,
  createdBy: null,
  createdAt: null,
  lastEditedBy: null,
  updatedAt: null,
};

const PLATFORM_META: Record<
  Platform,
  { label: string; Icon: typeof Linkedin; bodyHint: string; tagsHint: string }
> = {
  linkedin: {
    label: "LinkedIn",
    Icon: Linkedin,
    bodyHint: "Professional, considered. 400–500 chars (hard cap 500).",
    tagsHint: "3–5 PascalCase tags, e.g. #LuxuryAutomotive #Ferrari",
  },
  instagram: {
    label: "Instagram",
    Icon: Instagram,
    bodyHint: "Editorial, sensory, single short paragraph. 150–300 chars.",
    tagsHint: "8–15 lowercase tags, e.g. #ferrari296 #luxurycars",
  },
  facebook: {
    label: "Facebook",
    Icon: Facebook,
    bodyHint: "Conversational, 1–2 short paragraphs. 200–500 chars.",
    tagsHint: "2–3 PascalCase tags, e.g. #LuxuryCars #Roarington",
  },
};

const ALL_PLATFORMS: Platform[] = ["linkedin", "instagram", "facebook"];

// How many saved posts to show per page.
const SAVED_PAGE_SIZE = 20;

function normalizeImages(raw: unknown): LibraryImage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is LibraryImage => {
      if (!x || typeof x !== "object") return false;
      const obj = x as Record<string, unknown>;
      return typeof obj.key === "string" && typeof obj.url === "string";
    })
    .map((x) => ({ key: x.key, url: x.url }));
}

function serializePlatform(content: PlatformContent | null) {
  if (!content) return null;
  return {
    body: content.body,
    tags: content.tags,
    images: content.images.map((i) => ({ key: i.key, url: i.url })),
  };
}

type Props = {
  tonePresets: TonePreset[];
  docs: TranslatedDoc[];
  savedPosts: SavedSocialPost[];
};

export function SocialClient({ tonePresets, docs, savedPosts }: Props) {
  const router = useRouter();
  const [tonePresetId, setTonePresetId] = useState<string | null>(null);

  // Picker state
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [platforms, setPlatforms] = useState<Set<Platform>>(new Set(ALL_PLATFORMS));
  const [generating, setGenerating] = useState(false);

  // Editor state
  const [editor, setEditor] = useState<EditorState>(EMPTY_EDITOR);
  const [snapshot, setSnapshot] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [savedPage, setSavedPage] = useState(1);

  // Paginate the saved list client-side. currentPage is clamped so deleting the
  // last item on the final page can't strand the user on an empty page.
  const savedTotalPages = Math.max(1, Math.ceil(savedPosts.length / SAVED_PAGE_SIZE));
  const savedCurrentPage = Math.min(savedPage, savedTotalPages);
  const pagedPosts = savedPosts.slice(
    (savedCurrentPage - 1) * SAVED_PAGE_SIZE,
    savedCurrentPage * SAVED_PAGE_SIZE,
  );

  const editing =
    editor.linkedin !== null || editor.instagram !== null || editor.facebook !== null;
  const editorKey = JSON.stringify(editor);
  const dirty = editing && snapshot !== "" && editorKey !== snapshot;

  function togglePlatform(p: Platform) {
    setPlatforms((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  }

  // Build an editor state from the single unified caption + hashtags, filling
  // the target platforms with the same copy. When replaceEditor is true the
  // targets are the picker's platform selection (fresh draft); otherwise they
  // are the platforms already present in the editor (regenerate in place).
  function buildUnifiedEditor(
    prev: EditorState,
    text: string,
    tags: string,
    replaceEditor: boolean,
    documentId: string,
    sourceTitle: string,
  ): EditorState {
    const targets: Platform[] = replaceEditor
      ? Array.from(platforms)
      : ALL_PLATFORMS.filter((p) => prev[p] !== null);
    const next: EditorState = {
      postId: replaceEditor ? null : prev.postId,
      documentId,
      sourceTitle,
      linkedin: replaceEditor ? null : prev.linkedin,
      instagram: replaceEditor ? null : prev.instagram,
      facebook: replaceEditor ? null : prev.facebook,
      createdBy: replaceEditor ? null : prev.createdBy,
      createdAt: replaceEditor ? null : prev.createdAt,
      lastEditedBy: replaceEditor ? null : prev.lastEditedBy,
      updatedAt: replaceEditor ? null : prev.updatedAt,
    };
    for (const p of targets) {
      const keepImages = !replaceEditor && prev[p] ? prev[p]!.images : [];
      next[p] = { body: text, tags, images: keepImages };
    }
    return next;
  }

  // Picker "Generate": pull the caption already generated at translation time —
  // no Claude call. Older docs without a stored caption fall back to a fresh
  // generation.
  function pullFromDoc(replaceEditor = true) {
    if (!selectedDocId) {
      toast.error("Pick a translated story first.");
      return;
    }
    if (platforms.size === 0) {
      toast.error("Pick at least one platform.");
      return;
    }
    const doc = docs.find((d) => d.id === selectedDocId);
    if (!doc) {
      toast.error("Story not found.");
      return;
    }
    if (!doc.socialText) {
      // No pre-generated caption (older document) — generate one now.
      void regenerateSocial(replaceEditor);
      return;
    }
    const next = buildUnifiedEditor(
      editor,
      doc.socialText,
      doc.socialHashtags ?? "",
      replaceEditor,
      doc.id,
      doc.title,
    );
    setEditor(next);
    if (replaceEditor) setSnapshot(JSON.stringify(next));
    toast.success("Pulled from translation");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Regenerate a fresh caption via Claude (editor "Regenerate", or fallback for
  // docs that have no stored caption yet). This does not overwrite the stored
  // caption on the document — it stays in the editor until saved.
  async function regenerateSocial(replaceEditor = true) {
    const documentId = editor.documentId ?? selectedDocId;
    if (!documentId) {
      toast.error("Pick a translated story first.");
      return;
    }
    const targetCount = replaceEditor
      ? platforms.size
      : ALL_PLATFORMS.filter((p) => editor[p] !== null).length;
    if (targetCount === 0) {
      toast.error("Pick at least one platform.");
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch("/api/translate-document/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, tonePresetId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generation failed");
      const doc = docs.find((d) => d.id === documentId);
      const sourceTitle = doc?.title ?? editor.sourceTitle;
      const tags = (data.social.hashtags as string[]).join(" ");
      const next = buildUnifiedEditor(editor, data.social.text, tags, replaceEditor, documentId, sourceTitle);
      setEditor(next);
      if (replaceEditor) setSnapshot(JSON.stringify(next));
      toast.success("Regenerated");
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
      const res = await fetch("/api/social-posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceTitle: editor.sourceTitle,
          documentId: editor.documentId,
          tonePresetId,
          linkedin: serializePlatform(editor.linkedin),
          instagram: serializePlatform(editor.instagram),
          facebook: serializePlatform(editor.facebook),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      const next = { ...editor, postId: data.post.id };
      setEditor(next);
      setSnapshot(JSON.stringify(next));
      toast.success("Saved");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  async function saveChanges() {
    if (!editor.postId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/social-posts/${editor.postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceTitle: editor.sourceTitle,
          linkedin: serializePlatform(editor.linkedin),
          instagram: serializePlatform(editor.instagram),
          facebook: serializePlatform(editor.facebook),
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

  async function openSaved(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/social-posts/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      const p = data.post;
      const next: EditorState = {
        postId: p.id,
        documentId: p.documentId ?? null,
        sourceTitle: p.sourceTitle,
        linkedin: p.linkedinBody
          ? { body: p.linkedinBody, tags: p.linkedinTags ?? "", images: normalizeImages(p.linkedinImages) }
          : null,
        instagram: p.instagramBody
          ? { body: p.instagramBody, tags: p.instagramTags ?? "", images: normalizeImages(p.instagramImages) }
          : null,
        facebook: p.facebookBody
          ? { body: p.facebookBody, tags: p.facebookTags ?? "", images: normalizeImages(p.facebookImages) }
          : null,
        createdBy: p.owner ? (p.owner.name ?? p.owner.email) : null,
        createdAt: p.createdAt ?? null,
        lastEditedBy: p.lastEditedBy ? (p.lastEditedBy.name ?? p.lastEditedBy.email) : null,
        updatedAt: p.updatedAt ?? null,
      };
      setEditor(next);
      setSnapshot(JSON.stringify(next));
      if (p.documentId) setSelectedDocId(p.documentId);
      const ps = new Set<Platform>();
      if (next.linkedin) ps.add("linkedin");
      if (next.instagram) ps.add("instagram");
      if (next.facebook) ps.add("facebook");
      if (ps.size > 0) setPlatforms(ps);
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
      const res = await fetch(`/api/social-posts/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed");
      }
      if (editor.postId === id) reset();
      toast.success("Deleted");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setDeletingId(null);
    }
  }

  async function downloadTxt(postId: string, platform: Platform, title: string) {
    try {
      const res = await fetch(`/api/social-posts/${postId}/export?platform=${platform}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Download failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safe = title.replace(/[^a-z0-9-_ ]/gi, "").trim().replace(/\s+/g, "-") || "social";
      a.href = url;
      a.download = `${safe}-${platform}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  }

  async function copyPlatform(p: Platform) {
    const content = editor[p];
    if (!content) return;
    const payload = content.tags ? `${content.body}\n\n${content.tags}` : content.body;
    try {
      await navigator.clipboard.writeText(payload);
      toast.success(`${PLATFORM_META[p].label} post copied`);
    } catch {
      toast.error("Copy failed");
    }
  }

  async function copyShareLink() {
    if (!editor.postId) return;
    const url = `${window.location.origin}/share/social/${editor.postId}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Share link copied");
    } catch {
      toast.error("Copy failed");
    }
  }

  function reset() {
    setEditor(EMPTY_EDITOR);
    setSnapshot("");
  }

  function setPlatformContent(p: Platform, patch: Partial<PlatformContent> | null) {
    setEditor((prev) => {
      if (patch === null) return { ...prev, [p]: null };
      const current = prev[p] ?? { body: "", tags: "", images: [] };
      return { ...prev, [p]: { ...current, ...patch } };
    });
  }

  function addImages(p: Platform, picked: LibraryImage[]) {
    setEditor((prev) => {
      const current = prev[p] ?? { body: "", tags: "", images: [] };
      const existing = new Set(current.images.map((i) => i.key));
      const merged = [...current.images, ...picked.filter((i) => !existing.has(i.key))].slice(0, 10);
      return { ...prev, [p]: { ...current, images: merged } };
    });
  }

  function removeImage(p: Platform, key: string) {
    setEditor((prev) => {
      const current = prev[p];
      if (!current) return prev;
      return { ...prev, [p]: { ...current, images: current.images.filter((i) => i.key !== key) } };
    });
  }

  function moveImage(p: Platform, key: string, direction: -1 | 1) {
    setEditor((prev) => {
      const current = prev[p];
      if (!current) return prev;
      const idx = current.images.findIndex((i) => i.key === key);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= current.images.length) return prev;
      const next = [...current.images];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, [p]: { ...current, images: next } };
    });
  }

  const sourceDoc = useMemo(
    () => docs.find((d) => d.id === selectedDocId) ?? null,
    [docs, selectedDocId],
  );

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
          onSourceTitle={(v) => setEditor((prev) => ({ ...prev, sourceTitle: v }))}
          onPlatformChange={setPlatformContent}
          onAddImages={addImages}
          onRemoveImage={removeImage}
          onMoveImage={moveImage}
          onSaveNew={saveNew}
          onSaveChanges={saveChanges}
          onRegenerate={() => regenerateSocial(false)}
          onCopy={copyPlatform}
          onDownload={(p) =>
            editor.postId
              ? downloadTxt(editor.postId, p, editor.sourceTitle)
              : toast.error("Save first to download .txt")
          }
          onCopyShareLink={copyShareLink}
          onClose={reset}
        />
      ) : (
        <PickerView
          docs={docs}
          selectedDocId={selectedDocId}
          setSelectedDocId={setSelectedDocId}
          platforms={platforms}
          togglePlatform={togglePlatform}
          tonePresets={tonePresets}
          tonePresetId={tonePresetId}
          setTonePresetId={setTonePresetId}
          onGenerate={() => pullFromDoc(true)}
          generating={generating}
          source={sourceDoc}
        />
      )}

      {/* Saved posts list */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl tracking-tight">Saved social posts</h2>
          <span className="text-xs text-muted-foreground">
            {savedPosts.length} post{savedPosts.length === 1 ? "" : "s"}
          </span>
        </div>
        {savedPosts.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Generate a social post above and it'll appear here automatically.
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="divide-y p-0">
              {pagedPosts.map((p) => (
                <div
                  key={p.id}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 transition-colors",
                    editor.postId === p.id ? "bg-champagne/10" : "",
                  )}
                >
                  <Share2 className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => openSaved(p.id)}
                      disabled={busyId === p.id}
                      className="block w-full truncate text-left text-sm font-medium hover:underline disabled:opacity-60"
                      title="Open in editor"
                    >
                      {p.sourceTitle}
                    </button>
                    <p className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                      <PlatformChip label="in" on={p.hasLinkedin} />
                      <PlatformChip label="ig" on={p.hasInstagram} />
                      <PlatformChip label="fb" on={p.hasFacebook} />
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      Created by {p.createdBy} · {formatDate(p.createdAt)}
                      {p.lastEditedBy && p.updatedAt !== p.createdAt
                        ? ` · Last edited by ${p.lastEditedBy} · ${formatDate(p.updatedAt)}`
                        : ""}
                    </p>
                  </div>
                  {busyId === p.id ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  ) : null}
                  {p.canDelete ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => deleteSaved(p.id, p.sourceTitle)}
                      disabled={deletingId === p.id}
                      title="Delete"
                    >
                      {deletingId === p.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  ) : null}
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
    </div>
  );
}

function PlatformChip({ label, on }: { label: string; on: boolean }) {
  return (
    <span
      className={cn(
        "rounded-sm px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider",
        on ? "bg-champagne/30 text-foreground" : "bg-muted text-muted-foreground/50 line-through",
      )}
    >
      {label}
    </span>
  );
}

// ─── Picker ──────────────────────────────────────────────────────────────

function PickerView({
  docs,
  selectedDocId,
  setSelectedDocId,
  platforms,
  togglePlatform,
  tonePresets,
  tonePresetId,
  setTonePresetId,
  onGenerate,
  generating,
  source,
}: {
  docs: TranslatedDoc[];
  selectedDocId: string | null;
  setSelectedDocId: (id: string | null) => void;
  platforms: Set<Platform>;
  togglePlatform: (p: Platform) => void;
  tonePresets: TonePreset[];
  tonePresetId: string | null;
  setTonePresetId: (id: string | null) => void;
  onGenerate: () => void;
  generating: boolean;
  source: TranslatedDoc | null;
}) {
  const ready = Boolean(selectedDocId) && platforms.size > 0;

  if (docs.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          You don't have any translated documents yet. Translate a story first.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-5 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Step 1 — Pick a story</p>
              <h2 className="font-display text-xl tracking-tight">
                {source ? source.title : "Choose a translated story"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Uses the caption created during translation — same copy across LinkedIn, Instagram, and Facebook. Regenerate from the editor for a fresh one.
              </p>
            </div>
            <Button onClick={onGenerate} disabled={!ready || generating}>
              {generating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 h-4 w-4" />
              )}
              Generate posts
            </Button>
          </div>

          <div>
            <p className="eyebrow mb-2">Step 2 — Platforms</p>
            <div className="flex flex-wrap gap-3">
              {ALL_PLATFORMS.map((p) => {
                const meta = PLATFORM_META[p];
                const Icon = meta.Icon;
                const checked = platforms.has(p);
                return (
                  <label
                    key={p}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-sm border px-3 py-2 text-sm transition-colors",
                      checked ? "border-champagne bg-champagne/10" : "border-border hover:bg-secondary/50",
                    )}
                  >
                    <Checkbox checked={checked} onCheckedChange={() => togglePlatform(p)} />
                    <Icon className="h-4 w-4" strokeWidth={1.5} />
                    {meta.label}
                  </label>
                );
              })}
            </div>
          </div>

          {tonePresets.length > 1 ? (
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_220px]">
              <div>
                <Label>Voice (optional)</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tone preset for body copy across all platforms.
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
            const picked = selectedDocId === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDocId(picked ? null : d.id)}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors",
                  picked ? "bg-champagne/10" : "hover:bg-secondary/40",
                )}
              >
                <span
                  className={cn(
                    "grid h-4 w-4 place-items-center rounded-full border",
                    picked ? "border-champagne bg-champagne" : "border-muted-foreground/40",
                  )}
                >
                  {picked ? <span className="h-1.5 w-1.5 rounded-full bg-background" /> : null}
                </span>
                <FileText className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">{d.title}</p>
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
              </button>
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
  onSourceTitle,
  onPlatformChange,
  onAddImages,
  onRemoveImage,
  onMoveImage,
  onSaveNew,
  onSaveChanges,
  onRegenerate,
  onCopy,
  onDownload,
  onCopyShareLink,
  onClose,
}: {
  editor: EditorState;
  dirty: boolean;
  saving: boolean;
  generating: boolean;
  onSourceTitle: (v: string) => void;
  onPlatformChange: (p: Platform, patch: Partial<PlatformContent> | null) => void;
  onAddImages: (p: Platform, picked: LibraryImage[]) => void;
  onRemoveImage: (p: Platform, key: string) => void;
  onMoveImage: (p: Platform, key: string, direction: -1 | 1) => void;
  onSaveNew: () => void;
  onSaveChanges: () => void;
  onRegenerate: () => void;
  onCopy: (p: Platform) => void;
  onDownload: (p: Platform) => void;
  onCopyShareLink: () => void;
  onClose: () => void;
}) {
  const saved = editor.postId !== null;
  const available: Platform[] = ALL_PLATFORMS.filter((p) => editor[p] !== null);
  const [activeTab, setActiveTab] = useState<Platform>(available[0] ?? "linkedin");
  const [pickerPlatform, setPickerPlatform] = useState<Platform | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-champagne/10 px-4 py-3">
        <div className="flex items-center gap-3">
          <Sparkles className="h-5 w-5 text-champagne" strokeWidth={1.5} />
          <div>
            <p className="font-medium">Social post</p>
            <p className="text-xs text-muted-foreground">
              {available.length} platform{available.length === 1 ? "" : "s"} ·{" "}
              {saved ? (dirty ? "unsaved changes" : "saved") : "draft"}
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
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onRegenerate} disabled={generating}>
            {generating ? (
              <Loader2 className="mr-2 h-3 w-3 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-3 w-3" />
            )}
            Regenerate
          </Button>
          {!saved ? (
            <Button onClick={onSaveNew} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save post
            </Button>
          ) : dirty ? (
            <Button variant="outline" size="sm" onClick={onSaveChanges} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <Save className="mr-2 h-3 w-3" />}
              Save changes
            </Button>
          ) : null}
          {saved ? (
            <Button
              variant="outline"
              size="sm"
              onClick={onCopyShareLink}
              title="Copy public preview link"
            >
              <Share2 className="mr-2 h-3 w-3" />
              Share
            </Button>
          ) : null}
          <Button variant="ghost" size="icon" onClick={onClose} title="Close editor">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-3 pt-6">
          <Label>Post label (for the saved list)</Label>
          <Input value={editor.sourceTitle} onChange={(e) => onSourceTitle(e.target.value)} />
        </CardContent>
      </Card>

      {available.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No platforms generated. Close the editor and pick at least one.
          </CardContent>
        </Card>
      ) : (
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as Platform)}>
          <TabsList
            className="grid h-auto w-full"
            style={{ gridTemplateColumns: `repeat(${available.length}, minmax(0, 1fr))` }}
          >
            {available.map((p) => {
              const Icon = PLATFORM_META[p].Icon;
              return (
                <TabsTrigger key={p} value={p} className="py-2">
                  <Icon className="h-3.5 w-3.5 sm:mr-2" />
                  <span className="hidden sm:inline">{PLATFORM_META[p].label}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>

          {available.map((p) => {
            const content = editor[p]!;
            const meta = PLATFORM_META[p];
            const fullCount = content.body.length + (content.tags ? content.tags.length + 2 : 0);
            return (
              <TabsContent key={p} value={p} className="space-y-4">
                <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
                  <Card>
                    <CardContent className="space-y-4 pt-6">
                      <div className="space-y-2">
                        <Label>Body</Label>
                        <Textarea
                          rows={p === "linkedin" ? 12 : p === "facebook" ? 8 : 6}
                          value={content.body}
                          onChange={(e) =>
                            onPlatformChange(p, { body: normalizeTypography(e.target.value) })
                          }
                          className="font-social"
                        />
                        <p className="text-xs text-muted-foreground">
                          {meta.bodyHint} ·{" "}
                          <span className="font-mono tabular-nums">{content.body.length}</span> chars
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Label>
                          <span className="inline-flex items-center gap-1.5">
                            <Hash className="h-3 w-3" /> Hashtags
                          </span>
                        </Label>
                        <Input
                          value={content.tags}
                          onChange={(e) =>
                            onPlatformChange(p, { tags: normalizeTypography(e.target.value) })
                          }
                          placeholder="#Foo #Bar"
                          className="font-social"
                        />
                        <p className="text-xs text-muted-foreground">{meta.tagsHint}</p>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Label>
                            <span className="inline-flex items-center gap-1.5">
                              <Images className="h-3 w-3" /> Images
                              {content.images.length > 0 ? (
                                <span className="text-[10px] font-normal text-muted-foreground">
                                  ({content.images.length}/10)
                                </span>
                              ) : null}
                            </span>
                          </Label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setPickerPlatform(p)}
                            disabled={content.images.length >= 10}
                          >
                            <ImagePlus className="mr-1 h-3 w-3" /> Attach images
                          </Button>
                        </div>
                        {content.images.length === 0 ? (
                          <p className="text-xs italic text-muted-foreground">
                            No images attached. Use Attach images to pick from your library.
                          </p>
                        ) : (
                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                            {content.images.map((img, idx) => {
                              const isFirst = idx === 0;
                              const isLast = idx === content.images.length - 1;
                              return (
                                <div
                                  key={img.key}
                                  className="group relative overflow-hidden rounded-sm border bg-muted"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={img.url}
                                    alt=""
                                    className="aspect-square w-full object-cover"
                                    loading="lazy"
                                  />
                                  <span className="absolute left-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-background/85 px-1 text-[10px] font-semibold">
                                    {idx + 1}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onRemoveImage(p, img.key)}
                                    className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-background/85 transition-opacity hover:bg-destructive hover:text-destructive-foreground [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                                    title="Remove"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                  <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/50 to-transparent px-1 py-1 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100">
                                    <button
                                      type="button"
                                      onClick={() => onMoveImage(p, img.key, -1)}
                                      disabled={isFirst}
                                      className="grid h-5 w-5 place-items-center rounded-full bg-background/85 text-foreground hover:bg-background disabled:cursor-not-allowed disabled:opacity-30"
                                      title="Move left"
                                    >
                                      <ChevronLeft className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onMoveImage(p, img.key, 1)}
                                      disabled={isLast}
                                      className="grid h-5 w-5 place-items-center rounded-full bg-background/85 text-foreground hover:bg-background disabled:cursor-not-allowed disabled:opacity-30"
                                      title="Move right"
                                    >
                                      <ChevronRight className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button variant="outline" size="sm" onClick={() => onCopy(p)} title="Copy with tags">
                          <Copy className="h-3 w-3 sm:mr-2" />
                          <span className="hidden sm:inline">Copy with tags</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onDownload(p)}
                          disabled={!saved}
                          title={saved ? "Download .txt" : "Save the post first"}
                        >
                          <Download className="h-3 w-3 sm:mr-2" />
                          <span className="hidden sm:inline">.txt</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => onPlatformChange(p, null)}
                          title="Remove platform"
                        >
                          <Trash2 className="h-3 w-3 sm:mr-2" />
                          <span className="hidden sm:inline">Remove</span>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="space-y-3 pt-6">
                      <div className="flex items-center justify-between">
                        <p className="eyebrow">Preview</p>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          {fullCount} chars · {content.images.length} image
                          {content.images.length === 1 ? "" : "s"}
                        </p>
                      </div>
                      {p === "linkedin" ? (
                        <LinkedInPreview body={content.body} tags={content.tags} images={content.images} />
                      ) : p === "instagram" ? (
                        <InstagramPreview body={content.body} tags={content.tags} images={content.images} />
                      ) : (
                        <FacebookPreview body={content.body} tags={content.tags} images={content.images} />
                      )}
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>
            );
          })}
        </Tabs>
      )}

      <LibraryImagePicker
        open={pickerPlatform !== null}
        onOpenChange={(o) => {
          if (!o) setPickerPlatform(null);
        }}
        alreadyPickedKeys={
          pickerPlatform && editor[pickerPlatform]
            ? editor[pickerPlatform]!.images.map((i) => i.key)
            : []
        }
        maxSelectable={
          pickerPlatform && editor[pickerPlatform]
            ? 10 - editor[pickerPlatform]!.images.length
            : 10
        }
        onPick={(picked) => {
          if (pickerPlatform) onAddImages(pickerPlatform, picked);
        }}
      />
    </div>
  );
}

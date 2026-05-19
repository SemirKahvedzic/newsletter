"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Loader2, Upload, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { slugify } from "@/lib/slug";
import { ImagePicker, type PickedImage } from "@/components/contentful/ImagePicker";
import { StoryContentPreview } from "@/lib/story-content";

export type CategoryOption = { id: string; name: string };

export type StoryFormInitial = {
  internalName: string;
  categoryId: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  date: string; // YYYY-MM-DD
  readingDuration: string;
  numberOfImages: number;
  photoCredit: string;
  isPublic: boolean;
  insideRoarington: boolean;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  existingImageUrl: string | null;
};

type Props = {
  categories: CategoryOption[];
  mode: "create" | "edit";
  initial?: StoryFormInitial;
  entryId?: string;
};

const MAX_IMAGE_MB = 10;
const EMPTY_INITIAL: StoryFormInitial = {
  internalName: "",
  categoryId: "",
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  date: new Date().toISOString().slice(0, 10),
  readingDuration: "3",
  numberOfImages: 1,
  photoCredit: "",
  isPublic: true,
  insideRoarington: false,
  seoTitle: "",
  seoDescription: "",
  keywords: [],
  existingImageUrl: null,
};

export function StoryForm({ categories, mode, initial, entryId }: Props) {
  const router = useRouter();
  const v = initial ?? EMPTY_INITIAL;
  const isEdit = mode === "edit";

  const [submitting, setSubmitting] = useState<"draft" | "publish" | null>(null);

  const [internalName, setInternalName] = useState(v.internalName);
  const [categoryId, setCategoryId] = useState(v.categoryId);
  const [title, setTitle] = useState(v.title);
  const [slug, setSlug] = useState(v.slug);
  // In edit mode, the slug came from data — don't auto-derive on title changes.
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [excerpt, setExcerpt] = useState(v.excerpt);
  const [content, setContent] = useState(v.content);
  const [date, setDate] = useState(v.date);
  const [readingDuration, setReadingDuration] = useState(v.readingDuration);
  const [numberOfImages, setNumberOfImages] = useState(v.numberOfImages);
  const [photoCredit, setPhotoCredit] = useState(v.photoCredit);
  const [isPublic, setIsPublic] = useState(v.isPublic);
  const [insideRoarington, setInsideRoarington] = useState(v.insideRoarington);

  const [seoTitle, setSeoTitle] = useState(v.seoTitle);
  const [seoDescription, setSeoDescription] = useState(v.seoDescription);
  const [keywordsInput, setKeywordsInput] = useState(v.keywords.join(", "));

  const [image, setImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const contentRef = useRef<HTMLTextAreaElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const categoryName = categories.find((c) => c.id === categoryId)?.name;
  const previewImage = imagePreview ?? (isEdit ? v.existingImageUrl : null);

  function insertImageAtCursor(img: PickedImage) {
    const textarea = contentRef.current;
    const markdown = `![${img.title || "image"}](${img.url})`;
    if (!textarea) {
      setContent((c) => (c ? `${c}\n\n${markdown}\n\n` : markdown));
      return;
    }
    const start = textarea.selectionStart ?? content.length;
    const end = textarea.selectionEnd ?? start;
    const before = content.slice(0, start);
    const after = content.slice(end);
    const needsLeadingBlankLine = before && !before.endsWith("\n\n");
    const needsTrailingBlankLine = after && !after.startsWith("\n\n");
    const inserted =
      (needsLeadingBlankLine ? (before.endsWith("\n") ? "\n" : "\n\n") : "") +
      markdown +
      (needsTrailingBlankLine ? (after.startsWith("\n") ? "\n" : "\n\n") : "");
    const next = before + inserted + after;
    setContent(next);
    requestAnimationFrame(() => {
      textarea.focus();
      const pos = before.length + inserted.length;
      textarea.setSelectionRange(pos, pos);
    });
  }

  // Auto-derive slug from title until the user edits the slug field manually.
  useEffect(() => {
    if (!slugTouched) setSlug(slugify(title));
  }, [title, slugTouched]);

  // Auto-derive internalName from title in create mode only, while empty.
  useEffect(() => {
    if (isEdit) return;
    setInternalName((cur) => (cur === "" || cur === title.slice(0, cur.length) ? title : cur));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);

  // Auto-fill SEO title from story title (create mode only, while empty).
  useEffect(() => {
    if (isEdit) return;
    setSeoTitle((cur) => (cur === "" ? title : cur));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);

  useEffect(() => {
    if (!image) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(image);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  function onPickImage(file: File | null) {
    if (file && file.size > MAX_IMAGE_MB * 1024 * 1024) {
      toast.error(`Image larger than ${MAX_IMAGE_MB} MB`);
      return;
    }
    if (file && !file.type.startsWith("image/")) {
      toast.error("File must be an image");
      return;
    }
    setImage(file);
  }

  async function submit(publish: boolean) {
    if (!isEdit && !image) {
      toast.error("Hero image is required");
      return;
    }
    if (!categoryId) {
      toast.error("Pick a category");
      return;
    }
    if (!title.trim() || !excerpt.trim() || !content.trim() || !seoTitle.trim() || !seoDescription.trim()) {
      toast.error("Fill in all required fields");
      return;
    }

    const keywords = keywordsInput
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    const payload = {
      internalName: internalName.trim() || title.trim(),
      categoryId,
      slug: slug || slugify(title),
      title: title.trim(),
      photoCredit: photoCredit.trim() || undefined,
      excerpt: excerpt.trim(),
      content: content.trim(),
      date: new Date(date).toISOString(),
      readingDuration: readingDuration.trim(),
      numberOfImages,
      isPublic,
      insideRoarington,
      seoTitle: seoTitle.trim(),
      seoDescription: seoDescription.trim(),
      keywords,
      publish,
    };

    const fd = new FormData();
    if (image) fd.append("image", image);
    fd.append("data", JSON.stringify(payload));

    setSubmitting(publish ? "publish" : "draft");
    try {
      const url = isEdit ? `/api/contentful/stories/${entryId}` : "/api/contentful/stories";
      const res = await fetch(url, { method: isEdit ? "PUT" : "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Failed (${res.status})`);
      }
      toast.success(
        isEdit
          ? publish
            ? "Story updated and published"
            : "Story draft updated"
          : publish
            ? "Story published in Contentful"
            : "Draft created in Contentful"
      );
      const id = isEdit ? entryId : json.storyEntryId;
      router.push(`/contentful/${id}`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
      setSubmitting(null);
    }
  }

  const busy = submitting !== null;
  const heroImageRequired = !isEdit;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div className="space-y-6">
      <Card>
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-base">Story</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
          <div className="grid gap-2">
            <Label htmlFor="title">Title *</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Pininfarina and Roarington"
              required
            />
          </div>

          <div className="grid gap-2 md:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="slug">Slug *</Label>
              <Input
                id="slug"
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setSlugTouched(true);
                }}
                placeholder="kebab-case-slug"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="internalName">Internal name *</Label>
              <Input
                id="internalName"
                value={internalName}
                onChange={(e) => setInternalName(e.target.value)}
                placeholder="(usually same as title)"
                required
              />
            </div>
          </div>

          <div className="grid gap-2 md:grid-cols-2">
            <div className="grid gap-2">
              <Label>Category *</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger>
                  <SelectValue placeholder="Pick a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="date">Date *</Label>
              <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="excerpt">Excerpt *</Label>
            <Textarea
              id="excerpt"
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              rows={2}
              placeholder="One-sentence summary that shows in listings"
              required
            />
          </div>

          <div className="grid gap-2">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <Label htmlFor="content">
                Content * <span className="font-normal text-muted-foreground">(Markdown)</span>
              </Label>
              <Button type="button" variant="outline" size="sm" onClick={() => setPickerOpen(true)} title="Insert image">
                <ImagePlus className="h-3 w-3 sm:mr-1" />
                <span className="hidden sm:inline">Insert image</span>
              </Button>
            </div>
            <Textarea
              id="content"
              ref={contentRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={12}
              placeholder="Full article body. Use Markdown for images: ![alt](url)"
              required
            />
            <p className="text-xs text-muted-foreground">{content.length.toLocaleString()} characters</p>
          </div>

          <div className="grid gap-2 md:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="readingDuration">Reading minutes *</Label>
              <Input
                id="readingDuration"
                value={readingDuration}
                onChange={(e) => setReadingDuration(e.target.value)}
                inputMode="numeric"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="numberOfImages"># images *</Label>
              <Input
                id="numberOfImages"
                type="number"
                min={1}
                value={numberOfImages}
                onChange={(e) => setNumberOfImages(Math.max(1, Number(e.target.value) || 1))}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="photoCredit">Photo credit</Label>
              <Input id="photoCredit" value={photoCredit} onChange={(e) => setPhotoCredit(e.target.value)} />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={isPublic} onCheckedChange={(c) => setIsPublic(c === true)} />
              Public
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={insideRoarington}
                onCheckedChange={(c) => setInsideRoarington(c === true)}
              />
              Inside Roarington
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-base">Hero image {heroImageRequired ? "*" : ""}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 p-4 pt-0 sm:p-6 sm:pt-0">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => onPickImage(e.target.files?.[0] ?? null)}
          />
          {imagePreview ? (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imagePreview} alt="" className="w-full rounded-sm object-cover" />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="absolute right-2 top-2"
                onClick={() => setImage(null)}
              >
                <X className="mr-1 h-3 w-3" /> Remove
              </Button>
            </div>
          ) : isEdit && v.existingImageUrl ? (
            <div className="space-y-2">
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.existingImageUrl} alt="" className="w-full rounded-sm object-cover opacity-90" />
                <span className="absolute right-2 top-2 rounded-sm bg-background/80 px-2 py-1 text-xs">
                  Current image
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => imageInputRef.current?.click()}
              >
                <Upload className="mr-1 h-3 w-3" /> Replace image
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-sm border border-dashed py-12 text-sm text-muted-foreground hover:bg-secondary/30"
            >
              <Upload className="h-5 w-5" />
              Click to upload (max {MAX_IMAGE_MB} MB)
            </button>
          )}
          {image && (
            <p className="text-xs text-muted-foreground">
              {image.name} · {(image.size / 1024 / 1024).toFixed(1)} MB · will replace current image
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-base">SEO</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
          <div className="grid gap-2">
            <Label htmlFor="seoTitle">SEO title *</Label>
            <Input id="seoTitle" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="seoDescription">SEO description *</Label>
            <Textarea
              id="seoDescription"
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              rows={3}
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="keywords">Keywords (comma-separated)</Label>
            <Input
              id="keywords"
              value={keywordsInput}
              onChange={(e) => setKeywordsInput(e.target.value)}
              placeholder="luxury, italian design, automotive"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Button type="submit" variant="outline" disabled={busy} className="flex-1 sm:flex-initial">
          {submitting === "draft" ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : null}
          {isEdit ? "Save (Draft)" : "Save Draft"}
        </Button>
        <Button type="button" onClick={() => submit(true)} disabled={busy} className="flex-1 sm:flex-initial">
          {submitting === "publish" ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : null}
          Save &amp; Publish
        </Button>
        <p className="basis-full text-xs text-muted-foreground sm:basis-auto">
          Draft = only visible in Contentful. Publish = live via Delivery API.
        </p>
      </div>

      <ImagePicker open={pickerOpen} onOpenChange={setPickerOpen} onPick={insertImageAtCursor} />
      </div>

      <aside className="lg:sticky lg:top-4 lg:h-fit lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 py-3 sm:px-6">
            <CardTitle className="text-xs uppercase tracking-wide text-muted-foreground">
              Live preview
            </CardTitle>
            {isPublic && <span className="text-[10px] text-muted-foreground">Public</span>}
          </CardHeader>
          <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
            <div className="flex flex-wrap items-center gap-2">
              {categoryName && (
                <span className="rounded-sm bg-secondary px-2 py-0.5 text-[10px] uppercase tracking-wide">
                  {categoryName}
                </span>
              )}
              {insideRoarington && (
                <span className="rounded-sm bg-secondary px-2 py-0.5 text-[10px] uppercase tracking-wide">
                  Inside Roarington
                </span>
              )}
            </div>

            <h1 className="break-words font-display text-2xl leading-tight tracking-tight">
              {title || <span className="text-muted-foreground">Untitled story</span>}
            </h1>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {date && <span>{new Date(date).toLocaleDateString()}</span>}
              {readingDuration && <span>{readingDuration} min read</span>}
              {photoCredit && <span>Photo: {photoCredit}</span>}
            </div>

            {previewImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewImage}
                alt=""
                className="w-full rounded-sm object-cover"
              />
            ) : (
              <div className="flex h-40 items-center justify-center rounded-sm border border-dashed text-xs text-muted-foreground">
                Hero image preview
              </div>
            )}

            <div className="border-t pt-4">
              <StoryContentPreview content={content} />
            </div>
          </CardContent>
        </Card>
      </aside>
    </form>
  );
}

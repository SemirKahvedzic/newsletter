"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import type { StoryImage } from "@prisma/client";
import { ImageVariant } from "@prisma/client";
import { Star, Trash2, UploadCloud } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Props = {
  storyId: string;
  heroImageId: string | null;
  gallery: StoryImage[];
  onChange: () => void;
};

export function ImageUploader({ storyId, heroImageId, gallery, onChange }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [drag, setDrag] = useState(false);

  // Only show one row per upload (we display HERO variant by default in the gallery)
  // Group images by upload — same width/height bucket as a proxy: we instead show distinct ORIGINAL/HERO variants by source name when needed.
  // For simplicity we display all variants and let the editor pick a hero.
  const displayable = gallery.filter((g) => g.variant === ImageVariant.HERO || g.variant === ImageVariant.ORIGINAL);

  async function handleUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    for (const file of Array.from(files)) {
      try {
        const fd = new FormData();
        fd.append("file", file);
        // First upload becomes hero if none exists
        if (!heroImageId) fd.append("isHero", "true");
        const res = await fetch(`/api/stories/${storyId}/images`, { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Upload failed");
        toast.success(`Uploaded ${file.name}`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Upload failed");
      }
    }
    setUploading(false);
    onChange();
  }

  async function setAsHero(imageId: string) {
    const res = await fetch(`/api/stories/${storyId}/images/${imageId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ setAsHero: true }),
    });
    if (res.ok) {
      toast.success("Hero updated");
      onChange();
    } else {
      toast.error("Failed");
    }
  }

  async function removeImage(imageId: string) {
    if (!confirm("Delete this image and its variants?")) return;
    const res = await fetch(`/api/stories/${storyId}/images/${imageId}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Deleted");
      onChange();
    } else {
      toast.error("Failed");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Images</CardTitle>
        <CardDescription>Hero + gallery. Variants are generated automatically.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            handleUpload(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center rounded-md border-2 border-dashed p-8 text-center transition-colors ${
            drag ? "border-champagne bg-champagne/10" : "border-border"
          }`}
        >
          <UploadCloud className="mb-3 h-8 w-8 text-muted-foreground" strokeWidth={1.5} />
          <p className="font-medium">Drop images here, or browse</p>
          <p className="mt-1 text-xs text-muted-foreground">JPEG / PNG / WebP, up to 20 MB each</p>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/*"
            hidden
            onChange={(e) => handleUpload(e.target.files)}
          />
          <Button
            variant="outline"
            className="mt-4"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? "Uploading…" : "Choose files"}
          </Button>
        </div>

        {displayable.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {displayable.map((img) => (
              <div key={img.id} className="group relative overflow-hidden rounded-sm border">
                <div className="aspect-[4/3] w-full bg-muted">
                  <img src={img.url} alt={img.altEn ?? ""} className="h-full w-full object-cover" />
                </div>
                {img.id === heroImageId ? (
                  <Badge variant="accent" className="absolute left-2 top-2">Hero</Badge>
                ) : null}
                <div className="flex items-center justify-between p-2 text-xs">
                  <span className="truncate text-muted-foreground">
                    {img.width}×{img.height}
                  </span>
                  <div className="flex items-center gap-1">
                    {img.id !== heroImageId ? (
                      <Button size="icon" variant="ghost" onClick={() => setAsHero(img.id)} title="Set as hero">
                        <Star className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                    <Button size="icon" variant="ghost" onClick={() => removeImage(img.id)} title="Delete">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

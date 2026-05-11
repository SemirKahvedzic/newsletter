"use client";

import { useState, useTransition, useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Story, StoryImage, TonePreset } from "@prisma/client";
import { Languages, Check, UploadCloud, RefreshCw, Cloud, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StoryStatusBadge, SyncStatusBadge } from "@/components/shared/StoryStatusBadge";
import { ImageUploader } from "./ImageUploader";

type StoryWithRelations = Story & {
  heroImage: StoryImage | null;
  gallery: StoryImage[];
  author: { id: string; name: string | null; email: string };
};

type Props = { initialStory: StoryWithRelations; tonePresets: TonePreset[] };

export function StoryEditor({ initialStory, tonePresets }: Props) {
  const router = useRouter();
  const [story, setStory] = useState(initialStory);
  const [, startTransition] = useTransition();
  const [pending, setPending] = useState<string | null>(null);
  const dirtyRef = useRef(false);

  const refresh = useCallback(() => {
    startTransition(() => router.refresh());
  }, [router]);

  // Debounced autosave for editable fields
  const saveTimer = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => {
    if (!dirtyRef.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/stories/${story.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            titleIt: story.titleIt,
            titleEn: story.titleEn,
            subtitleIt: story.subtitleIt,
            subtitleEn: story.subtitleEn,
            bodyIt: story.bodyIt,
            bodyEn: story.bodyEn,
            excerptIt: story.excerptIt,
            excerptEn: story.excerptEn,
            category: story.category,
            tonePresetId: story.tonePresetId,
            version: story.version,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 409) toast.error("Saved by someone else — reload");
          else toast.error(data.error ?? "Save failed");
        } else {
          setStory((s) => ({ ...s, version: data.story.version }));
          dirtyRef.current = false;
        }
      } catch {
        toast.error("Save failed");
      }
    }, 1000);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [
    story.titleIt, story.titleEn, story.subtitleIt, story.subtitleEn,
    story.bodyIt, story.bodyEn, story.excerptIt, story.excerptEn,
    story.category, story.tonePresetId, story.id, story.version,
  ]);

  function update<K extends keyof StoryWithRelations>(key: K, value: StoryWithRelations[K]) {
    dirtyRef.current = true;
    setStory((s) => ({ ...s, [key]: value }));
  }

  async function action(name: string, path: string, opts: { method?: string; body?: unknown } = {}) {
    setPending(name);
    try {
      const res = await fetch(path, {
        method: opts.method ?? "POST",
        headers: opts.body ? { "Content-Type": "application/json" } : undefined,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `${name} failed`);
      toast.success(`${name} done`);
      if (data.story) setStory((s) => ({ ...s, ...data.story }));
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <StoryStatusBadge status={story.status} />
            <SyncStatusBadge status={story.syncStatus} />
            <p className="text-xs text-muted-foreground">v{story.version} · {story.slug}</p>
          </div>
          <h1 className="font-display text-3xl tracking-tight">{story.titleEn ?? story.titleIt}</h1>
          <p className="text-xs text-muted-foreground">
            {story.author.name ?? story.author.email}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            disabled={pending !== null || (story.status !== "DRAFT" && story.status !== "FAILED")}
            onClick={() => action("Translate", `/api/stories/${story.id}/translate`)}
          >
            {pending === "Translate" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Languages className="mr-2 h-4 w-4" />}
            Translate
          </Button>
          <Button
            variant="outline"
            disabled={pending !== null || !["TRANSLATED", "REVIEWING"].includes(story.status) || !story.heroImageId}
            onClick={() => action("Approve", `/api/stories/${story.id}/approve`)}
          >
            <Check className="mr-2 h-4 w-4" /> Approve
          </Button>
          <Button
            disabled={pending !== null || !["APPROVED", "SYNCED"].includes(story.status)}
            onClick={() => action("Sync", `/api/stories/${story.id}/sync`)}
          >
            {pending === "Sync" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Cloud className="mr-2 h-4 w-4" />}
            Sync to Contentful
          </Button>
        </div>
      </div>

      {/* Content tabs */}
      <Tabs defaultValue="side-by-side" className="w-full">
        <TabsList>
          <TabsTrigger value="italian">Italian</TabsTrigger>
          <TabsTrigger value="english">English</TabsTrigger>
          <TabsTrigger value="side-by-side">Side-by-side</TabsTrigger>
          <TabsTrigger value="meta">Meta</TabsTrigger>
        </TabsList>

        <TabsContent value="italian">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <Field label="Title (IT)">
                <Input value={story.titleIt} onChange={(e) => update("titleIt", e.target.value)} />
              </Field>
              <Field label="Subtitle (IT)">
                <Input value={story.subtitleIt ?? ""} onChange={(e) => update("subtitleIt", e.target.value)} />
              </Field>
              <Field label="Body (IT)">
                <Textarea rows={20} value={story.bodyIt} onChange={(e) => update("bodyIt", e.target.value)} />
              </Field>
              <Field label="Excerpt (IT)">
                <Textarea rows={2} value={story.excerptIt ?? ""} onChange={(e) => update("excerptIt", e.target.value)} />
              </Field>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="english">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <Field label="Title (EN)">
                <Input value={story.titleEn ?? ""} onChange={(e) => update("titleEn", e.target.value)} placeholder="Translate first" />
              </Field>
              <Field label="Subtitle (EN)">
                <Input value={story.subtitleEn ?? ""} onChange={(e) => update("subtitleEn", e.target.value)} />
              </Field>
              <Field label="Body (EN)">
                <Textarea rows={20} value={story.bodyEn ?? ""} onChange={(e) => update("bodyEn", e.target.value)} />
              </Field>
              <Field label="Excerpt (EN)">
                <div className="flex gap-2">
                  <Textarea rows={2} value={story.excerptEn ?? ""} onChange={(e) => update("excerptEn", e.target.value)} />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending !== null || !story.bodyEn}
                    onClick={() =>
                      action("Generate excerpt", `/api/stories/${story.id}/excerpt`, { body: { locale: "en" } })
                    }
                  >
                    <RefreshCw className="mr-1 h-3 w-3" /> AI
                  </Button>
                </div>
              </Field>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="side-by-side">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Italian</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  value={story.bodyIt}
                  onChange={(e) => update("bodyIt", e.target.value)}
                  rows={28}
                  className="font-sans"
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">English</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  value={story.bodyEn ?? ""}
                  onChange={(e) => update("bodyEn", e.target.value)}
                  rows={28}
                  className="font-sans"
                  placeholder="Translate to populate the English column."
                />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="meta">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <Field label="Slug">
                <Input value={story.slug} disabled />
              </Field>
              <Field label="Category">
                <Input value={story.category ?? ""} onChange={(e) => update("category", e.target.value)} />
              </Field>
              <Field label="Tone preset">
                <Select
                  value={story.tonePresetId ?? "__default__"}
                  onValueChange={(v) => update("tonePresetId", v === "__default__" ? null : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Default" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__default__">House default</SelectItem>
                    {tonePresets.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Images */}
      <ImageUploader
        storyId={story.id}
        heroImageId={story.heroImageId}
        gallery={story.gallery}
        onChange={refresh}
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

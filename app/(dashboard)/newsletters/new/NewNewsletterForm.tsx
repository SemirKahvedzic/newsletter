"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Story, StoryImage, TonePreset } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";

type StoryWithHero = Story & { heroImage: StoryImage | null };

type Props = {
  eligibleStories: StoryWithHero[];
  tonePresets: TonePreset[];
};

export function NewNewsletterForm({ eligibleStories, tonePresets }: Props) {
  const router = useRouter();
  const defaultIds = useMemo(() => eligibleStories.slice(0, 5).map((s) => s.id), [eligibleStories]);
  const [selected, setSelected] = useState<string[]>(defaultIds);
  const [title, setTitle] = useState(`Roarington Weekly — ${new Date().toLocaleDateString("en-GB")}`);
  const [tonePresetId, setTonePresetId] = useState<string | null>(null);
  const [autoGenerate, setAutoGenerate] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  function toggle(id: string) {
    setSelected((cur) => {
      if (cur.includes(id)) return cur.filter((i) => i !== id);
      if (cur.length >= 5) {
        toast.error("Maximum 5 stories per issue");
        return cur;
      }
      return [...cur, id];
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selected.length === 0) return toast.error("Select at least one story");
    if (autoGenerate && selected.length !== 5) return toast.error("Auto-generate needs exactly 5 stories");
    setSubmitting(true);
    try {
      const res = await fetch("/api/newsletters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          tonePresetId,
          storyIds: selected,
          autoGenerate,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      toast.success("Newsletter created");
      router.push(`/newsletters/${data.newsletter.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
      setSubmitting(false);
    }
  }

  if (eligibleStories.length === 0) {
    return (
      <Card>
        <CardContent className="space-y-3 py-12 text-center">
          <p className="font-display text-lg">No eligible stories</p>
          <p className="text-sm text-muted-foreground">
            Stories need to be approved and synced to Contentful before they can be used in a newsletter.
          </p>
          <Button variant="outline" asChild>
            <Link href="/stories">Open the pipeline</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Issue details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label>Tone preset</Label>
            <Select value={tonePresetId ?? "__default__"} onValueChange={(v) => setTonePresetId(v === "__default__" ? null : v)}>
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
          </div>
          <label className="flex items-center gap-3 rounded-sm border p-3">
            <Checkbox checked={autoGenerate} onCheckedChange={(v) => setAutoGenerate(Boolean(v))} />
            <div>
              <p className="text-sm font-medium">Auto-generate intro and blurbs</p>
              <p className="text-xs text-muted-foreground">
                Recommended. Uses Claude to draft the editor's letter and a 2–3 sentence blurb per story.
              </p>
            </div>
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Select stories ({selected.length}/5)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            {eligibleStories.map((s) => {
              const checked = selected.includes(s.id);
              const order = selected.indexOf(s.id);
              return (
                <label
                  key={s.id}
                  className={`flex cursor-pointer gap-3 rounded-md border p-3 transition-colors ${
                    checked ? "border-champagne bg-champagne/10" : "hover:border-foreground/20"
                  }`}
                >
                  <Checkbox checked={checked} onCheckedChange={() => toggle(s.id)} />
                  {s.heroImage ? (
                    <div className="aspect-[4/3] w-20 overflow-hidden rounded-sm bg-muted">
                      <img src={s.heroImage.url} alt="" className="h-full w-full object-cover" />
                    </div>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-sm">{s.titleEn ?? s.titleIt}</p>
                    <p className="truncate text-xs text-muted-foreground">{s.category ?? "Editorial"}</p>
                    {checked ? (
                      <p className="mt-1 text-xs text-champagne">Position {order + 1}</p>
                    ) : null}
                  </div>
                </label>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" type="button" asChild>
          <Link href="/newsletters">Cancel</Link>
        </Button>
        <Button type="submit" disabled={submitting} size="lg">
          {submitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {autoGenerate ? "Generating…" : "Creating…"}
            </>
          ) : (
            <>{autoGenerate ? "Generate newsletter" : "Create draft"}</>
          )}
        </Button>
      </div>
    </form>
  );
}

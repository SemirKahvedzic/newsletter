"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";

export function NewStoryForm() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [titleIt, setTitleIt] = useState("");
  const [subtitleIt, setSubtitleIt] = useState("");
  const [bodyIt, setBodyIt] = useState("");
  const [category, setCategory] = useState("Editorial");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titleIt, subtitleIt, bodyIt, category }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      toast.success("Story created");
      router.push(`/stories/${data.story.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="titleIt">Title · Italian</Label>
            <Input id="titleIt" value={titleIt} onChange={(e) => setTitleIt(e.target.value)} required minLength={2} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="subtitleIt">Subtitle · optional</Label>
            <Input id="subtitleIt" value={subtitleIt} onChange={(e) => setSubtitleIt(e.target.value)} />
          </div>
          <div className="grid gap-5 sm:grid-cols-[1fr_180px]">
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Input id="category" value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div className="space-y-2 self-end">
              <p className="text-xs text-muted-foreground">e.g. Driven, Profile, Marque</p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="bodyIt">Body · Italian</Label>
            <Textarea
              id="bodyIt"
              value={bodyIt}
              onChange={(e) => setBodyIt(e.target.value)}
              required
              minLength={20}
              rows={16}
              className="font-sans"
              placeholder="Incolla qui l'articolo in italiano…"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="submit" disabled={submitting} size="lg">
              {submitting ? "Saving…" : "Create story"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

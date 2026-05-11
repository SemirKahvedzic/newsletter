"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Loader2, RefreshCw, Send, Eye, Calendar, Code2 } from "lucide-react";
import type { NewsletterWithStories } from "@/lib/services/newsletter.service";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type Props = { initial: NewletterWithStoriesAlias };

// Re-alias to avoid the awkward generic in the file scope
type NewletterWithStoriesAlias = NewsletterWithStories;

export function NewsletterBuilder({ initial }: Props) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [newsletter, setNewsletter] = useState(initial);
  const [stories, setStories] = useState(initial.stories);
  const [pending, setPending] = useState<string | null>(null);
  const dirtyRef = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function refresh() {
    startTransition(() => router.refresh());
  }

  // Debounced autosave for title + intro
  const saveTimer = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => {
    if (!dirtyRef.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/newsletters/${newsletter.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: newsletter.title,
            introEn: newsletter.introEn,
            introIt: newsletter.introIt,
            version: newsletter.version,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 409) toast.error("Saved elsewhere — reload");
          else toast.error(data.error ?? "Save failed");
        } else {
          setNewsletter((n) => ({ ...n, version: data.newsletter.version, htmlContent: data.newsletter.htmlContent }));
          dirtyRef.current = false;
        }
      } catch {
        toast.error("Save failed");
      }
    }, 1000);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [newsletter.title, newsletter.introEn, newsletter.introIt, newsletter.id, newsletter.version]);

  function field<K extends keyof typeof newsletter>(key: K, value: (typeof newsletter)[K]) {
    dirtyRef.current = true;
    setNewsletter((n) => ({ ...n, [key]: value }));
  }

  async function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = stories.findIndex((s) => s.storyId === active.id);
    const newIndex = stories.findIndex((s) => s.storyId === over.id);
    const reordered = arrayMove(stories, oldIndex, newIndex);
    setStories(reordered);
    const res = await fetch(`/api/newsletters/${newsletter.id}/stories`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order: reordered.map((s, i) => ({ storyId: s.storyId, position: i })),
      }),
    });
    if (!res.ok) {
      toast.error("Reorder failed");
      setStories(initial.stories);
    } else {
      // Re-render after reorder
      await fetch(`/api/newsletters/${newsletter.id}/render`, { method: "POST" });
      refresh();
    }
  }

  async function action(name: string, path: string, opts: { body?: unknown } = {}) {
    setPending(name);
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: opts.body ? { "Content-Type": "application/json" } : undefined,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `${name} failed`);
      toast.success(`${name} done`);
      refresh();
      return data;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_540px]">
      {/* Left: builder */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <p className="eyebrow">Issue №{String(newsletter.issueNumber).padStart(3, "0")}</p>
            <Badge variant={
              newsletter.status === "SENT" ? "success"
              : newsletter.status === "SCHEDULED" ? "warning"
              : newsletter.status === "FAILED" ? "destructive"
              : "outline"
            }>
              {newsletter.status.toLowerCase()}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/newsletters/${newsletter.id}/preview`} target="_blank">
                <Eye className="mr-2 h-4 w-4" /> Magazine preview
              </Link>
            </Button>
            <TestSendDialog newsletterId={newsletter.id} />
            <ScheduleDialog newsletterId={newsletter.id} onScheduled={refresh} />
            <Button
              size="sm"
              disabled={pending !== null || newsletter.status === "SENT"}
              onClick={async () => {
                if (!confirm("Send to all confirmed subscribers?")) return;
                await action("Send", `/api/newsletters/${newsletter.id}/send`);
              }}
            >
              {pending === "Send" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Send now
            </Button>
            <ManualHtmlEditor
              newsletterId={newsletter.id}
              currentOverride={newsletter.htmlContentOverride ?? ""}
              currentHtml={newsletter.htmlContent ?? ""}
              onSaved={(html) => {
                setNewsletter((n) => ({ ...n, htmlContentOverride: html }));
                refresh();
              }}
            />
          </div>
        </div>

        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="space-y-2">
              <Label>Title</Label>
              <Input value={newsletter.title} onChange={(e) => field("title", e.target.value)} />
            </div>

            <Tabs defaultValue="en" className="w-full">
              <div className="flex items-center justify-between">
                <TabsList>
                  <TabsTrigger value="en">Intro · English</TabsTrigger>
                  <TabsTrigger value="it">Intro · Italian</TabsTrigger>
                </TabsList>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending !== null}
                  onClick={async () => {
                    const data = await action("Regenerate intro", `/api/newsletters/${newsletter.id}/intro`);
                    if (data?.intro) {
                      setNewsletter((n) => ({
                        ...n,
                        introEn: data.intro.introEn,
                        introIt: data.intro.introIt,
                      }));
                    }
                  }}
                >
                  {pending === "Regenerate intro" ? (
                    <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-2 h-3 w-3" />
                  )}
                  AI rewrite
                </Button>
              </div>
              <TabsContent value="en">
                <Textarea
                  rows={10}
                  value={newsletter.introEn ?? ""}
                  onChange={(e) => field("introEn", e.target.value)}
                  placeholder="Editor's letter in English…"
                />
              </TabsContent>
              <TabsContent value="it">
                <Textarea
                  rows={10}
                  value={newsletter.introIt ?? ""}
                  onChange={(e) => field("introIt", e.target.value)}
                  placeholder="Lettera dell'editore in italiano…"
                />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Story order</CardTitle>
          </CardHeader>
          <CardContent>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={stories.map((s) => s.storyId)} strategy={verticalListSortingStrategy}>
                <div className="space-y-2">
                  {stories.map((ns, i) => (
                    <SortableStoryRow key={ns.storyId} position={i} item={ns} newsletterId={newsletter.id} onUpdated={refresh} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </CardContent>
        </Card>
      </div>

      {/* Right: live preview */}
      <div className="lg:sticky lg:top-6 lg:self-start">
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b py-3">
            <CardTitle className="text-sm">Preview</CardTitle>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending !== null}
              onClick={async () => {
                const data = await action("Re-render", `/api/newsletters/${newsletter.id}/render`);
                if (data?.html) setNewsletter((n) => ({ ...n, htmlContent: data.html }));
              }}
            >
              <RefreshCw className="mr-2 h-3 w-3" /> Re-render
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {newsletter.htmlContent ? (
              <iframe
                title="Newsletter preview"
                srcDoc={newsletter.htmlContentOverride ?? newsletter.htmlContent}
                className="h-[720px] w-full border-0"
              />
            ) : (
              <div className="grid h-[720px] place-items-center text-sm text-muted-foreground">
                Press “Re-render” to generate a preview
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SortableStoryRow({
  position,
  item,
  newsletterId,
  onUpdated,
}: {
  position: number;
  item: NewsletterWithStories["stories"][number];
  newsletterId: string;
  onUpdated: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.storyId });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };
  const [blurb, setBlurb] = useState(item.customBlurb ?? "");
  const saveTimer = useRef<NodeJS.Timeout | null>(null);

  function handleBlurbChange(v: string) {
    setBlurb(v);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const res = await fetch(`/api/newsletters/${newsletterId}/stories/${item.storyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customBlurb: v || null }),
      }).catch(() => null);
      if (res?.ok) onUpdated();
      else toast.error("Save failed");
    }, 1500);
  }

  return (
    <div ref={setNodeRef} style={style} className="flex gap-3 rounded-md border bg-card p-3">
      <button {...attributes} {...listeners} className="cursor-grab text-muted-foreground hover:text-foreground" aria-label="Drag">
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-sm bg-secondary font-display text-lg">
        {position + 1}
      </div>
      {item.story.heroImage ? (
        <div className="aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-sm bg-muted">
          <img src={item.story.heroImage.url} alt="" className="h-full w-full object-cover" />
        </div>
      ) : null}
      <div className="min-w-0 flex-1 space-y-2">
        <Link href={`/stories/${item.storyId}`} className="block">
          <p className="line-clamp-1 font-medium">{item.story.titleEn ?? item.story.titleIt}</p>
          <p className="line-clamp-1 text-xs text-muted-foreground">{item.story.category ?? "Editorial"}</p>
        </Link>
        <Textarea
          value={blurb}
          onChange={(e) => handleBlurbChange(e.target.value)}
          rows={2}
          placeholder="Custom blurb (overrides AI summary)"
          className="text-sm"
        />
      </div>
    </div>
  );
}

function TestSendDialog({ newsletterId }: { newsletterId: string }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    try {
      const res = await fetch(`/api/newsletters/${newsletterId}/test-send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      toast.success(`Test sent to ${to}`);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Send className="mr-2 h-4 w-4" /> Test send
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send test email</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Recipient</Label>
          <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@example.com" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={send} disabled={!to || sending}>
            {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Send test
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ScheduleDialog({ newsletterId, onScheduled }: { newsletterId: string; onScheduled: () => void }) {
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      const res = await fetch(`/api/newsletters/${newsletterId}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduledFor: new Date(when).toISOString() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      toast.success("Scheduled");
      setOpen(false);
      onScheduled();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Calendar className="mr-2 h-4 w-4" /> Schedule
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Schedule send</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Date &amp; time</Label>
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!when || busy}>Schedule</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ManualHtmlEditor({
  newsletterId,
  currentOverride,
  currentHtml,
  onSaved,
}: {
  newsletterId: string;
  currentOverride: string;
  currentHtml: string;
  onSaved: (html: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [html, setHtml] = useState(currentOverride || currentHtml);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(`/api/newsletters/${newsletterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ htmlContentOverride: html }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      toast.success("Saved override");
      onSaved(html);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    if (!confirm("Discard manual override and revert to generated HTML?")) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/newsletters/${newsletterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ htmlContentOverride: null }),
      });
      if (!res.ok) throw new Error("Reset failed");
      toast.success("Override cleared");
      onSaved("");
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm">
          <Code2 className="mr-2 h-4 w-4" /> Raw HTML
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full max-w-3xl flex-col p-0 sm:max-w-3xl">
        <SheetHeader className="border-b p-4">
          <SheetTitle>Manual HTML editor</SheetTitle>
        </SheetHeader>
        <textarea
          value={html}
          onChange={(e) => setHtml(e.target.value)}
          className="flex-1 resize-none border-0 bg-card p-4 font-mono text-xs focus:outline-none"
          spellCheck={false}
        />
        <div className="flex items-center justify-between border-t p-4">
          <Button variant="outline" onClick={reset} disabled={saving}>
            Reset to generated
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save override
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

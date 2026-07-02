"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Eye } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export type StyleGuideRules = {
  bodyRules: string;
  titleCaseRules: string;
};

type Props = {
  initial: StyleGuideRules;
  canEdit: boolean;
};

export function StyleRulesDialog({ initial, canEdit }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [bodyRules, setBodyRules] = useState(initial.bodyRules);
  const [titleCaseRules, setTitleCaseRules] = useState(initial.titleCaseRules);
  const [saving, setSaving] = useState(false);

  // Reset fields to the latest saved values whenever the dialog opens.
  function openDialog() {
    setBodyRules(initial.bodyRules);
    setTitleCaseRules(initial.titleCaseRules);
    setOpen(true);
  }

  async function save() {
    if (!canEdit) return;
    if (!bodyRules.trim() || !titleCaseRules.trim()) {
      toast.error("Both rule sets are required.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/style-guide", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bodyRules, titleCaseRules }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to save style rules");
      }
      toast.success("Style rules saved — applied to every translation from now on.");
      setOpen(false);
      // Refresh server data so the dialog reopens with the saved values.
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save style rules");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={openDialog}>
        {canEdit ? <Pencil className="mr-2 h-3.5 w-3.5" /> : <Eye className="mr-2 h-3.5 w-3.5" />}
        {canEdit ? "Edit style rules" : "View style rules"}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editorial style rules</DialogTitle>
            <DialogDescription>
              Applied on top of every voice for translation and SEO. Changes take effect
              immediately — no deploy needed.
              {!canEdit ? " Only an admin can edit these." : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Body rules (all translated text)</Label>
              <Textarea
                value={bodyRules}
                onChange={(e) => setBodyRules(e.target.value)}
                readOnly={!canEdit}
                rows={14}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label>Title-case rules (headlines &amp; SEO titles)</Label>
              <Textarea
                value={titleCaseRules}
                onChange={(e) => setTitleCaseRules(e.target.value)}
                readOnly={!canEdit}
                rows={6}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {canEdit ? "Cancel" : "Close"}
            </Button>
            {canEdit ? (
              <Button type="button" onClick={save} disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

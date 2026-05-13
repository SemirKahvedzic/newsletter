"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CircleOff, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

export type StoryStatus = "draft" | "published" | "changed" | "archived";

type Props = {
  entryId: string;
  status: StoryStatus;
  /** Hide labels (icon only) — useful for tight list rows. */
  iconOnly?: boolean;
};

export function StoryStateActions({ entryId, status, iconOnly = false }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<"publish" | "unpublish" | null>(null);

  const canPublish = status === "draft" || status === "changed";
  const canUnpublish = status === "published" || status === "changed";

  async function call(kind: "publish" | "unpublish") {
    if (kind === "unpublish") {
      if (!window.confirm("Move this story to Draft? It will disappear from the Delivery API.")) return;
    }
    setBusy(kind);
    try {
      const res = await fetch(`/api/contentful/stories/${entryId}/${kind}`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Failed (${res.status})`);
      if (kind === "publish") {
        toast.success(json.alreadyPublished ? "Story is already up to date" : "Story published");
      } else {
        toast.success(json.wasPublished ? "Story moved to Draft" : "Story was already a draft");
      }
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  if (!canPublish && !canUnpublish) return null;

  return (
    <div className="flex items-center gap-1">
      {canPublish && (
        <Button
          variant={status === "changed" ? "outline" : "default"}
          size="sm"
          onClick={() => call("publish")}
          disabled={busy !== null}
          title={status === "changed" ? "Publish pending changes" : "Publish"}
        >
          {busy === "publish" ? (
            <Loader2 className={iconOnly ? "h-3 w-3 animate-spin" : "mr-1 h-3 w-3 animate-spin"} />
          ) : (
            <Upload className={iconOnly ? "h-3 w-3" : "mr-1 h-3 w-3"} />
          )}
          {!iconOnly && (status === "changed" ? "Publish changes" : "Publish")}
        </Button>
      )}
      {canUnpublish && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => call("unpublish")}
          disabled={busy !== null}
          title="Move to Draft"
        >
          {busy === "unpublish" ? (
            <Loader2 className={iconOnly ? "h-3 w-3 animate-spin" : "mr-1 h-3 w-3 animate-spin"} />
          ) : (
            <CircleOff className={iconOnly ? "h-3 w-3" : "mr-1 h-3 w-3"} />
          )}
          {!iconOnly && "Unpublish"}
        </Button>
      )}
    </div>
  );
}

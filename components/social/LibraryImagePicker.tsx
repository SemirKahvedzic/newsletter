"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn, formatBytes } from "@/lib/utils";

export type LibraryImage = {
  key: string;
  url: string;
  size?: number;
  lastModified?: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (images: LibraryImage[]) => void;
  alreadyPickedKeys?: string[];
  maxSelectable?: number;
};

export function LibraryImagePicker({
  open,
  onOpenChange,
  onPick,
  alreadyPickedKeys = [],
  maxSelectable = 10,
}: Props) {
  const [items, setItems] = useState<LibraryImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Record<string, LibraryImage>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/images/library", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? `Failed (${res.status})`);
      setItems(json.items ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load library");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setSelected({});
      load();
    }
  }, [open, load]);

  const selectedCount = Object.keys(selected).length;

  function toggle(item: LibraryImage) {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[item.key]) {
        delete next[item.key];
      } else {
        if (Object.keys(next).length >= maxSelectable) {
          toast.error(`Max ${maxSelectable} images per platform`);
          return prev;
        }
        next[item.key] = item;
      }
      return next;
    });
  }

  function confirm() {
    onPick(Object.values(selected));
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-4xl overflow-hidden">
        <DialogHeader>
          <DialogTitle>Attach images from library</DialogTitle>
          <DialogDescription>
            Pick one or more images from your saved library (last 50). Tap to select.
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-2 max-h-[55vh] overflow-y-auto px-2">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
            </div>
          ) : items.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No images in library. Save some on the Images page first.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {items.map((it) => {
                const isSelected = Boolean(selected[it.key]);
                const isAlreadyPicked = alreadyPickedKeys.includes(it.key);
                return (
                  <button
                    key={it.key}
                    type="button"
                    onClick={() => toggle(it)}
                    className={cn(
                      "relative overflow-hidden rounded-sm border bg-muted text-left transition-all",
                      isSelected ? "ring-2 ring-champagne" : "hover:border-foreground/30",
                      isAlreadyPicked && !isSelected ? "opacity-50" : ""
                    )}
                    title={isAlreadyPicked ? "Already attached to this platform" : it.key}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={it.url}
                      alt=""
                      loading="lazy"
                      className="aspect-square w-full object-cover"
                    />
                    {isSelected ? (
                      <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-champagne text-background">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : null}
                    {isAlreadyPicked && !isSelected ? (
                      <span className="absolute left-1 top-1 rounded-sm bg-background/80 px-1 text-[9px] uppercase tracking-wide">
                        Attached
                      </span>
                    ) : null}
                    <span className="block truncate px-1 py-0.5 text-[10px] text-muted-foreground">
                      {it.size ? formatBytes(it.size) : it.key}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter className="flex items-center justify-between gap-2 sm:justify-between">
          <span className="text-xs text-muted-foreground">
            {selectedCount} of {maxSelectable} selected
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={confirm} disabled={selectedCount === 0}>
              Attach {selectedCount > 0 ? `(${selectedCount})` : ""}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

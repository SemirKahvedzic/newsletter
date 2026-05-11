"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { TonePreset } from "@prisma/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Props = { presets: TonePreset[] };

export function TonePresetEditor({ presets }: Props) {
  const [selectedId, setSelectedId] = useState(presets[0]?.id ?? null);
  const selected = presets.find((p) => p.id === selectedId);
  const [name, setName] = useState(selected?.name ?? "");
  const [description, setDescription] = useState(selected?.description ?? "");
  const [systemPrompt, setSystemPrompt] = useState(selected?.systemPrompt ?? "");
  const [saving, setSaving] = useState(false);

  function select(p: TonePreset) {
    setSelectedId(p.id);
    setName(p.name);
    setDescription(p.description ?? "");
    setSystemPrompt(p.systemPrompt);
  }

  async function save() {
    if (!selectedId) return;
    setSaving(true);
    try {
      // Settings endpoint to be implemented; for now, a placeholder.
      toast.info("Editing presets via UI is read-only in v1 — edit prisma/seed.ts and re-seed for now.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <div className="space-y-1">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => select(p)}
            className={`flex w-full items-start gap-2 rounded-sm border p-3 text-left text-sm transition-colors ${
              selectedId === p.id ? "border-champagne bg-champagne/10" : "hover:bg-secondary/60"
            }`}
          >
            <div className="flex-1">
              <p className="font-medium">{p.name}</p>
              <p className="line-clamp-1 text-xs text-muted-foreground">{p.description}</p>
            </div>
            {p.isDefault ? <Badge variant="accent">Default</Badge> : null}
          </button>
        ))}
      </div>

      {selected ? (
        <Card className="p-5">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>System prompt</Label>
              <Textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                rows={18}
                className="font-mono text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button onClick={save} disabled={saving}>
                Save preset
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="p-12 text-center text-sm text-muted-foreground">Select a preset to edit</Card>
      )}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

type Env = { id: string; status: string };

type Props = {
  environments: Env[];
  current: string;
};

function isProductionEnv(id: string): boolean {
  return id === "master" || id === "main" || id === "production" || id === "prod";
}

export function EnvironmentSwitcherClient({ environments, current }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [value, setValue] = useState(current);

  async function change(next: string) {
    if (next === value) return;
    if (isProductionEnv(next)) {
      if (!window.confirm(`Switch to "${next}" (production)?\nAll publish/edit actions will go to production.`)) {
        return;
      }
    }
    setBusy(true);
    try {
      const res = await fetch("/api/contentful/environment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ environmentId: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Failed (${res.status})`);
      setValue(next);
      toast.success(`Switched to ${next}`);
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to switch environment");
    } finally {
      setBusy(false);
    }
  }

  const list = environments.length > 0 ? environments : [{ id: current, status: "ready" }];
  const showLoading = busy || pending;

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs uppercase tracking-wide text-muted-foreground">Env</span>
      <Select value={value} onValueChange={change} disabled={showLoading}>
        <SelectTrigger className="h-8 w-[140px] text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {list.map((e) => (
            <SelectItem key={e.id} value={e.id} className="text-xs">
              {e.id}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {showLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
      {isProductionEnv(value) && (
        <Badge variant="destructive" className="text-[10px]">
          Production
        </Badge>
      )}
    </div>
  );
}

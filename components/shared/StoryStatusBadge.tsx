import { StoryStatus, SyncStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";

const STATUS_VARIANT: Record<StoryStatus, "default" | "secondary" | "outline" | "accent" | "destructive" | "success" | "warning"> = {
  DRAFT: "outline",
  TRANSLATING: "warning",
  TRANSLATED: "secondary",
  REVIEWING: "warning",
  APPROVED: "accent",
  SYNCED: "success",
  PUBLISHED: "success",
  ARCHIVED: "outline",
  FAILED: "destructive",
};

export function StoryStatusBadge({ status }: { status: StoryStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{status.toLowerCase()}</Badge>;
}

const SYNC_VARIANT: Record<SyncStatus, "default" | "secondary" | "outline" | "destructive" | "success" | "warning"> = {
  PENDING: "outline",
  IN_PROGRESS: "warning",
  SUCCESS: "success",
  FAILED: "destructive",
  STALE: "warning",
};

export function SyncStatusBadge({ status }: { status: SyncStatus }) {
  return <Badge variant={SYNC_VARIANT[status]}>{status.toLowerCase()}</Badge>;
}

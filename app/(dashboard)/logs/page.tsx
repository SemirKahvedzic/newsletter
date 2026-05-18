import { notFound } from "next/navigation";
import type { ActivityAction, ActivityEntity } from "@prisma/client";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isSuperAdminFromDb } from "@/lib/auth/superAdmin";
import { LogsClient, type LogRow } from "./LogsClient";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 100;

type SearchParams = {
  entity?: string;
  action?: string;
};

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await auth();
  // 404 (not 403) so the route is invisible to anyone but the super-admin.
  if (!(await isSuperAdminFromDb(session))) notFound();

  const sp = await searchParams;
  const entity = sp.entity ? (sp.entity as ActivityEntity) : undefined;
  const action = sp.action ? (sp.action as ActivityAction) : undefined;

  const where: { entity?: ActivityEntity; action?: ActivityAction } = {};
  if (entity) where.entity = entity;
  if (action) where.action = action;

  const events = await db.activityLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: PAGE_SIZE,
    include: {
      actor: { select: { name: true, email: true, role: true } },
    },
  });

  const rows: LogRow[] = events.map((e) => ({
    id: e.id,
    createdAt: e.createdAt.toISOString(),
    action: e.action,
    entity: e.entity,
    entityId: e.entityId,
    entityLabel: e.entityLabel,
    actorName: e.actor ? (e.actor.name ?? e.actor.email) : null,
    actorRole: e.actor?.role ?? null,
    guestName: e.guestName,
    metadata: e.metadata as Record<string, unknown> | null,
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="eyebrow">Audit</p>
        <h1 className="font-display text-3xl tracking-tight">Activity logs</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Chronological record of who created, edited, deleted, or otherwise touched
          editorial content. Newest first. Showing up to {PAGE_SIZE} most recent events.
        </p>
      </header>

      <LogsClient rows={rows} currentEntity={entity ?? null} currentAction={action ?? null} />
    </div>
  );
}

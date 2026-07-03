import { notFound } from "next/navigation";
import type { ActivityAction, ActivityEntity } from "@prisma/client";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isSuperAdminFromDb } from "@/lib/auth/superAdmin";
import { LogsClient, type LogRow } from "./LogsClient";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

type SearchParams = {
  entity?: string;
  action?: string;
  page?: string;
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

  const page = Math.max(1, Number(sp.page) || 1);

  const [total, events] = await Promise.all([
    db.activityLog.count({ where }),
    db.activityLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        actor: { select: { name: true, email: true, role: true } },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // For DELETED rows, check whether the soft-deleted record still exists and
  // can be brought back. Bulk-fetch by entity type to keep this O(2) queries
  // regardless of how many delete events are in the page.
  const deletedLinkIds = events
    .filter((e) => e.action === "DELETED" && e.entity === "PREVIEW_LINK")
    .map((e) => e.entityId);
  const deletedCommentIds = events
    .filter((e) => e.action === "DELETED" && e.entity === "NEWSLETTER_COMMENT")
    .map((e) => e.entityId);

  const [restorableLinks, restorableComments] = await Promise.all([
    deletedLinkIds.length > 0
      ? db.newsletterPreviewLink.findMany({
          where: { id: { in: deletedLinkIds }, deletedAt: { not: null } },
          select: { id: true },
        })
      : Promise.resolve([] as { id: string }[]),
    deletedCommentIds.length > 0
      ? db.newsletterComment.findMany({
          where: { id: { in: deletedCommentIds }, deletedAt: { not: null } },
          select: {
            id: true,
            // Block restoring an orphan comment whose parent link is still
            // soft-deleted — admin must restore the link first.
            previewLink: { select: { deletedAt: true } },
          },
        })
      : Promise.resolve([] as { id: string; previewLink: { deletedAt: Date | null } | null }[]),
  ]);

  const restorableLinkIds = new Set(restorableLinks.map((l) => l.id));
  const restorableCommentIds = new Set(
    restorableComments.filter((c) => !c.previewLink?.deletedAt).map((c) => c.id),
  );

  const rows: LogRow[] = events.map((e) => {
    const restorable =
      e.action === "DELETED" &&
      ((e.entity === "PREVIEW_LINK" && restorableLinkIds.has(e.entityId)) ||
        (e.entity === "NEWSLETTER_COMMENT" && restorableCommentIds.has(e.entityId)));
    return {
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
      restorable,
    };
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="eyebrow">Audit</p>
        <h1 className="font-display text-3xl tracking-tight">Activity logs</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Chronological record of who created, edited, deleted, or otherwise touched
          editorial content. Newest first. {total.toLocaleString()} event
          {total === 1 ? "" : "s"} total.
        </p>
      </header>

      <LogsClient
        rows={rows}
        currentEntity={entity ?? null}
        currentAction={action ?? null}
        page={page}
        totalPages={totalPages}
        total={total}
      />
    </div>
  );
}

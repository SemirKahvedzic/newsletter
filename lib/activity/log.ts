import type { ActivityAction, ActivityEntity, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";

export type LogActivityInput = {
  actorId?: string | null;
  guestName?: string | null;
  action: ActivityAction;
  entity: ActivityEntity;
  entityId: string;
  entityLabel: string;
  metadata?: Record<string, unknown> | null;
};

/**
 * Fire-and-forget audit-log write. Never throws — a logging failure should
 * never break the action being logged.
 */
export async function logActivity(input: LogActivityInput): Promise<void> {
  try {
    await db.activityLog.create({
      data: {
        actorId: input.actorId ?? null,
        guestName: input.guestName ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
        // Keep label short enough that the log row stays light.
        entityLabel: input.entityLabel.slice(0, 300),
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  } catch (err) {
    logger.warn({ err, input }, "Failed to write activity log");
  }
}

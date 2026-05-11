import { NewsletterStatus, StoryStatus, type Newsletter } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { generateNewsletterIntro, summarizeStory } from "@/lib/services/claude.service";
import { renderNewsletter } from "@/lib/email/render";

export type NewsletterWithStories = Awaited<ReturnType<typeof getNewsletterWithStories>>;

export async function getNewsletterWithStories(id: string) {
  return db.newsletter.findUniqueOrThrow({
    where: { id },
    include: {
      tonePreset: true,
      createdBy: true,
      stories: {
        orderBy: { position: "asc" },
        include: {
          story: {
            include: { heroImage: true },
          },
        },
      },
    },
  });
}

export async function createDraft(input: {
  title: string;
  createdById: string;
  tonePresetId?: string | null;
}): Promise<Newsletter> {
  return db.newsletter.create({
    data: {
      title: input.title,
      createdById: input.createdById,
      tonePresetId: input.tonePresetId ?? undefined,
      status: NewsletterStatus.DRAFT,
    },
  });
}

export async function findEligibleStories(limit = 5) {
  return db.story.findMany({
    where: {
      status: StoryStatus.SYNCED,
      usedInNewsletterId: null,
    },
    orderBy: { approvedAt: "asc" },
    take: limit,
    include: { heroImage: true },
  });
}

export async function attachApprovedStories(
  newsletterId: string,
  storyIds?: string[]
): Promise<NewsletterWithStories> {
  const ids = storyIds ?? (await findEligibleStories(5)).map((s) => s.id);
  if (ids.length === 0) throw new Error("No eligible stories");
  if (ids.length > 5) throw new Error("Maximum 5 stories per newsletter");

  await db.$transaction(async (tx) => {
    await tx.newsletterStory.deleteMany({ where: { newsletterId } });
    for (let i = 0; i < ids.length; i++) {
      await tx.newsletterStory.create({
        data: { newsletterId, storyId: ids[i], position: i },
      });
    }
    await tx.story.updateMany({
      where: { id: { in: ids } },
      data: { usedInNewsletterId: newsletterId },
    });
  });

  return getNewsletterWithStories(newsletterId);
}

export async function reorderStories(
  newsletterId: string,
  order: { storyId: string; position: number }[]
): Promise<void> {
  await db.$transaction(async (tx) => {
    // Move all to negative positions first to avoid unique conflict
    for (const o of order) {
      await tx.newsletterStory.update({
        where: { newsletterId_storyId: { newsletterId, storyId: o.storyId } },
        data: { position: -1 - o.position },
      });
    }
    for (const o of order) {
      await tx.newsletterStory.update({
        where: { newsletterId_storyId: { newsletterId, storyId: o.storyId } },
        data: { position: o.position },
      });
    }
  });
}

export async function generatePerStorySummaries(newsletterId: string): Promise<void> {
  const newsletter = await getNewsletterWithStories(newsletterId);
  await Promise.all(
    newsletter.stories.map(async (ns) => {
      if (ns.customBlurb) return; // skip if editor wrote their own
      if (!ns.story.titleEn || !ns.story.bodyEn) return;
      const blurb = await summarizeStory({
        storyId: ns.storyId,
        newsletterId,
        titleEn: ns.story.titleEn,
        bodyEn: ns.story.bodyEn,
        maxWords: 60,
        tonePresetId: newsletter.tonePresetId,
      });
      await db.newsletterStory.update({
        where: { newsletterId_storyId: { newsletterId, storyId: ns.storyId } },
        data: { customBlurb: blurb },
      });
    })
  );
}

export async function generateIntro(newsletterId: string): Promise<{ introEn: string; introIt: string }> {
  const newsletter = await getNewsletterWithStories(newsletterId);
  const stories = newsletter.stories
    .filter((ns) => ns.story.titleEn)
    .map((ns) => ({
      titleEn: ns.story.titleEn!,
      excerptEn: ns.story.excerptEn ?? null,
    }));
  const intro = await generateNewsletterIntro({
    newsletterId,
    issueNumber: newsletter.issueNumber,
    stories,
    tonePresetId: newsletter.tonePresetId,
  });
  await db.newsletter.update({
    where: { id: newsletterId },
    data: { introEn: intro.introEn, introIt: intro.introIt },
  });
  return intro;
}

export async function renderAndPersist(newsletterId: string): Promise<{ html: string; text: string }> {
  const newsletter = await getNewsletterWithStories(newsletterId);
  const { html, text } = await renderNewsletter(newsletter);
  await db.newsletter.update({
    where: { id: newsletterId },
    data: { htmlContent: html, textContent: text },
  });
  return { html, text };
}

export async function schedule(newsletterId: string, when: Date): Promise<Newsletter> {
  return db.newsletter.update({
    where: { id: newsletterId },
    data: {
      status: NewsletterStatus.SCHEDULED,
      scheduledFor: when,
    },
  });
}

/**
 * End-to-end flow:
 *  1. Find 5 eligible stories (or bail on cron trigger)
 *  2. Create draft + attach stories
 *  3. Generate per-story summaries in parallel
 *  4. Generate editorial intro
 *  5. Render HTML/text and persist
 *
 * Used by both manual button and Sunday cron.
 */
export async function generateWeeklyNewsletter(input: {
  trigger: "manual" | "cron";
  createdById: string;
  title?: string;
  tonePresetId?: string | null;
}): Promise<Newsletter | null> {
  const eligible = await findEligibleStories(5);
  if (eligible.length < 5) {
    if (input.trigger === "cron") {
      logger.info({ found: eligible.length }, "newsletter: fewer than 5 eligible stories, skipping");
      return null;
    }
    throw new Error(`Need 5 eligible stories, found ${eligible.length}`);
  }

  const title = input.title ?? `Roarington Weekly — ${new Date().toLocaleDateString("en-GB")}`;
  const draft = await createDraft({
    title,
    createdById: input.createdById,
    tonePresetId: input.tonePresetId,
  });

  await db.newsletter.update({ where: { id: draft.id }, data: { status: NewsletterStatus.GENERATING } });

  try {
    await attachApprovedStories(draft.id, eligible.map((s) => s.id));
    await generatePerStorySummaries(draft.id);
    await generateIntro(draft.id);
    await renderAndPersist(draft.id);

    return db.newsletter.update({
      where: { id: draft.id },
      data: { status: NewsletterStatus.DRAFT },
    });
  } catch (err) {
    logger.error({ err, newsletterId: draft.id }, "newsletter: generation failed");
    await db.newsletter.update({
      where: { id: draft.id },
      data: { status: NewsletterStatus.FAILED },
    });
    throw err;
  }
}

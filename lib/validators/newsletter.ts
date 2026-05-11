import { z } from "zod";

export const createNewsletterSchema = z.object({
  title: z.string().min(2),
  tonePresetId: z.string().optional().nullable(),
  storyIds: z.array(z.string()).max(5).optional(),
  autoGenerate: z.boolean().optional().default(false),
});

export const updateNewsletterSchema = z.object({
  title: z.string().min(2).optional(),
  introEn: z.string().optional().nullable(),
  introIt: z.string().optional().nullable(),
  htmlContentOverride: z.string().optional().nullable(),
  tonePresetId: z.string().optional().nullable(),
  version: z.number().int().optional(),
});

export const reorderSchema = z.object({
  order: z
    .array(z.object({ storyId: z.string(), position: z.number().int().min(0).max(4) }))
    .min(1)
    .max(5),
});

export const scheduleSchema = z.object({
  scheduledFor: z.string().datetime(),
});

export const testSendSchema = z.object({
  to: z.string().email(),
});

import { z } from "zod";

export const createStorySchema = z.object({
  titleIt: z.string().min(2),
  subtitleIt: z.string().optional().nullable(),
  bodyIt: z.string().min(20),
  category: z.string().optional().nullable(),
  tonePresetId: z.string().optional().nullable(),
});

export const updateStorySchema = z.object({
  titleIt: z.string().min(2).optional(),
  titleEn: z.string().min(2).optional(),
  subtitleIt: z.string().optional().nullable(),
  subtitleEn: z.string().optional().nullable(),
  bodyIt: z.string().min(20).optional(),
  bodyEn: z.string().min(20).optional(),
  excerptIt: z.string().optional().nullable(),
  excerptEn: z.string().optional().nullable(),
  category: z.string().optional().nullable(),
  tonePresetId: z.string().optional().nullable(),
  version: z.number().int().optional(),
});

export type CreateStoryInput = z.infer<typeof createStorySchema>;
export type UpdateStoryInput = z.infer<typeof updateStorySchema>;

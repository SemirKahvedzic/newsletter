import { db } from "@/lib/db";

const FALLBACK = `You write for Roarington, a luxury automotive editorial brand.
Voice: restrained, evocative, sensory. Concrete details over adjectives. No superlatives. No exclamation marks. Preserve proper nouns and technical specs.`;

let cache: { id: string; systemPrompt: string } | null = null;

export async function getTonePrompt(presetId?: string | null): Promise<{ id: string; systemPrompt: string; name: string }> {
  if (presetId) {
    const preset = await db.tonePreset.findUnique({ where: { id: presetId } });
    if (preset) return { id: preset.id, systemPrompt: preset.systemPrompt, name: preset.name };
  }

  if (cache) {
    const preset = await db.tonePreset.findUnique({ where: { id: cache.id } });
    if (preset) return { id: preset.id, systemPrompt: preset.systemPrompt, name: preset.name };
  }

  const defaultPreset = await db.tonePreset.findFirst({ where: { isDefault: true } });
  if (defaultPreset) {
    cache = { id: defaultPreset.id, systemPrompt: defaultPreset.systemPrompt };
    return { id: defaultPreset.id, systemPrompt: defaultPreset.systemPrompt, name: defaultPreset.name };
  }

  return { id: "fallback", systemPrompt: FALLBACK, name: "Fallback" };
}

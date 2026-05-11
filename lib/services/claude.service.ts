import Anthropic from "@anthropic-ai/sdk";
import { AIGenerationType, AIGenerationStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { getTonePrompt } from "@/lib/prompts/tones";
import { TRANSLATE_SYSTEM, buildTranslateUserMessage } from "@/lib/prompts/translate";
import { SUMMARIZE_SYSTEM, buildSummarizeUserMessage } from "@/lib/prompts/summarize";
import { INTRO_SYSTEM, buildIntroUserMessage } from "@/lib/prompts/intro";
import { EXCERPT_SYSTEM, buildExcerptUserMessage } from "@/lib/prompts/excerpt";
import { TRANSLATE_RAW_SYSTEM, buildTranslateRawUserMessage } from "@/lib/prompts/translateRaw";
import { SEO_META_SYSTEM, buildSeoMetaUserMessage } from "@/lib/prompts/seoMeta";

const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

type CallParams = {
  systemPrompt: string;
  userMessage: string;
  maxTokens: number;
  type: AIGenerationType;
  storyId?: string | null;
  newsletterId?: string | null;
  tonePresetName?: string | null;
  expectJson?: boolean;
};

async function callClaude(params: CallParams): Promise<{ text: string; raw: Anthropic.Messages.Message }> {
  const started = Date.now();
  const generation = await db.aIGeneration.create({
    data: {
      type: params.type,
      storyId: params.storyId ?? undefined,
      newsletterId: params.newsletterId ?? undefined,
      model: env.CLAUDE_MODEL,
      tonePreset: params.tonePresetName ?? undefined,
      input: params.userMessage,
      status: AIGenerationStatus.PENDING,
    },
  });

  try {
    const message = await client.messages.create({
      model: env.CLAUDE_MODEL,
      max_tokens: params.maxTokens,
      // System prompt as cached block — system prompt + tone preset reused across calls
      system: [
        {
          type: "text",
          text: params.systemPrompt,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: params.userMessage }],
    });

    const text = message.content
      .filter((b): b is Anthropic.Messages.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");

    const usage = message.usage as Anthropic.Messages.Usage & {
      cache_creation_input_tokens?: number;
      cache_read_input_tokens?: number;
    };

    await db.aIGeneration.update({
      where: { id: generation.id },
      data: {
        output: text,
        promptTokens: usage.input_tokens,
        outputTokens: usage.output_tokens,
        cacheReadTokens: usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
        status: AIGenerationStatus.SUCCESS,
        durationMs: Date.now() - started,
      },
    });

    return { text, raw: message };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err: msg, type: params.type }, "Claude call failed");
    await db.aIGeneration.update({
      where: { id: generation.id },
      data: {
        status: AIGenerationStatus.FAILED,
        error: msg,
        durationMs: Date.now() - started,
      },
    });
    throw err;
  }
}

function parseJson<T>(text: string): T {
  // Defensively strip markdown fences in case the model adds them
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
}

// ────────────────────────────────────────────────────────────────────────
// Public API
// ────────────────────────────────────────────────────────────────────────

export type TranslationResult = {
  titleEn: string;
  subtitleEn: string | null;
  bodyEn: string;
  excerptEn: string;
};

export async function translateStory(input: {
  storyId: string;
  titleIt: string;
  subtitleIt?: string | null;
  bodyIt: string;
  tonePresetId?: string | null;
}): Promise<TranslationResult> {
  const tone = await getTonePrompt(input.tonePresetId);
  const system = `${TRANSLATE_SYSTEM}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;
  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildTranslateUserMessage(input),
    maxTokens: 4096,
    type: AIGenerationType.TRANSLATION,
    storyId: input.storyId,
    tonePresetName: tone.name,
    expectJson: true,
  });
  return parseJson<TranslationResult>(text);
}

export async function summarizeStory(input: {
  storyId?: string | null;
  newsletterId?: string | null;
  titleEn: string;
  bodyEn: string;
  maxWords?: number;
  tonePresetId?: string | null;
}): Promise<string> {
  const tone = await getTonePrompt(input.tonePresetId);
  const system = `${SUMMARIZE_SYSTEM}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;
  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildSummarizeUserMessage(input),
    maxTokens: 400,
    type: AIGenerationType.SUMMARY,
    storyId: input.storyId,
    newsletterId: input.newsletterId,
    tonePresetName: tone.name,
  });
  return text.trim();
}

export type IntroResult = { introEn: string; introIt: string };

export async function generateNewsletterIntro(input: {
  newsletterId: string;
  issueNumber?: number;
  stories: { titleEn: string; excerptEn?: string | null }[];
  tonePresetId?: string | null;
}): Promise<IntroResult> {
  const tone = await getTonePrompt(input.tonePresetId);
  const system = `${INTRO_SYSTEM}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;
  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildIntroUserMessage(input),
    maxTokens: 1200,
    type: AIGenerationType.INTRO,
    newsletterId: input.newsletterId,
    tonePresetName: tone.name,
    expectJson: true,
  });
  return parseJson<IntroResult>(text);
}

/**
 * Translate a freeform Italian document to English. Returns plain text with
 * paragraph breaks preserved. No structure parsing — output is what Claude wrote.
 */
export async function translateDocument(input: {
  bodyIt: string;
  tonePresetId?: string | null;
}): Promise<string> {
  const tone = await getTonePrompt(input.tonePresetId);
  const system = `${TRANSLATE_RAW_SYSTEM}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;
  // Approximate token budget: input chars/3, doubled headroom for output.
  const approxOutputTokens = Math.min(8000, Math.max(2000, Math.ceil(input.bodyIt.length / 2)));
  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildTranslateRawUserMessage(input.bodyIt),
    maxTokens: approxOutputTokens,
    type: AIGenerationType.TRANSLATION,
    tonePresetName: tone.name,
  });
  return text.trim();
}

export type SeoMetaResult = {
  seoTitle: string;
  seoDescription: string;
  abstract: string;
};

const ABSTRACT_LIMIT = 150;
const SEO_TITLE_LIMIT = 65;
const SEO_DESCRIPTION_LIMIT = 165;

/**
 * Generate SEO title, SEO description, and a ≤150-char abstract for an English
 * article body. One Claude call returning JSON.
 *
 * If Claude exceeds a limit we trim at the last word boundary as a safety net
 * — better to ship a slightly shorter line than break downstream consumers.
 */
export async function generateSeoMeta(input: {
  storyId?: string | null;
  titleEn?: string;
  bodyEn: string;
  tonePresetId?: string | null;
}): Promise<SeoMetaResult> {
  const tone = await getTonePrompt(input.tonePresetId);
  const system = `${SEO_META_SYSTEM}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;
  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildSeoMetaUserMessage(input),
    maxTokens: 600,
    type: AIGenerationType.SEO_META,
    storyId: input.storyId,
    tonePresetName: tone.name,
    expectJson: true,
  });
  const raw = parseJson<SeoMetaResult>(text);
  return {
    seoTitle: clampLine(raw.seoTitle, SEO_TITLE_LIMIT),
    seoDescription: clampLine(raw.seoDescription, SEO_DESCRIPTION_LIMIT),
    abstract: clampLine(raw.abstract, ABSTRACT_LIMIT),
  };
}

function clampLine(value: string, limit: number): string {
  const cleaned = (value ?? "").replace(/\s+/g, " ").trim().replace(/^["']|["']$/g, "");
  if (cleaned.length <= limit) return cleaned;
  // Trim at the last word boundary before the limit, then add an ellipsis only
  // if we lost trailing content other than punctuation.
  const cut = cleaned.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  const sliced = lastSpace > 40 ? cut.slice(0, lastSpace) : cut;
  return sliced.replace(/[,;:.\s]+$/, "");
}

export async function generateExcerpt(input: {
  storyId?: string | null;
  locale: "it" | "en";
  titleEn?: string;
  body: string;
  tonePresetId?: string | null;
}): Promise<string> {
  const tone = await getTonePrompt(input.tonePresetId);
  const system = `${EXCERPT_SYSTEM}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;
  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildExcerptUserMessage(input),
    maxTokens: 200,
    type: AIGenerationType.EXCERPT,
    storyId: input.storyId,
    tonePresetName: tone.name,
  });
  return text.trim().replace(/^["']|["']$/g, "");
}

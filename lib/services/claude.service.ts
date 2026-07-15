import Anthropic from "@anthropic-ai/sdk";
import { AIGenerationType, AIGenerationStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { getTonePrompt } from "@/lib/prompts/tones";
import { TRANSLATE_RAW_SYSTEM, buildTranslateRawUserMessage } from "@/lib/prompts/translateRaw";
import { SEO_META_SYSTEM, buildSeoMetaUserMessage } from "@/lib/prompts/seoMeta";
import { getStyleGuide } from "@/lib/prompts/styleGuide";
import {
  NEWSLETTER_INTRO_SYSTEM,
  buildNewsletterIntroUserMessage,
  type NewsletterSourceArticle,
} from "@/lib/prompts/newsletter";
import {
  buildSocialSystem,
  buildSocialUserMessage,
  SOCIAL_TEXT_SYSTEM,
  buildSocialTextUserMessage,
  type SocialPlatform,
} from "@/lib/prompts/social";
import { STYLE_CHECK_SYSTEM, buildStyleCheckUserMessage } from "@/lib/prompts/styleCheck";
import { normalizeTypography } from "@/lib/text/typography";

const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

type CallParams = {
  systemPrompt: string;
  userMessage: string;
  maxTokens: number;
  type: AIGenerationType;
  storyId?: string | null;
  tonePresetName?: string | null;
  expectJson?: boolean;
};

async function callClaude(params: CallParams): Promise<{ text: string; raw: Anthropic.Messages.Message }> {
  const started = Date.now();
  const generation = await db.aIGeneration.create({
    data: {
      type: params.type,
      storyId: params.storyId ?? undefined,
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

/**
 * Translate a freeform Italian document to English. Returns plain text with
 * paragraph breaks preserved. No structure parsing — output is what Claude wrote.
 */
export async function translateDocument(input: {
  bodyIt: string;
  tonePresetId?: string | null;
}): Promise<string> {
  const [tone, style] = await Promise.all([getTonePrompt(input.tonePresetId), getStyleGuide()]);
  const system = `${TRANSLATE_RAW_SYSTEM}\n\n${style.bodyRules}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;
  // Approximate token budget: input chars/3, doubled headroom for output.
  const approxOutputTokens = Math.min(8000, Math.max(2000, Math.ceil(input.bodyIt.length / 2)));
  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildTranslateRawUserMessage(input.bodyIt),
    maxTokens: approxOutputTokens,
    type: AIGenerationType.TRANSLATION,
    tonePresetName: tone.name,
  });
  return normalizeTypography(text.trim());
}

export type SeoMetaResult = {
  title: string;
  seoTitle: string;
  seoDescription: string;
  abstract: string;
  newsletterTitle: string;
  newsletterSummary: string;
};

const TITLE_LIMIT = 120;
const ABSTRACT_LIMIT = 150;
const SEO_TITLE_LIMIT = 65;
const SEO_DESCRIPTION_LIMIT = 165;
const NEWSLETTER_META_TITLE_LIMIT = 70;
const NEWSLETTER_META_SUMMARY_LIMIT = 280;

/**
 * Generate SEO title, SEO description, a ≤150-char abstract, plus the newsletter
 * title and ≤280-char newsletter summary for an English article body. One Claude
 * call returning JSON. The newsletter fields are the "newsletter dio" pulled
 * verbatim into a newsletter item when this doc is picked for an issue.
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
  const [tone, style] = await Promise.all([getTonePrompt(input.tonePresetId), getStyleGuide()]);
  const system = `${SEO_META_SYSTEM}\n\n${style.titleCaseRules}\n\n${style.bodyRules}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;
  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildSeoMetaUserMessage(input),
    maxTokens: 800,
    type: AIGenerationType.SEO_META,
    storyId: input.storyId,
    tonePresetName: tone.name,
    expectJson: true,
  });
  const raw = parseJson<SeoMetaResult>(text);
  return {
    title: clampLine(raw.title, TITLE_LIMIT),
    seoTitle: clampLine(raw.seoTitle, SEO_TITLE_LIMIT),
    seoDescription: clampLine(raw.seoDescription, SEO_DESCRIPTION_LIMIT),
    abstract: clampLine(raw.abstract, ABSTRACT_LIMIT),
    newsletterTitle: clampLine(raw.newsletterTitle, NEWSLETTER_META_TITLE_LIMIT),
    newsletterSummary: clampLine(raw.newsletterSummary, NEWSLETTER_META_SUMMARY_LIMIT),
  };
}

// ────────────────────────────────────────────────────────────────────────
// Newsletter intro generation
// ────────────────────────────────────────────────────────────────────────
// Per-story copy (title + summary) is created during translation and pulled
// verbatim into each item; the only thing generated at build time is the intro.

const NEWSLETTER_INTRO_LIMIT = 500;

export async function generateNewsletterIntro(input: {
  articles: NewsletterSourceArticle[];
  tonePresetId?: string | null;
}): Promise<{ intro: string }> {
  if (input.articles.length !== 5) {
    throw new Error(`Newsletter requires exactly 5 articles; received ${input.articles.length}.`);
  }

  const [tone, style] = await Promise.all([getTonePrompt(input.tonePresetId), getStyleGuide()]);
  const system = `${NEWSLETTER_INTRO_SYSTEM}\n\n${style.bodyRules}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;

  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildNewsletterIntroUserMessage(input.articles),
    maxTokens: 500,
    type: AIGenerationType.INTRO,
    tonePresetName: tone.name,
    expectJson: true,
  });

  const raw = parseJson<{ intro: string }>(text);
  return { intro: clampLine(raw.intro, NEWSLETTER_INTRO_LIMIT) };
}

// ────────────────────────────────────────────────────────────────────────
// Social posts (LinkedIn / Instagram / Facebook)
// ────────────────────────────────────────────────────────────────────────

export type SocialPlatformResult = {
  body: string;
  hashtags: string[];
};

export type SocialTemplateResult = Partial<Record<SocialPlatform, SocialPlatformResult>>;

export async function generateSocialPosts(input: {
  title: string;
  body: string;
  platforms: SocialPlatform[];
  tonePresetId?: string | null;
}): Promise<SocialTemplateResult> {
  if (input.platforms.length === 0) {
    throw new Error("Pick at least one platform.");
  }

  const [tone, style] = await Promise.all([getTonePrompt(input.tonePresetId), getStyleGuide()]);
  const system = `${buildSocialSystem(input.platforms)}\n\n${style.bodyRules}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;

  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildSocialUserMessage({ title: input.title, body: input.body }),
    maxTokens: 1600,
    type: AIGenerationType.SUMMARY,
    tonePresetName: tone.name,
    expectJson: true,
  });

  const raw = parseJson<Record<string, { body?: string; hashtags?: string[] }>>(text);
  const result: SocialTemplateResult = {};
  for (const p of input.platforms) {
    const entry = raw?.[p];
    if (!entry || typeof entry.body !== "string" || !Array.isArray(entry.hashtags)) {
      throw new Error(`Model response missing fields for "${p}".`);
    }
    result[p] = {
      body: normalizeTypography(entry.body.trim()),
      hashtags: entry.hashtags
        .map((t) => String(t).trim())
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t}`))
        .map((t) => t.replace(/\s+/g, "")),
    };
  }
  return result;
}

// ────────────────────────────────────────────────────────────────────────
// Unified social text (one ≤200-char caption + hashtags)
// ────────────────────────────────────────────────────────────────────────
// Generated during translation and stored on the TranslatedDocument, then
// pulled verbatim into the Social page — same "generate once, reuse" pattern
// as the newsletter copy.

const SOCIAL_TEXT_LIMIT = 200;

export type SocialTextResult = {
  text: string;
  hashtags: string[];
};

export async function generateSocialText(input: {
  title: string;
  body: string;
  tonePresetId?: string | null;
}): Promise<SocialTextResult> {
  const [tone, style] = await Promise.all([getTonePrompt(input.tonePresetId), getStyleGuide()]);
  const system = `${SOCIAL_TEXT_SYSTEM}\n\n${style.bodyRules}\n\nTONE PRESET — ${tone.name}:\n${tone.systemPrompt}`;

  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildSocialTextUserMessage({ title: input.title, body: input.body }),
    maxTokens: 400,
    type: AIGenerationType.SUMMARY,
    tonePresetName: tone.name,
    expectJson: true,
  });

  const raw = parseJson<{ text?: string; hashtags?: string[] }>(text);
  if (typeof raw?.text !== "string" || !Array.isArray(raw.hashtags)) {
    throw new Error("Model response missing social text fields.");
  }
  return {
    text: clampLine(raw.text, SOCIAL_TEXT_LIMIT),
    hashtags: raw.hashtags
      .map((t) => String(t).trim())
      .filter(Boolean)
      .map((t) => (t.startsWith("#") ? t : `#${t}`))
      .map((t) => t.replace(/\s+/g, "")),
  };
}

// ────────────────────────────────────────────────────────────────────────
// Style-guide compliance check
// ────────────────────────────────────────────────────────────────────────
// Paste any English text and verify it against the editorial Style Guide
// (body + title-case rules). Returns a verdict, the specific violations, and
// a corrected version. Read-only — nothing is persisted.

export type StyleCheckIssue = {
  quote: string;
  problem: string;
  rule: string;
};

export type StyleCheckResult = {
  compliant: boolean;
  issues: StyleCheckIssue[];
  corrected: string;
};

export async function checkStyleCompliance(input: { text: string }): Promise<StyleCheckResult> {
  const style = await getStyleGuide();
  const system = `${STYLE_CHECK_SYSTEM}\n\nTITLE-CASE RULES:\n${style.titleCaseRules}\n\nBODY STYLE RULES:\n${style.bodyRules}`;

  const { text } = await callClaude({
    systemPrompt: system,
    userMessage: buildStyleCheckUserMessage(input.text),
    maxTokens: 2000,
    type: AIGenerationType.SUMMARY,
    expectJson: true,
  });

  const raw = parseJson<Partial<StyleCheckResult>>(text);
  const issues = Array.isArray(raw.issues)
    ? raw.issues
        .filter((i): i is StyleCheckIssue => Boolean(i) && typeof i === "object")
        .map((i) => ({
          quote: String(i.quote ?? "").trim(),
          problem: String(i.problem ?? "").trim(),
          rule: String(i.rule ?? "").trim(),
        }))
        .filter((i) => i.problem.length > 0)
    : [];
  return {
    compliant: Boolean(raw.compliant) && issues.length === 0,
    issues,
    corrected:
      typeof raw.corrected === "string" && raw.corrected.trim()
        ? normalizeTypography(raw.corrected)
        : input.text,
  };
}

function clampLine(value: string, limit: number): string {
  const cleaned = normalizeTypography(
    (value ?? "").replace(/\s+/g, " ").trim().replace(/^["']|["']$/g, ""),
  );
  if (cleaned.length <= limit) return cleaned;
  // Trim at the last word boundary before the limit, then add an ellipsis only
  // if we lost trailing content other than punctuation.
  const cut = cleaned.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  const sliced = lastSpace > 40 ? cut.slice(0, lastSpace) : cut;
  return sliced.replace(/[,;:.\s]+$/, "");
}


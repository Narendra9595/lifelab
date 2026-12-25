import { LocaleCode } from "@/domain/locales";
import { buildCacheKey, readCache, writeCache } from "./cache";
import { recordUsage, sarvamFetchJson } from "./client";

interface TranslateResponse {
  request_id?: string;
  translated_text: string;
  source_language_code?: string;
}

/**
 * Translates UI / lesson guidance using Sarvam `mayura:v1` (conversational, <= 1000 chars)
 * or `sarvam-translate:v1` (formal/longer, <= 2000 chars), always preserving international 0-9 numerals
 * so prices and quantities never drift across scripts.
 */
export async function translateWithSarvam(input: {
  text: string;
  sourceLocale: LocaleCode | "auto";
  targetLocale: LocaleCode;
}): Promise<{
  translatedText: string;
  model: "mayura:v1" | "sarvam-translate:v1";
  cached: boolean;
}> {
  const clean = input.text.trim();
  if (!clean || input.sourceLocale === input.targetLocale) {
    return { translatedText: clean, model: "mayura:v1", cached: true };
  }

  const useFormal = clean.length > 900;
  const model: "mayura:v1" | "sarvam-translate:v1" = useFormal
    ? "sarvam-translate:v1"
    : "mayura:v1";

  const cacheKey = buildCacheKey({
    model,
    src: input.sourceLocale,
    dst: input.targetLocale,
    text: clean,
  });

  const cached = readCache("translate", cacheKey);
  if (cached) {
    recordUsage("translate", { cacheHits: 1 });
    return { translatedText: cached, model, cached: true };
  }

  const body: Record<string, unknown> = {
    input: clean.slice(0, useFormal ? 1950 : 950),
    source_language_code: input.sourceLocale,
    target_language_code: input.targetLocale,
    model,
    numerals_format: "international",
  };

  if (!useFormal) {
    body.mode = "modern-colloquial";
  }

  const resp = await sarvamFetchJson<TranslateResponse>("/translate", body);

  // Official rate: ₹20 per 10,000 characters = ₹2 per 1,000 characters
  recordUsage("translate", {
    calls: 1,
    inputUnits: clean.length,
    estimatedCreditsInr: (clean.length / 1000) * 2,
  });

  const translated = (resp.translated_text ?? clean).trim();
  writeCache("translate", cacheKey, translated);

  return { translatedText: translated, model, cached: false };
}

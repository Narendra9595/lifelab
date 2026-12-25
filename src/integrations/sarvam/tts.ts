import { LOCALE_CATALOG, LocaleCode } from "@/domain/locales";
import { buildCacheKey, readCache, writeCache } from "./cache";
import { recordUsage, SarvamApiError, sarvamFetchJson } from "./client";

interface BulbulResponse {
  request_id?: string;
  audios?: string[];
}

export interface SynthesizeResult {
  audioBase64: string;
  mimeType: string;
  model: "bulbul:v4-flash" | "bulbul:v3";
  speaker: string;
  cached: boolean;
}

/**
 * Synthesizes natural Indian-language coach audio via Bulbul v4-flash (`POST /text-to-speech`)
 * with automatic content-hash caching (zero repeated credit cost) and `bulbul:v3` fallback.
 */
export async function synthesizeWithBulbul(input: {
  text: string;
  locale: LocaleCode;
  pace?: number;
}): Promise<SynthesizeResult> {
  const cleanText = input.text.trim().slice(0, 500);
  if (!cleanText) {
    throw new Error("Text to synthesize cannot be empty.");
  }

  const localeInfo = LOCALE_CATALOG[input.locale];
  const pace = input.pace ?? 0.96;
  const cacheKey = buildCacheKey({
    model: "bulbul:v4-flash",
    locale: input.locale,
    speaker: localeInfo.bulbulV4Speaker,
    pace,
    text: cleanText,
  });

  const cachedAudio = readCache("tts", cacheKey);
  if (cachedAudio) {
    recordUsage("bulbul", { cacheHits: 1 });
    return {
      audioBase64: cachedAudio,
      mimeType: "audio/wav",
      model: "bulbul:v4-flash",
      speaker: localeInfo.bulbulV4Speaker,
      cached: true,
    };
  }

  const trackChars = (chars: number) => {
    // Official rate: ₹2 per 1,000 characters
    recordUsage("bulbul", {
      calls: 1,
      inputUnits: chars,
      estimatedCreditsInr: (chars / 1000) * 2,
    });
  };

  try {
    const resp = await sarvamFetchJson<BulbulResponse>("/text-to-speech", {
      inputs: [cleanText],
      target_language_code: input.locale,
      model: "bulbul:v4-flash",
      speaker: localeInfo.bulbulV4Speaker,
      pace,
      speech_sample_rate: 22050,
      enable_preprocessing: true,
    });

    const audioBase64 = resp.audios?.[0];
    if (!audioBase64) {
      throw new Error("Bulbul v4-flash returned no audio payload.");
    }

    trackChars(cleanText.length);
    writeCache("tts", cacheKey, audioBase64);

    return {
      audioBase64,
      mimeType: "audio/wav",
      model: "bulbul:v4-flash",
      speaker: localeInfo.bulbulV4Speaker,
      cached: false,
    };
  } catch (err) {
    // If Bulbul v4-flash rejects a speaker/locale combination with HTTP 400/422, try bulbul:v3 fallback once
    if (err instanceof SarvamApiError && (err.status === 400 || err.status === 422)) {
      const respV3 = await sarvamFetchJson<BulbulResponse>("/text-to-speech", {
        inputs: [cleanText],
        target_language_code: input.locale,
        model: "bulbul:v3",
        speaker: localeInfo.bulbulV3Speaker,
        pace,
        speech_sample_rate: 22050,
        enable_preprocessing: true,
      });

      const audioBase64 = respV3.audios?.[0];
      if (!audioBase64) {
        throw new Error("Bulbul v3 fallback returned no audio payload.");
      }

      trackChars(cleanText.length);
      writeCache("tts", cacheKey, audioBase64);

      return {
        audioBase64,
        mimeType: "audio/wav",
        model: "bulbul:v3",
        speaker: localeInfo.bulbulV3Speaker,
        cached: false,
      };
    }

    throw err;
  }
}

import { LocaleCode } from "@/domain/locales";
import { recordUsage, sarvamFetchMultipart } from "./client";

export interface SaarasResponse {
  request_id?: string;
  transcript: string;
  language_code?: string | null;
}

export interface TranscribeInput {
  audioBuffer: Buffer;
  filename: string;
  mimeType: string;
  languageCode?: LocaleCode | "unknown";
  mode?: "transcribe" | "translate" | "codemix" | "verbatim" | "translit";
  estimatedSeconds?: number;
}

/**
 * Transcribes short push-to-talk audio (<= 30s) via Sarvam Saaras v4 (`POST /speech-to-text`).
 */
export async function transcribeWithSaaras(input: TranscribeInput): Promise<{
  transcript: string;
  detectedLanguage: string | null;
  model: "saaras:v4";
}> {
  if (input.audioBuffer.byteLength === 0) {
    throw new Error("Audio clip is empty.");
  }
  if (input.audioBuffer.byteLength > 10 * 1024 * 1024) {
    throw new Error("Audio clip exceeds 10 MB safety limit (keep push-to-talk under 30 seconds).");
  }

  const form = new FormData();
  const blob = new Blob([new Uint8Array(input.audioBuffer)], {
    type: input.mimeType || "audio/webm",
  });
  form.append("file", blob, input.filename || "clip.webm");
  form.append("model", "saaras:v4");
  form.append("mode", input.mode ?? "transcribe");
  if (input.languageCode && input.languageCode !== "unknown") {
    form.append("language_code", input.languageCode);
  }

  const resp = await sarvamFetchMultipart<SaarasResponse>("/speech-to-text", form);

  const estSeconds = Math.max(2, Math.min(30, input.estimatedSeconds ?? 8));
  // Official rate: ₹0.49 / minute
  recordUsage("saaras", {
    calls: 1,
    inputUnits: estSeconds,
    estimatedCreditsInr: (estSeconds / 60) * 0.49,
  });

  return {
    transcript: (resp.transcript ?? "").trim(),
    detectedLanguage: resp.language_code ?? null,
    model: "saaras:v4",
  };
}

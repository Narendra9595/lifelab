import { NextRequest, NextResponse } from "next/server";
import { isSupportedLocale, LocaleCode } from "@/domain/locales";
import { getRuntimeModeStatus } from "@/integrations/sarvam/client";
import { transcribeWithSaaras } from "@/integrations/sarvam/speech";
import { checkRateLimit } from "@/server/rate-limit";
import { getOrCreateGuestToken } from "@/server/session-auth";

export async function POST(request: NextRequest) {
  const { token } = await getOrCreateGuestToken();
  const rate = checkRateLimit(`stt:${token}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Voice input rate limit reached. Try again in ${rate.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const runtime = getRuntimeModeStatus();
  if (runtime.mode !== "live-sarvam") {
    return NextResponse.json(
      {
        error:
          "Live voice transcription (Saaras v4) requires SARVAM_API_KEY in .env.local. You can type your goal or question directly.",
        mode: runtime.mode,
      },
      { status: 503 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data with audio file." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing audio file." }, { status: 400 });
  }

  const localeRaw = String(formData.get("language_code") ?? "unknown");
  const languageCode: LocaleCode | "unknown" = isSupportedLocale(localeRaw)
    ? localeRaw
    : "unknown";
  const modeRaw = String(formData.get("mode") ?? "transcribe");
  const mode =
    modeRaw === "codemix" || modeRaw === "translate" || modeRaw === "transcribe"
      ? modeRaw
      : "transcribe";

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await transcribeWithSaaras({
      audioBuffer: buffer,
      filename: file.name || "recording.webm",
      mimeType: file.type || "audio/webm",
      languageCode,
      mode,
    });
    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not transcribe audio. Please type your text instead.",
      },
      { status: 502 }
    );
  }
}

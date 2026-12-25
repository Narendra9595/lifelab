import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupportedLocale, LocaleCode } from "@/domain/locales";
import { getRuntimeModeStatus } from "@/integrations/sarvam/client";
import { translateWithSarvam } from "@/integrations/sarvam/translate";
import { checkRateLimit } from "@/server/rate-limit";
import { getOrCreateGuestToken } from "@/server/session-auth";

const TranslateSchema = z.object({
  texts: z.array(z.string().trim().min(1).max(600)).min(1).max(16),
  sourceLocale: z.string().default("en-IN"),
  targetLocale: z.string(),
});

export async function POST(request: NextRequest) {
  const { token } = await getOrCreateGuestToken();
  const rate = checkRateLimit(`tr:${token}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Translation rate limit reached." }, { status: 429 });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = TranslateSchema.safeParse(body);
  if (!parsed.success || !isSupportedLocale(parsed.data.targetLocale)) {
    return NextResponse.json({ error: "Invalid translation request." }, { status: 400 });
  }

  const targetLocale: LocaleCode = parsed.data.targetLocale;
  const sourceLocale: LocaleCode | "auto" = isSupportedLocale(parsed.data.sourceLocale)
    ? parsed.data.sourceLocale
    : "en-IN";

  if (sourceLocale === targetLocale) {
    return NextResponse.json({
      ok: true,
      mode: "identity",
      translations: parsed.data.texts,
    });
  }

  const runtime = getRuntimeModeStatus();
  if (runtime.mode !== "live-sarvam") {
    return NextResponse.json({
      ok: true,
      mode: runtime.mode,
      translations: parsed.data.texts,
      note: "Live lesson translation requires SARVAM_API_KEY; static UI buttons are already localized.",
    });
  }

  try {
    const results = await Promise.all(
      parsed.data.texts.map((text) =>
        translateWithSarvam({ text, sourceLocale, targetLocale })
      )
    );
    return NextResponse.json({
      ok: true,
      mode: "live-sarvam",
      model: results[0]?.model ?? "mayura:v1",
      translations: results.map((r) => r.translatedText),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Translation failed.",
        translations: parsed.data.texts,
      },
      { status: 502 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupportedLocale, LocaleCode } from "@/domain/locales";
import { getRuntimeModeStatus } from "@/integrations/sarvam/client";
import { synthesizeWithBulbul } from "@/integrations/sarvam/tts";
import { checkRateLimit } from "@/server/rate-limit";
import { getOrCreateGuestToken } from "@/server/session-auth";

const SynthesizeSchema = z.object({
  text: z.string().trim().min(1).max(500),
  locale: z.string().default("en-IN"),
});

export async function POST(request: NextRequest) {
  const { token } = await getOrCreateGuestToken();
  const rate = checkRateLimit(`tts:${token}`, 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Voice playback rate limit reached. Try again in ${rate.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const runtime = getRuntimeModeStatus();
  if (runtime.mode !== "live-sarvam") {
    return NextResponse.json(
      {
        error:
          "Live voice playback (Bulbul v4-flash) requires SARVAM_API_KEY in .env.local. Text coaching remains fully active.",
        mode: runtime.mode,
      },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = SynthesizeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide valid text (1–500 chars)." }, { status: 400 });
  }

  const locale: LocaleCode = isSupportedLocale(parsed.data.locale)
    ? parsed.data.locale
    : "en-IN";

  try {
    const res = await synthesizeWithBulbul({
      text: parsed.data.text,
      locale,
    });
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Voice synthesis failed. Text guidance is still displayed.",
      },
      { status: 502 }
    );
  }
}

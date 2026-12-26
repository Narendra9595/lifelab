import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupportedLocale, LocaleCode } from "@/domain/locales";
import { getSourcesByIds } from "@/domain/sources";
import { routeGoalDeterministically } from "@/domain/template-registry";
import { getRuntimeModeStatus } from "@/integrations/sarvam/client";
import { generateAnyScenarioWith105B } from "@/integrations/sarvam/llm";
import { checkRateLimit } from "@/server/rate-limit";
import { attachGuestCookie, getOrCreateGuestToken } from "@/server/session-auth";
import { listCuratedScenarios, saveScenarioManifest } from "@/server/store";

const GenerateRequestSchema = z.object({
  goalText: z.string().trim().min(3).max(320),
  locale: z.string().default("en-IN"),
  difficulty: z.enum(["beginner", "intermediate"]).optional(),
});

export async function POST(request: NextRequest) {
  const { token, isNew } = await getOrCreateGuestToken();
  const rate = checkRateLimit(`gen:${token}`, 12, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${rate.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = GenerateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter a clear learning goal (3–320 characters)." },
      { status: 400 }
    );
  }

  const locale: LocaleCode = isSupportedLocale(parsed.data.locale)
    ? parsed.data.locale
    : "en-IN";
  const goalText = parsed.data.goalText;
  const runtime = getRuntimeModeStatus();

  if (runtime.mode === "live-sarvam") {
    try {
      const llmResult = await generateAnyScenarioWith105B(
        goalText,
        locale,
        parsed.data.difficulty
      );
      if (llmResult.status === "compiled") {
        const saved = saveScenarioManifest(llmResult.scenario.compiled.manifest);
        const res = NextResponse.json({
          status: "ready",
          sourceMode: "live-sarvam-105b",
          scenario: saved.compiled.manifest,
          steps: saved.compiled.steps,
          sources: getSourcesByIds(saved.compiled.manifest.sourceIds),
        });
        return isNew ? attachGuestCookie(res, token) : res;
      }

      if (llmResult.status === "unsupported") {
        const suggested = pickCuratedByTemplate(llmResult.suggestedTemplateId, goalText);
        const res = NextResponse.json({
          status: "unsupported",
          sourceMode: "live-sarvam-105b",
          reason: llmResult.reason,
          guidance:
            "LifeLab only runs checked, deterministic simulations — we never fake an exercise when actions can't be verified objectively. Try one of our 3 active skill families below.",
          suggestedScenario: suggested.compiled.manifest,
        });
        return isNew ? attachGuestCookie(res, token) : res;
      }

      const curatedFallback = pickCuratedByTemplate(llmResult.templateId, goalText);
      const res = NextResponse.json({
        status: "ready",
        sourceMode: "curated-fallback-after-validation",
        fallbackNote:
          "AI-generated variables did not pass strict solvability checks, so we loaded our closest verified practice lesson.",
        scenario: curatedFallback.compiled.manifest,
        steps: curatedFallback.compiled.steps,
        sources: getSourcesByIds(curatedFallback.compiled.manifest.sourceIds),
      });
      return isNew ? attachGuestCookie(res, token) : res;
    } catch (err) {
      const curatedFallback = pickCuratedByTemplate(undefined, goalText);
      const res = NextResponse.json({
        status: "ready",
        sourceMode: "curated-fallback-api-error",
        fallbackNote:
          err instanceof Error
            ? `Live Sarvam generation unavailable (${err.message}). Loaded verified curated lesson instead.`
            : "Live Sarvam generation unavailable. Loaded verified curated lesson instead.",
        scenario: curatedFallback.compiled.manifest,
        steps: curatedFallback.compiled.steps,
        sources: getSourcesByIds(curatedFallback.compiled.manifest.sourceIds),
      });
      return isNew ? attachGuestCookie(res, token) : res;
    }
  }

  // Offline / Curated mode
  const deterministicRoute = routeGoalDeterministically(goalText);
  if (!deterministicRoute.isImplemented || !deterministicRoute.matchedTemplate) {
    const suggested = listCuratedScenarios()[0];
    const res = NextResponse.json({
      status: "unsupported",
      sourceMode: runtime.mode,
      reason: deterministicRoute.reason,
      guidance:
        "Try asking to practice ordering food/groceries, spotting a KYC or job scam, applying for a public scheme form, or booking a clinic appointment.",
      suggestedScenario: suggested.compiled.manifest,
    });
    return isNew ? attachGuestCookie(res, token) : res;
  }

  const matched = pickCuratedByTemplate(deterministicRoute.matchedTemplate.id, goalText);
  const res = NextResponse.json({
    status: "ready",
    sourceMode: runtime.mode,
    fallbackNote:
      "Running in Curated Offline Mode (add SARVAM_API_KEY in .env.local to compile custom AI scenarios with Sarvam 105B).",
    scenario: matched.compiled.manifest,
    steps: matched.compiled.steps,
    sources: getSourcesByIds(matched.compiled.manifest.sourceIds),
  });
  return isNew ? attachGuestCookie(res, token) : res;
}

function pickCuratedByTemplate(templateId: string | undefined, goalText: string) {
  const all = listCuratedScenarios();
  const lower = goalText.toLowerCase();

  if (templateId === "messaging-safety-v1") {
    const safety = all.filter((s) => s.templateId === "messaging-safety-v1");
    if (lower.includes("job") || lower.includes("recruit") || lower.includes("work from home")) {
      return safety[1] ?? safety[0] ?? all[0];
    }
    return safety[0] ?? all[0];
  }

  if (templateId === "appointment-booking-v1") {
    const forms = all.filter((s) => s.templateId === "appointment-booking-v1");
    if (lower.includes("doctor") || lower.includes("clinic") || lower.includes("hospital") || lower.includes("appointment")) {
      return forms[1] ?? forms[0] ?? all[0];
    }
    return forms[0] ?? all[0];
  }

  if (templateId === "banking-transfer-v1") {
    const bank = all.filter((s) => s.templateId === "banking-transfer-v1");
    if (lower.includes("bill") || lower.includes("electric") || lower.includes("power")) {
      return bank[1] ?? bank[0] ?? all[0];
    }
    return bank[0] ?? all[0];
  }

  const commerce = all.filter((s) => s.templateId === "commerce-order-v1");
  if (lower.includes("milk") || lower.includes("grocery") || lower.includes("banana")) {
    return commerce[1] ?? commerce[0] ?? all[0];
  }
  if (lower.includes("medicine") || lower.includes("pharmacy") || lower.includes("ors")) {
    return commerce[2] ?? commerce[0] ?? all[0];
  }
  return commerce[0] ?? all[0];
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupportedLocale, LocaleCode } from "@/domain/locales";
import { getRuntimeModeStatus } from "@/integrations/sarvam/client";
import { generateUnifiedCoachReplyWith105B } from "@/integrations/sarvam/llm";
import { PrismCoachingTriage, triageUnifiedLearnerWithPrism } from "@/integrations/sarvam/prism";
import { checkRateLimit } from "@/server/rate-limit";
import { readGuestToken } from "@/server/session-auth";
import {
  appendCoachMessage,
  getActiveAttempt,
  getCompiledScenarioById,
  getPracticeSession,
} from "@/server/store";

const CoachRequestSchema = z.object({
  userMessage: z.string().trim().max(260).optional(),
  locale: z.string().optional(),
  includePrismTriage: z.boolean().default(true),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const token = await readGuestToken();
  if (!token) {
    return NextResponse.json({ error: "Session cookie missing." }, { status: 401 });
  }

  const rate = checkRateLimit(`coach:${token}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Coach cooldown active. Try again in ${rate.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const session = getPracticeSession(id, token);
  if (!session) {
    return NextResponse.json({ error: "Practice session not found." }, { status: 404 });
  }
  const scenario = getCompiledScenarioById(session.scenarioId);
  if (!scenario) {
    return NextResponse.json({ error: "Scenario unavailable." }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = CoachRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid coach request." }, { status: 400 });
  }

  const locale: LocaleCode =
    parsed.data.locale && isSupportedLocale(parsed.data.locale)
      ? parsed.data.locale
      : session.locale;

  const attempt = getActiveAttempt(session);
  const runtime = getRuntimeModeStatus();

  let coachReply: string;
  let source: "sarvam-105b" | "deterministic-coach" = "deterministic-coach";
  let prismTriage: PrismCoachingTriage | undefined;

  if (runtime.mode === "live-sarvam") {
    try {
      const [llmRes, prismRes] = await Promise.all([
        generateUnifiedCoachReplyWith105B({
          scenario,
          state: attempt.state,
          evaluation: attempt.evaluation,
          replay: attempt.replay,
          userQuestion: parsed.data.userMessage,
          locale,
          sessionId: session.sessionId,
        }),
        parsed.data.includePrismTriage
          ? triageUnifiedLearnerWithPrism({
              scenario,
              state: attempt.state,
              evaluation: attempt.evaluation,
              userMessage: parsed.data.userMessage,
            }).catch(() => undefined)
          : Promise.resolve(undefined),
      ]);
      coachReply = llmRes.reply;
      source = "sarvam-105b";
      prismTriage = prismRes;
    } catch {
      coachReply = buildDeterministicCoachHint(attempt.evaluation, attempt.replay);
      source = "deterministic-coach";
    }
  } else {
    coachReply = buildDeterministicCoachHint(attempt.evaluation, attempt.replay);
    source = "deterministic-coach";
  }

  const updatedAttempt = appendCoachMessage({
    sessionId: session.sessionId,
    ownerToken: token,
    learnerMessage: parsed.data.userMessage,
    coachReply,
    locale,
    source,
    prismTriage,
  });

  return NextResponse.json({
    reply: coachReply,
    source,
    prismTriage,
    activeAttempt: updatedAttempt,
  });
}

function buildDeterministicCoachHint(
  evaluation: ReturnType<typeof getActiveAttempt>["evaluation"],
  replay: ReturnType<typeof getActiveAttempt>["replay"]
): string {
  if (evaluation.passed) {
    return "Well done! Every check passed cleanly. Try a fresh unseen variant next to build real-world confidence without hints.";
  }
  if (replay.hasMistake && replay.primaryFailedRule) {
    return replay.coachingTakeaway;
  }
  const nextUnmet = evaluation.checks.find((c) => !c.passed && c.ruleId !== "order-submitted");
  if (nextUnmet) {
    return `Next step: ${nextUnmet.explanation}`;
  }
  return "Everything looks ready — press the confirmation button to verify your practice attempt!";
}

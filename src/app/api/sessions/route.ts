import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupportedLocale, LocaleCode } from "@/domain/locales";
import { getSourcesByIds } from "@/domain/sources";
import { attachGuestCookie, getOrCreateGuestToken } from "@/server/session-auth";
import {
  createPracticeSession,
  getActiveAttempt,
  getCompiledScenarioById,
  summarizeAttempts,
} from "@/server/store";

const CreateSessionSchema = z.object({
  scenarioId: z.string().min(2).max(64),
  locale: z.string().default("en-IN"),
  learningMode: z.enum(["guided", "challenge"]).default("guided"),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = CreateSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Missing or invalid scenarioId." }, { status: 400 });
  }

  const entry = getCompiledScenarioById(parsed.data.scenarioId);
  if (!entry) {
    return NextResponse.json({ error: "Scenario not found." }, { status: 404 });
  }

  const locale: LocaleCode = isSupportedLocale(parsed.data.locale)
    ? parsed.data.locale
    : "en-IN";

  const { token, isNew } = await getOrCreateGuestToken();
  const session = createPracticeSession({
    scenarioId: entry.compiled.manifest.scenarioId,
    locale,
    ownerToken: token,
    learningMode: parsed.data.learningMode,
  });

  const res = NextResponse.json({
    sessionId: session.sessionId,
    locale: session.locale,
    learningMode: session.learningMode,
    scenario: entry.compiled.manifest,
    steps: entry.compiled.steps,
    sources: getSourcesByIds(entry.compiled.manifest.sourceIds),
    activeAttempt: getActiveAttempt(session),
    attempts: summarizeAttempts(session),
  });

  return isNew ? attachGuestCookie(res, token) : res;
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateAnyVariant } from "@/domain/unified-engine";
import { readGuestToken } from "@/server/session-auth";
import {
  createPracticeSession,
  getActiveAttempt,
  getCompiledScenarioById,
  getPracticeSession,
  retryOrRewindSession,
  saveScenarioManifest,
  summarizeAttempts,
} from "@/server/store";

const RetryRequestSchema = z.object({
  mode: z.enum(["rewind", "fresh", "variant"]),
  rewindToEventIndex: z.number().int().min(0).optional(),
  learningMode: z.enum(["guided", "challenge"]).optional(),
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

  const body = await request.json().catch(() => ({}));
  const parsed = RetryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid retry request." }, { status: 400 });
  }

  if (parsed.data.mode === "variant") {
    const existing = getPracticeSession(id, token);
    if (!existing) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }
    const baseScenario = getCompiledScenarioById(existing.scenarioId);
    if (!baseScenario) {
      return NextResponse.json({ error: "Scenario not found." }, { status: 404 });
    }
    const variant = generateAnyVariant(baseScenario, existing.locale, Date.now());
    const saved = saveScenarioManifest(variant.compiled.manifest);
    const newSession = createPracticeSession({
      scenarioId: saved.compiled.manifest.scenarioId,
      locale: existing.locale,
      ownerToken: token,
      learningMode: parsed.data.learningMode ?? "challenge",
    });
    return NextResponse.json({
      mode: "variant",
      newSessionId: newSession.sessionId,
      learningMode: newSession.learningMode,
      scenario: saved.compiled.manifest,
      activeAttempt: getActiveAttempt(newSession),
    });
  }

  const res = retryOrRewindSession({
    sessionId: id,
    ownerToken: token,
    mode: parsed.data.mode,
    rewindToEventIndex: parsed.data.rewindToEventIndex,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  return NextResponse.json({
    mode: parsed.data.mode,
    activeAttempt: res.attempt,
    attempts: summarizeAttempts(res.session),
  });
}

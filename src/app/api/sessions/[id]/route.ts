import { NextRequest, NextResponse } from "next/server";
import { isSupportedLocale } from "@/domain/locales";
import { getSourcesByIds } from "@/domain/sources";
import { readGuestToken } from "@/server/session-auth";
import {
  getActiveAttempt,
  getCompiledScenarioById,
  getPracticeSession,
  summarizeAttempts,
  updateSessionLocale,
} from "@/server/store";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const token = await readGuestToken();
  if (!token) {
    return NextResponse.json({ error: "Session cookie missing." }, { status: 401 });
  }

  const session = getPracticeSession(id, token);
  if (!session) {
    return NextResponse.json({ error: "Practice session not found." }, { status: 404 });
  }

  const entry = getCompiledScenarioById(session.scenarioId);
  if (!entry) {
    return NextResponse.json({ error: "Scenario unavailable." }, { status: 404 });
  }

  return NextResponse.json({
    sessionId: session.sessionId,
    locale: session.locale,
    learningMode: session.learningMode ?? "guided",
    scenario: entry.compiled.manifest,
    steps: entry.compiled.steps,
    sources: getSourcesByIds(entry.compiled.manifest.sourceIds),
    activeAttempt: getActiveAttempt(session),
    attempts: summarizeAttempts(session),
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const token = await readGuestToken();
  if (!token) {
    return NextResponse.json({ error: "Session cookie missing." }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as { locale?: string };
  if (!body.locale || !isSupportedLocale(body.locale)) {
    return NextResponse.json({ error: "Invalid locale." }, { status: 400 });
  }
  const updated = updateSessionLocale({
    sessionId: id,
    ownerToken: token,
    locale: body.locale,
  });
  if (!updated) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, locale: updated.locale });
}

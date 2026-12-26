import crypto from "crypto";
import fs from "fs";
import path from "path";
import { LocaleCode } from "@/domain/locales";
import { DeterministicEvaluation } from "@/domain/rules";
import {
  analyzeUnifiedMistakeReplay,
  AnyAction,
  AnyCompiledScenario,
  AnyScenarioManifest,
  AnyState,
  compileAnyScenario,
  createInitialUnifiedState,
  evaluateUnifiedState,
  getAllCuratedScenarios,
  getStateMeta,
  reduceUnifiedState,
  replayUnifiedEvents,
  UnifiedEvent,
  UnifiedReplayRecord,
} from "@/domain/unified-engine";
import { PrismCoachingTriage } from "@/integrations/sarvam/prism";

export interface CoachMessage {
  id: string;
  role: "coach" | "learner";
  text: string;
  locale: LocaleCode;
  timestamp: string;
  source: "sarvam-105b" | "deterministic-coach";
  prismTriage?: PrismCoachingTriage;
}

export interface AttemptRecord {
  attemptId: string;
  attemptNumber: number;
  parentAttemptId: string | null;
  branchedFromEventIndex: number | null;
  createdAt: string;
  completedAt: string | null;
  hintCount: number;
  events: UnifiedEvent[];
  state: AnyState;
  evaluation: DeterministicEvaluation;
  replay: UnifiedReplayRecord;
  coachMessages: CoachMessage[];
}

export type LearningMode = "guided" | "challenge";

export interface PracticeSession {
  sessionId: string;
  ownerToken: string;
  scenarioId: string;
  locale: LocaleCode;
  learningMode: LearningMode;
  createdAt: string;
  activeAttemptId: string;
  attempts: AttemptRecord[];
}

interface PersistedStore {
  version: number;
  scenarios: Record<string, AnyScenarioManifest>;
  sessions: Record<string, PracticeSession>;
}

const DATA_DIR = path.join(process.cwd(), ".lifelab-data");
const STORE_FILE = path.join(DATA_DIR, "store-v2.json");

const globalForStore = globalThis as unknown as {
  __lifelabStoreV2?: PersistedStore;
  __lifelabCompiledCacheV2?: Map<string, AnyCompiledScenario>;
};

function loadStore(): PersistedStore {
  if (globalForStore.__lifelabStoreV2) return globalForStore.__lifelabStoreV2;

  const initial: PersistedStore = { version: 2, scenarios: {}, sessions: {} };

  for (const compiled of getAllCuratedScenarios()) {
    initial.scenarios[compiled.compiled.manifest.scenarioId] = compiled.compiled.manifest;
  }

  try {
    if (fs.existsSync(STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, "utf8")) as PersistedStore;
      if (parsed.version === 2) {
        initial.scenarios = { ...initial.scenarios, ...(parsed.scenarios ?? {}) };
        initial.sessions = parsed.sessions ?? {};
      }
    }
  } catch {
    // Keep clean store on parse error
  }

  globalForStore.__lifelabStoreV2 = initial;
  globalForStore.__lifelabCompiledCacheV2 = new Map();
  return initial;
}

function persistStore(store: PersistedStore) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), "utf8");
  } catch {
    // Non-fatal on read-only hosts
  }
}

export function saveScenarioManifest(manifest: AnyScenarioManifest): AnyCompiledScenario {
  const compiled = compileAnyScenario(manifest);
  if (!compiled.ok) {
    throw new Error(`Cannot save invalid manifest: ${compiled.errors.join("; ")}`);
  }
  const store = loadStore();
  store.scenarios[manifest.scenarioId] = manifest;
  globalForStore.__lifelabCompiledCacheV2?.set(manifest.scenarioId, compiled.scenario);
  persistStore(store);
  return compiled.scenario;
}

export function getCompiledScenarioById(scenarioId: string): AnyCompiledScenario | null {
  const store = loadStore();
  const cached = globalForStore.__lifelabCompiledCacheV2?.get(scenarioId);
  if (cached) return cached;

  const manifest = store.scenarios[scenarioId];
  if (!manifest) return null;

  const compiled = compileAnyScenario(manifest);
  if (!compiled.ok) return null;
  globalForStore.__lifelabCompiledCacheV2?.set(scenarioId, compiled.scenario);
  return compiled.scenario;
}

export function listCuratedScenarios(): AnyCompiledScenario[] {
  return getAllCuratedScenarios();
}

function buildAttempt(
  scenario: AnyCompiledScenario,
  attemptNumber: number,
  options?: {
    parentAttemptId?: string | null;
    branchedFromEventIndex?: number | null;
    seedEvents?: UnifiedEvent[];
  }
): AttemptRecord {
  const seedEvents = options?.seedEvents ?? [];
  const state =
    seedEvents.length > 0
      ? replayUnifiedEvents(scenario, seedEvents)
      : createInitialUnifiedState(scenario);
  const evaluation = evaluateUnifiedState(state, scenario);
  const replay = analyzeUnifiedMistakeReplay(seedEvents, state, scenario, evaluation);

  return {
    attemptId: `att_${crypto.randomBytes(6).toString("hex")}`,
    attemptNumber,
    parentAttemptId: options?.parentAttemptId ?? null,
    branchedFromEventIndex: options?.branchedFromEventIndex ?? null,
    createdAt: new Date().toISOString(),
    completedAt: null,
    hintCount: 0,
    events: [...seedEvents],
    state,
    evaluation,
    replay,
    coachMessages: [],
  };
}

export function createPracticeSession(input: {
  scenarioId: string;
  locale: LocaleCode;
  ownerToken: string;
  learningMode?: LearningMode;
}): PracticeSession {
  const scenario = getCompiledScenarioById(input.scenarioId);
  if (!scenario) {
    throw new Error(`Scenario "${input.scenarioId}" not found.`);
  }

  const store = loadStore();
  const firstAttempt = buildAttempt(scenario, 1);
  const session: PracticeSession = {
    sessionId: `ses_${crypto.randomBytes(8).toString("hex")}`,
    ownerToken: input.ownerToken,
    scenarioId: input.scenarioId,
    locale: input.locale,
    learningMode: input.learningMode ?? "guided",
    createdAt: new Date().toISOString(),
    activeAttemptId: firstAttempt.attemptId,
    attempts: [firstAttempt],
  };

  store.sessions[session.sessionId] = session;
  persistStore(store);
  return session;
}

export function getPracticeSession(
  sessionId: string,
  ownerToken?: string
): PracticeSession | null {
  const store = loadStore();
  const session = store.sessions[sessionId];
  if (!session) return null;
  if (ownerToken && session.ownerToken !== ownerToken) return null;
  return session;
}

export function getActiveAttempt(session: PracticeSession): AttemptRecord {
  const found = session.attempts.find((a) => a.attemptId === session.activeAttemptId);
  return found ?? session.attempts[session.attempts.length - 1];
}

export function summarizeAttempts(session: PracticeSession) {
  return session.attempts.map((a) => {
    const meta = getStateMeta(a.state);
    return {
      attemptId: a.attemptId,
      attemptNumber: a.attemptNumber,
      branchedFromEventIndex: a.branchedFromEventIndex,
      createdAt: a.createdAt,
      completedAt: a.completedAt,
      hintCount: a.hintCount,
      stepCount: meta.stepCount,
      scorePercent: a.evaluation.scorePercent,
      passed: a.evaluation.passed,
      status: a.evaluation.status,
    };
  });
}

export function dispatchSessionEvent(input: {
  sessionId: string;
  ownerToken: string;
  eventId: string;
  action: AnyAction;
}):
  | {
      ok: true;
      session: PracticeSession;
      attempt: AttemptRecord;
      deduplicated: boolean;
    }
  | { ok: false; error: string; status: number } {
  const store = loadStore();
  const session = store.sessions[input.sessionId];
  if (!session) return { ok: false, error: "Practice session not found.", status: 404 };
  if (session.ownerToken !== input.ownerToken) {
    return { ok: false, error: "Session access denied.", status: 403 };
  }

  const scenario = getCompiledScenarioById(session.scenarioId);
  if (!scenario) return { ok: false, error: "Scenario manifest unavailable.", status: 404 };

  const attempt = getActiveAttempt(session);

  if (attempt.events.some((e) => e.eventId === input.eventId)) {
    return { ok: true, session, attempt, deduplicated: true };
  }

  const reduced = reduceUnifiedState(attempt.state, input.action, scenario);
  if (!reduced.ok) {
    return { ok: false, error: reduced.error, status: 400 };
  }

  const newEvent: UnifiedEvent = {
    eventId: input.eventId,
    index: attempt.events.length,
    timestamp: new Date().toISOString(),
    action: input.action,
    preState: attempt.state,
    postState: reduced.nextState,
  };

  attempt.events.push(newEvent);
  attempt.state = reduced.nextState;
  attempt.evaluation = evaluateUnifiedState(attempt.state, scenario);
  attempt.replay = analyzeUnifiedMistakeReplay(
    attempt.events,
    attempt.state,
    scenario,
    attempt.evaluation
  );

  if (getStateMeta(attempt.state).submitted && !attempt.completedAt) {
    attempt.completedAt = new Date().toISOString();
  }

  persistStore(store);
  return { ok: true, session, attempt, deduplicated: false };
}

export function appendCoachMessage(input: {
  sessionId: string;
  ownerToken: string;
  learnerMessage?: string;
  coachReply: string;
  locale: LocaleCode;
  source: "sarvam-105b" | "deterministic-coach";
  prismTriage?: PrismCoachingTriage;
}): AttemptRecord | null {
  const store = loadStore();
  const session = store.sessions[input.sessionId];
  if (!session || session.ownerToken !== input.ownerToken) return null;

  const attempt = getActiveAttempt(session);
  const now = new Date().toISOString();

  if (input.learnerMessage?.trim()) {
    attempt.coachMessages.push({
      id: `msg_${crypto.randomBytes(4).toString("hex")}`,
      role: "learner",
      text: input.learnerMessage.trim(),
      locale: input.locale,
      timestamp: now,
      source: "deterministic-coach",
    });
  }

  attempt.coachMessages.push({
    id: `msg_${crypto.randomBytes(4).toString("hex")}`,
    role: "coach",
    text: input.coachReply,
    locale: input.locale,
    timestamp: now,
    source: input.source,
    prismTriage: input.prismTriage,
  });

  attempt.hintCount += 1;
  persistStore(store);
  return attempt;
}

export function retryOrRewindSession(input: {
  sessionId: string;
  ownerToken: string;
  mode: "rewind" | "fresh";
  rewindToEventIndex?: number;
}):
  | { ok: true; session: PracticeSession; attempt: AttemptRecord }
  | { ok: false; error: string; status: number } {
  const store = loadStore();
  const session = store.sessions[input.sessionId];
  if (!session) return { ok: false, error: "Session not found.", status: 404 };
  if (session.ownerToken !== input.ownerToken) {
    return { ok: false, error: "Session access denied.", status: 403 };
  }

  const scenario = getCompiledScenarioById(session.scenarioId);
  if (!scenario) return { ok: false, error: "Scenario not found.", status: 404 };

  const currentAttempt = getActiveAttempt(session);
  let seedEvents: UnifiedEvent[] = [];
  let branchedIdx: number | null = null;

  if (input.mode === "rewind") {
    const targetIdx =
      input.rewindToEventIndex ??
      (currentAttempt.replay.hasMistake
        ? currentAttempt.replay.rewindToEventIndex
        : Math.max(0, currentAttempt.events.length - 1));
    const safeIdx = Math.max(0, Math.min(targetIdx, currentAttempt.events.length));
    seedEvents = currentAttempt.events.slice(0, safeIdx);
    branchedIdx = safeIdx;
  }

  const nextAttempt = buildAttempt(scenario, session.attempts.length + 1, {
    parentAttemptId: currentAttempt.attemptId,
    branchedFromEventIndex: branchedIdx,
    seedEvents,
  });

  session.attempts.push(nextAttempt);
  session.activeAttemptId = nextAttempt.attemptId;
  persistStore(store);

  return { ok: true, session, attempt: nextAttempt };
}

export function updateSessionLocale(input: {
  sessionId: string;
  ownerToken: string;
  locale: LocaleCode;
}): PracticeSession | null {
  const store = loadStore();
  const session = store.sessions[input.sessionId];
  if (!session || session.ownerToken !== input.ownerToken) return null;
  session.locale = input.locale;
  persistStore(store);
  return session;
}

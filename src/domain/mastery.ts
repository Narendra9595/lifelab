import { LocaleCode } from "./locales";
import { TemplateId } from "./scenario-schema";

export interface MasteryEntry {
  scenarioId: string;
  title: string;
  templateId: TemplateId;
  locale: LocaleCode;
  guidedPassed: boolean;
  challengePassed: boolean;
  bestScorePercent: number;
  totalAttempts: number;
  mistakesRewound: number;
  lastSessionId: string;
  updatedAt: string;
}

const STORAGE_KEY = "lifelab_skill_mastery_v1";

export function readMasteryEntries(): MasteryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MasteryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordMasteryUpdate(input: {
  scenarioId: string;
  title: string;
  templateId: TemplateId;
  locale: LocaleCode;
  learningMode: "guided" | "challenge";
  scorePercent: number;
  passed: boolean;
  attemptsCount: number;
  hadRewind: boolean;
  sessionId: string;
}): MasteryEntry[] {
  if (typeof window === "undefined") return [];
  const entries = readMasteryEntries();
  const existingIdx = entries.findIndex((e) => e.scenarioId === input.scenarioId);
  const prev = existingIdx >= 0 ? entries[existingIdx] : null;

  const updated: MasteryEntry = {
    scenarioId: input.scenarioId,
    title: input.title,
    templateId: input.templateId,
    locale: input.locale,
    guidedPassed:
      (prev?.guidedPassed ?? false) || (input.passed && input.learningMode === "guided"),
    challengePassed:
      (prev?.challengePassed ?? false) || (input.passed && input.learningMode === "challenge"),
    bestScorePercent: Math.max(prev?.bestScorePercent ?? 0, input.scorePercent),
    totalAttempts: Math.max(prev?.totalAttempts ?? 0, input.attemptsCount),
    mistakesRewound: (prev?.mistakesRewound ?? 0) + (input.hadRewind ? 1 : 0),
    lastSessionId: input.sessionId,
    updatedAt: new Date().toISOString(),
  };

  const next = [updated, ...entries.filter((e) => e.scenarioId !== input.scenarioId)].slice(0, 24);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function summarizeMastery(entries: readonly MasteryEntry[]) {
  const completedCount = entries.filter((e) => e.guidedPassed || e.challengePassed).length;
  const independentCount = entries.filter((e) => e.challengePassed).length;
  const rewoundFixes = entries.reduce((sum, e) => sum + e.mistakesRewound, 0);
  return {
    startedCount: entries.length,
    completedCount,
    independentCount,
    rewoundFixes,
  };
}

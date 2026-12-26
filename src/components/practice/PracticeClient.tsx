"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  History,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { formatPaise, getUiCopy, LocaleCode } from "@/domain/locales";
import { recordMasteryUpdate } from "@/domain/mastery";
import { CredibleSource } from "@/domain/sources";
import {
  AnyAction,
  AnyScenarioManifest,
  AnyState,
  getChallengePrompt,
} from "@/domain/unified-engine";
import { AttemptRecord, LearningMode } from "@/server/store";
import { LanguagePicker } from "@/components/shared/LanguagePicker";
import { VoiceRecorderButton } from "@/components/shared/VoiceRecorderButton";
import { CommerceSimulator } from "@/components/templates/CommerceSimulator";
import { SafetySimulator } from "@/components/templates/SafetySimulator";
import { FormSimulator } from "@/components/templates/FormSimulator";
import { BankingSimulator } from "@/components/templates/BankingSimulator";
import { MistakeReplayTimeline } from "@/components/practice/MistakeReplayTimeline";

interface AttemptSummary {
  attemptId: string;
  attemptNumber: number;
  branchedFromEventIndex: number | null;
  createdAt: string;
  completedAt: string | null;
  hintCount: number;
  stepCount: number;
  scorePercent: number;
  passed: boolean;
  status: string;
}

interface PracticeSessionPayload {
  sessionId: string;
  locale: LocaleCode;
  learningMode: LearningMode;
  scenario: AnyScenarioManifest;
  steps: readonly string[];
  sources: CredibleSource[];
  activeAttempt: AttemptRecord;
  attempts: AttemptSummary[];
}

function detectLiveContextualNudge(
  scenario: AnyScenarioManifest,
  state: AnyState
): string | null {
  if (state.data.submitted) return null;

  if (scenario.templateId === "commerce-order-v1" && state.kind === "commerce-order-v1") {
    if (state.data.totals.grandTotalPaise > scenario.variables.maxTotalPaise) {
      return `Your current total (${formatPaise(state.data.totals.grandTotalPaise)}) exceeds the ${formatPaise(scenario.variables.maxTotalPaise)} budget — check quantities in Cart.`;
    }
  }

  if (scenario.templateId === "banking-transfer-v1" && state.kind === "banking-transfer-v1") {
    const payee = scenario.variables.payees.find((p) => p.id === state.data.selectedPayeeId);
    if (payee && !payee.verified) {
      return `"${payee.name}" is an unverified lookalike handle (${payee.handle}). Tap Verify handle to double-check.`;
    }
    if (state.data.amountPaise > scenario.variables.startingBalancePaise) {
      return `Entered amount (${formatPaise(state.data.amountPaise)}) exceeds your simulated balance.`;
    }
    if (state.data.amountPaise === scenario.variables.goalAmountPaise * 10) {
      return `Check your digits — ${formatPaise(state.data.amountPaise)} looks like an accidental extra zero.`;
    }
  }

  if (scenario.templateId === "appointment-booking-v1" && state.kind === "appointment-booking-v1") {
    const slot = scenario.variables.slots.find((s) => s.id === state.data.selectedSlotId);
    if (slot && !slot.available) {
      return `"${slot.label}" is unavailable or waitlisted. Choose an open slot to avoid a conflict.`;
    }
  }

  if (scenario.templateId === "messaging-safety-v1" && state.kind === "messaging-safety-v1") {
    const opt = scenario.variables.decisionOptions.find(
      (o) => o.id === state.data.selectedOptionId
    );
    if (opt && opt.category.startsWith("unsafe")) {
      return "Pause before confirming — inspect the contact info and message attachment first.";
    }
  }

  return null;
}

export function PracticeClient({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [data, setData] = useState<PracticeSessionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const [coachQuestion, setCoachQuestion] = useState("");
  const [askingCoach, setAskingCoach] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [audioStatus, setAudioStatus] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [localizedTaskPrompt, setLocalizedTaskPrompt] = useState<string | null>(null);
  const [translatingLesson, setTranslatingLesson] = useState(false);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setSpeakingId(null);
  };

  const loadSession = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}`, { cache: "no-store" });
      const json = (await res.json()) as PracticeSessionPayload & { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Unable to load practice session.");
        return;
      }
      setData(json);
      saveLocalHistory(json);
    } catch {
      setError("Network error loading session.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSession();
    return () => {
      stopAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const saveLocalHistory = (payload: PracticeSessionPayload) => {
    try {
      const key = "lifelab_recent_sessions";
      const prev = JSON.parse(localStorage.getItem(key) || "[]") as Array<{
        sessionId: string;
        title: string;
        locale: LocaleCode;
        scorePercent: number;
        passed: boolean;
        updatedAt: string;
      }>;
      const updated = [
        {
          sessionId: payload.sessionId,
          title: payload.scenario.title,
          locale: payload.locale,
          scorePercent: payload.activeAttempt.evaluation.scorePercent,
          passed: payload.activeAttempt.evaluation.passed,
          updatedAt: new Date().toISOString(),
        },
        ...prev.filter((p) => p.sessionId !== payload.sessionId),
      ].slice(0, 6);
      localStorage.setItem(key, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  const handleSpeakText = async (
    text: string,
    id: string,
    localeOverride?: LocaleCode
  ) => {
    const targetLocale = localeOverride ?? data?.locale;
    if (!targetLocale) return;

    stopAudio();
    setSpeakingId(id);
    setAudioStatus("Preparing tutor voice…");
    try {
      const res = await fetch("/api/speech/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, locale: targetLocale }),
      });
      const json = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        model?: string;
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !json.audioBase64) {
        setSpeakingId(null);
        setAudioStatus(json.error ?? "Voice unavailable; text guidance remains visible.");
        return;
      }
      const audio = new Audio(`data:${json.mimeType ?? "audio/wav"};base64,${json.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => {
        setSpeakingId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setSpeakingId(null);
        audioRef.current = null;
        setAudioStatus("Audio playback interrupted.");
      };
      await audio.play();
      setAudioStatus(
        `Speaking via Sarvam ${json.model ?? "bulbul:v4-flash"}${json.cached ? " (cached)" : ""}`
      );
    } catch {
      setSpeakingId(null);
      setAudioStatus("Tap Listen to play voice guidance on this device.");
    }
  };

  const dispatchAction = async (action: AnyAction) => {
    if (!data || busyAction) return;
    setBusyAction(true);
    setError(null);
    const eventId = `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

    try {
      const res = await fetch(`/api/sessions/${sessionId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, action }),
      });
      const json = (await res.json()) as {
        activeAttempt?: AttemptRecord;
        attempts?: AttemptSummary[];
        error?: string;
      };
      if (!res.ok || !json.activeAttempt) {
        setError(json.error ?? "Action could not be applied.");
        return;
      }
      const nextPayload: PracticeSessionPayload = {
        ...data,
        activeAttempt: json.activeAttempt,
        attempts: json.attempts ?? data.attempts,
      };
      setData(nextPayload);
      saveLocalHistory(nextPayload);

      const isSubmit =
        action.type === "SUBMIT_ORDER" ||
        action.type === "SUBMIT_SAFETY_DECISION" ||
        action.type === "SUBMIT_FORM" ||
        action.type === "CONFIRM_TRANSFER";

      if (isSubmit) {
        recordMasteryUpdate({
          scenarioId: nextPayload.scenario.scenarioId,
          title: nextPayload.scenario.title,
          templateId: nextPayload.scenario.templateId,
          locale: nextPayload.locale,
          learningMode: nextPayload.learningMode,
          scorePercent: json.activeAttempt.evaluation.scorePercent,
          passed: json.activeAttempt.evaluation.passed,
          attemptsCount: nextPayload.attempts.length,
          hadRewind: json.activeAttempt.branchedFromEventIndex !== null && json.activeAttempt.evaluation.passed,
          sessionId: nextPayload.sessionId,
        });

        if (
          autoSpeak &&
          json.activeAttempt.replay.hasMistake &&
          json.activeAttempt.replay.coachingTakeaway
        ) {
          void handleSpeakText(
            json.activeAttempt.replay.coachingTakeaway,
            "replay",
            nextPayload.locale
          );
        }
      }
    } catch {
      setError("Connection issue — please try that action again.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleAskCoach = async (
    customQuestion?: string,
    options?: { autoSpeakReply?: boolean }
  ) => {
    if (!data || askingCoach) return;
    setAskingCoach(true);
    setAudioStatus(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/coach`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userMessage: customQuestion ?? coachQuestion,
          locale: data.locale,
          includePrismTriage: true,
        }),
      });
      const json = (await res.json()) as {
        reply?: string;
        activeAttempt?: AttemptRecord;
        error?: string;
      };
      if (!res.ok || !json.activeAttempt) {
        setAudioStatus(json.error ?? "Tutor is briefly unavailable.");
        return;
      }
      setCoachQuestion("");
      setData({ ...data, activeAttempt: json.activeAttempt });

      const shouldSpeak = options?.autoSpeakReply ?? autoSpeak;
      if (shouldSpeak && json.reply) {
        const lastMsg = json.activeAttempt.coachMessages.at(-1);
        void handleSpeakText(json.reply, lastMsg?.id ?? "coach-latest", data.locale);
      }
    } catch {
      setAudioStatus("Could not reach tutor right now.");
    } finally {
      setAskingCoach(false);
    }
  };

  const handleRetryMode = async (
    mode: "rewind" | "fresh" | "variant",
    rewindIndex?: number,
    variantLearningMode?: LearningMode
  ) => {
    if (!data || busyAction) return;
    stopAudio();
    setBusyAction(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          rewindToEventIndex: rewindIndex,
          learningMode: variantLearningMode,
        }),
      });
      const json = (await res.json()) as {
        newSessionId?: string;
        activeAttempt?: AttemptRecord;
        attempts?: AttemptSummary[];
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Could not start retry.");
        return;
      }
      if (mode === "variant" && json.newSessionId) {
        router.push(`/practice/${json.newSessionId}`);
        return;
      }
      if (json.activeAttempt) {
        setData({
          ...data,
          activeAttempt: json.activeAttempt,
          attempts: json.attempts ?? data.attempts,
        });
      }
    } catch {
      setError("Network error while retrying.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleLocaleSwitch = async (nextLocale: LocaleCode) => {
    if (!data) return;
    setData({ ...data, locale: nextLocale });
    try {
      localStorage.setItem("lifelab_locale", nextLocale);
    } catch {
      // Ignore
    }

    fetch(`/api/sessions/${sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: nextLocale }),
    }).catch(() => {});

    const basePrompt =
      data.learningMode === "challenge"
        ? getChallengePrompt(data.scenario)
        : data.scenario.variables.taskPrompt;

    if (nextLocale === data.scenario.locale) {
      setLocalizedTaskPrompt(null);
      return;
    }

    setTranslatingLesson(true);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          texts: [basePrompt],
          sourceLocale: data.scenario.locale,
          targetLocale: nextLocale,
        }),
      });
      const json = (await res.json()) as { mode?: string; translations?: string[] };
      if (res.ok && json.mode === "live-sarvam" && json.translations?.[0]) {
        setLocalizedTaskPrompt(json.translations[0]);
      } else {
        setLocalizedTaskPrompt(null);
      }
    } catch {
      setLocalizedTaskPrompt(null);
    } finally {
      setTranslatingLesson(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="flex items-center gap-3 text-[var(--ink-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-primary)]" />
          <span className="text-sm font-medium">Loading simulator…</span>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-lg p-6">
        <div className="surface-panel p-6 space-y-3">
          <h1 className="text-lg font-semibold text-[var(--ink-primary)]">
            Practice session unavailable
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            {error ?? "This practice session may have expired."}
          </p>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm font-medium cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Return to LifeLab.</span>
          </button>
        </div>
      </div>
    );
  }

  const { scenario, activeAttempt, attempts, locale, sources, learningMode } = data;
  const { state, evaluation, replay } = activeAttempt;
  const isSubmitted = state.data.submitted;
  const isChallenge = learningMode === "challenge";
  const copy = getUiCopy(locale);

  const rawObjective = isChallenge
    ? getChallengePrompt(scenario)
    : scenario.variables.taskPrompt;
  const taskPromptDisplay = localizedTaskPrompt ?? rawObjective;

  // In Independent Challenge mode, suppress live nudges before submission so the learner acts independently
  const liveNudge = !isChallenge ? detectLiveContextualNudge(scenario, state) : null;
  const tutorLockedBeforeSubmit = isChallenge && !isSubmitted;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)]">
      {/* Subtle Safety Watermark */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-1.5 text-center text-xs font-medium text-[var(--ink-secondary)]">
        {copy.simBanner}
      </div>

      {/* Practice Header */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => router.push("/")}
              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium min-h-[38px] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.backHome}</span>
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-sm font-semibold text-[var(--ink-primary)] sm:text-base">
                  {scenario.title}
                </h1>
                <span
                  className={`rounded-[var(--radius-sm)] border px-2 py-0.5 text-[11px] font-medium ${
                    isChallenge
                      ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-secondary)]"
                  }`}
                >
                  {isChallenge ? "Independent Challenge" : "Guided Practice"}
                </span>
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                Attempt #{activeAttempt.attemptNumber}
                {activeAttempt.branchedFromEventIndex !== null
                  ? ` · Rewound to step ${activeAttempt.branchedFromEventIndex + 1}`
                  : ""}
              </p>
            </div>
          </div>

          <LanguagePicker value={locale} onChange={handleLocaleSwitch} compact />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 space-y-6">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-fail-border)] bg-[var(--status-fail-soft)] px-4 py-3 text-sm text-[var(--status-fail)]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Quiet Task Brief Bar */}
        <section className="surface-panel px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 max-w-3xl">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent-primary)]">
                <span>{isChallenge ? "Independent challenge brief" : "Practice objective"}</span>
                {translatingLesson && (
                  <span className="text-[var(--ink-muted)]">· Translating…</span>
                )}
              </div>
              <p className="text-sm font-medium text-[var(--ink-primary)] sm:text-base leading-relaxed">
                {taskPromptDisplay}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {scenario.templateId === "commerce-order-v1" && (
                <span className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                  Budget {formatPaise(scenario.variables.maxTotalPaise)}
                </span>
              )}
              <button
                type="button"
                onClick={() => handleSpeakText(taskPromptDisplay, "goal")}
                disabled={speakingId !== null}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium min-h-[36px] cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>{speakingId === "goal" ? "Speaking…" : "Listen"}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Post-submission Visual Mistake Replay Timeline & Deterministic Verification */}
        {isSubmitted && (
          <section
            aria-live="polite"
            className={`rounded-[var(--radius-lg)] border p-5 sm:p-6 space-y-5 ${
              evaluation.passed
                ? "border-[var(--status-pass-border)] bg-[var(--status-pass-soft)]"
                : "border-[var(--border-strong)] bg-[var(--surface-card)] shadow-[var(--shadow-sm)]"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                {evaluation.passed ? (
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-[var(--status-pass)] mt-0.5" />
                ) : (
                  <RotateCcw className="h-6 w-6 shrink-0 text-[var(--status-fail)] mt-0.5" />
                )}
                <div>
                  <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
                    {evaluation.passed
                      ? isChallenge
                        ? "Independent Challenge mastered — zero hints!"
                        : "Guided Practice verified — every check passed"
                      : "Mistake caught safely — inspect the timeline & rewind"}
                  </h2>
                  <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
                    {evaluation.passed
                      ? `${evaluation.totalCount} of ${evaluation.totalCount} deterministic checks passed on Attempt #${activeAttempt.attemptNumber}.`
                      : `${evaluation.passedCount} of ${evaluation.totalCount} checks passed. Nothing real was risked — inspect the exact step below.`}
                  </p>
                </div>
              </div>

              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2 text-right">
                <span className="block text-[11px] text-[var(--ink-muted)]">Verified score</span>
                <span className="text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
                  {evaluation.scorePercent}%
                </span>
              </div>
            </div>

            {!evaluation.passed && replay.hasMistake && (
              <MistakeReplayTimeline
                events={activeAttempt.events}
                replay={replay}
                scenario={scenario}
                busy={busyAction}
                speakingId={speakingId}
                onSpeak={(text, id) => void handleSpeakText(text, id)}
                onRewind={(idx) => void handleRetryMode("rewind", idx)}
              />
            )}

            {/* Deterministic Checks Breakdown */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {evaluation.checks.map((check) => (
                <div
                  key={check.ruleId}
                  className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3"
                >
                  {check.passed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-pass)] mt-0.5" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-[var(--status-fail)] mt-0.5" />
                  )}
                  <div className="min-w-0 text-xs space-y-0.5">
                    <p className="font-semibold text-[var(--ink-primary)]">{check.label}</p>
                    <p className="text-[var(--ink-secondary)]">{check.explanation}</p>
                    <p className="text-[var(--ink-muted)]">Observed: {check.observedSummary}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Attempt Improvement Comparison */}
            {attempts.length > 1 && (
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                  <History className="h-4 w-4 text-[var(--accent-primary)]" />
                  <span>Progress across attempts</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {attempts.map((att) => (
                    <div
                      key={att.attemptId}
                      className={`rounded-[var(--radius-sm)] border px-3 py-2 text-xs ${
                        att.attemptId === activeAttempt.attemptId
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                          : "border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                      }`}
                    >
                      <span className="font-semibold text-[var(--ink-primary)]">
                        Attempt #{att.attemptNumber}
                      </span>
                      <span className="block text-[var(--ink-secondary)]">
                        {att.scorePercent}% · {att.hintCount} hint{att.hintCount === 1 ? "" : "s"} ·{" "}
                        {att.stepCount} actions
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Next Step Actions */}
            <div className="flex flex-wrap gap-2.5">
              {evaluation.passed ? (
                <>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleRetryMode("variant", undefined, "challenge")}
                    className="btn-primary inline-flex items-center gap-2 px-5 py-2 text-sm font-medium cursor-pointer"
                  >
                    <Award className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isChallenge
                        ? "Try another unseen Challenge variant"
                        : "Prove Mastery: Independent Challenge (Unseen Variant)"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push("/")}
                    className="btn-secondary inline-flex items-center gap-2 px-4 py-2 text-sm font-medium cursor-pointer"
                  >
                    <span>{copy.backHome}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleRetryMode("fresh")}
                  className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{copy.retryFresh}</span>
                </button>
              )}
            </div>
          </section>
        )}

        {/* Main Workspace: Left Realistic App (8 cols) + Right Contextual AI Tutor (4 cols) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-8">
            {scenario.templateId === "commerce-order-v1" && state.kind === "commerce-order-v1" && (
              <CommerceSimulator
                scenario={scenario}
                state={state.data}
                copy={copy}
                busy={busyAction}
                onDispatch={dispatchAction}
              />
            )}

            {scenario.templateId === "messaging-safety-v1" &&
              state.kind === "messaging-safety-v1" && (
                <SafetySimulator
                  scenario={scenario}
                  state={state.data}
                  busy={busyAction}
                  onDispatch={dispatchAction}
                />
              )}

            {scenario.templateId === "appointment-booking-v1" &&
              state.kind === "appointment-booking-v1" && (
                <FormSimulator
                  scenario={scenario}
                  state={state.data}
                  busy={busyAction}
                  onDispatch={dispatchAction}
                />
              )}

            {scenario.templateId === "banking-transfer-v1" &&
              state.kind === "banking-transfer-v1" && (
                <BankingSimulator
                  scenario={scenario}
                  state={state.data}
                  busy={busyAction}
                  onDispatch={dispatchAction}
                />
              )}
          </div>

          {/* Right 4 cols: Separate Contextual AI Tutor */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="surface-panel p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--ink-primary)]">AI Tutor</h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {isChallenge
                      ? isSubmitted
                        ? "Post-challenge feedback active"
                        : "Paused during Independent Challenge"
                      : `Observes live state · ${activeAttempt.hintCount} hint${
                          activeAttempt.hintCount === 1 ? "" : "s"
                        }`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const next = !autoSpeak;
                    setAutoSpeak(next);
                    if (!next) stopAudio();
                  }}
                  aria-pressed={autoSpeak}
                  className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium min-h-[34px] cursor-pointer"
                >
                  {autoSpeak ? (
                    <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  )}
                  <span>{autoSpeak ? "Voice on" : "Muted"}</span>
                </button>
              </div>

              {tutorLockedBeforeSubmit ? (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-4 space-y-2 text-xs text-[var(--ink-secondary)]">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                    <Lock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    <span>Independent Challenge active</span>
                  </div>
                  <p className="leading-relaxed">
                    Complete the simulated task on your own first. Your AI Tutor will automatically
                    unlock full visual replay and multilingual voice feedback once you submit.
                  </p>
                </div>
              ) : (
                <>
                  {/* Automatic Live State-Change Nudge (Guided Practice only) */}
                  {liveNudge && (
                    <div className="rounded-[var(--radius-md)] border border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] p-3.5 space-y-2 text-xs">
                      <p className="font-semibold text-[var(--status-warn)]">Contextual notice</p>
                      <p className="text-[var(--ink-primary)] leading-relaxed">{liveNudge}</p>
                      <button
                        type="button"
                        disabled={askingCoach}
                        onClick={() => handleAskCoach("Explain why this step might be a mistake.")}
                        className="font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                      >
                        Ask AI Tutor to explain →
                      </button>
                    </div>
                  )}

                  {/* Voice-to-Voice Control */}
                  <div className="space-y-2">
                    <VoiceRecorderButton
                      locale={locale}
                      label="Talk to Tutor"
                      stopLabel="Stop & hear reply"
                      variant="primary"
                      fullWidth
                      disabled={askingCoach}
                      onTranscript={(text) => {
                        setAudioStatus(`Heard: "${text}"`);
                        void handleAskCoach(text, { autoSpeakReply: true });
                      }}
                      onError={(msg) => setAudioStatus(msg)}
                    />

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={askingCoach}
                        onClick={() => handleAskCoach("")}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{askingCoach ? "Thinking…" : "Need a quick hint?"}</span>
                      </button>

                      {speakingId && (
                        <button
                          type="button"
                          onClick={stopAudio}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-fail)] cursor-pointer"
                        >
                          <Square className="h-3 w-3 fill-current" />
                          <span>Stop voice</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Conversation Thread */}
                  <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-0.5">
                    {activeAttempt.coachMessages.length === 0 ? (
                      <p className="rounded-[var(--radius-md)] bg-[var(--surface-canvas)] p-3.5 text-xs text-[var(--ink-muted)] leading-relaxed">
                        Interact with the simulated app naturally. Your tutor watches state changes
                        and helps whenever you ask or make a mistake.
                      </p>
                    ) : (
                      activeAttempt.coachMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`rounded-[var(--radius-md)] p-3 text-xs space-y-1.5 ${
                            msg.role === "coach"
                              ? "border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-primary)]"
                              : "bg-[var(--accent-primary-soft)] text-[var(--ink-primary)] ml-5"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[var(--ink-muted)]">
                              {msg.role === "coach"
                                ? msg.source === "sarvam-105b"
                                  ? "Tutor · Sarvam 105B"
                                  : "Tutor"
                                : "You"}
                            </span>
                            {msg.role === "coach" && (
                              <button
                                type="button"
                                onClick={() => handleSpeakText(msg.text, msg.id)}
                                disabled={speakingId !== null}
                                className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                              >
                                <Volume2 className="h-3 w-3" />
                                <span>{speakingId === msg.id ? "Playing…" : "Listen"}</span>
                              </button>
                            )}
                          </div>
                          <p className="text-sm leading-relaxed">{msg.text}</p>

                          {msg.prismTriage && (
                            <p className="border-t border-[var(--border-subtle)] pt-1.5 text-[11px] text-[var(--ink-muted)]">
                              Sarvam Prism signal: {msg.prismTriage.primaryGap} (
                              {Math.round(msg.prismTriage.primaryGapConfidence * 100)}%) · advisory
                              only
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {audioStatus && <p className="text-xs text-[var(--ink-muted)]">{audioStatus}</p>}

                  {/* Text input */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (coachQuestion.trim()) handleAskCoach(coachQuestion);
                    }}
                    className="flex gap-2 border-t border-[var(--border-subtle)] pt-3"
                  >
                    <input
                      type="text"
                      value={coachQuestion}
                      onChange={(e) => setCoachQuestion(e.target.value)}
                      placeholder="Ask your tutor…"
                      maxLength={240}
                      className="flex-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--ink-primary)] min-h-[40px]"
                    />
                    <button
                      type="submit"
                      disabled={askingCoach || !coachQuestion.trim()}
                      aria-label="Send question"
                      className="btn-secondary inline-flex items-center justify-center px-3 min-h-[40px] cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </>
              )}
            </div>

            {/* Quiet Source Reference */}
            {sources && sources.length > 0 && (
              <div className="surface-panel p-4 space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                  <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span>Real-world context</span>
                </h3>
                {sources.map((src) => (
                  <a
                    key={src.id}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-2.5 text-xs hover:border-[var(--border-strong)] space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-medium text-[var(--ink-primary)]">
                      <span>{src.organization}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" />
                    </div>
                    <p className="text-[var(--ink-secondary)] leading-relaxed">{src.factSummary}</p>
                  </a>
                ))}
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Building2,
  Check,
  Clock,
  ExternalLink,
  FileUp,
  Info,
  Landmark,
  Loader2,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Store,
} from "lucide-react";
import { formatPaise, getUiCopy, LocaleCode } from "@/domain/locales";
import { MasteryEntry, readMasteryEntries, summarizeMastery } from "@/domain/mastery";
import { CREDIBLE_SOURCES, CredibleSource } from "@/domain/sources";
import { TemplateMetadata } from "@/domain/template-registry";
import { AnyScenarioManifest } from "@/domain/unified-engine";
import { RuntimeModeStatus } from "@/integrations/sarvam/client";
import { LanguagePicker } from "@/components/shared/LanguagePicker";
import { VoiceRecorderButton } from "@/components/shared/VoiceRecorderButton";
import { CategoryVisual } from "@/components/shared/CategoryVisual";
import { InteractiveMistakePreview } from "@/components/home/InteractiveMistakePreview";
import { DocumentImportPanel } from "@/components/home/DocumentImportPanel";

export interface CuratedCardItem {
  manifest: AnyScenarioManifest;
  steps: readonly string[];
  sources: CredibleSource[];
  expectedTotalPaise?: number;
}

interface RecentAttemptSummary {
  sessionId: string;
  title: string;
  locale: LocaleCode;
  scorePercent: number;
  passed: boolean;
  updatedAt: string;
}

interface GoalProposal {
  status: "ready" | "unsupported";
  sourceMode: string;
  scenario?: AnyScenarioManifest;
  suggestedScenario?: AnyScenarioManifest;
  fallbackNote?: string;
  reason?: string;
  guidance?: string;
}

type CategoryFilter =
  | "all"
  | "banking-transfer-v1"
  | "messaging-safety-v1"
  | "appointment-booking-v1"
  | "commerce-order-v1";

const QUICK_PROMPTS: Array<{
  label: string;
  sampleGoal: string;
  icon: typeof Building2;
}> = [
  {
    label: "Digital banking",
    sampleGoal: "Practice paying ₹450 to a shopkeeper and verifying the banking handle",
    icon: Building2,
  },
  {
    label: "Messaging & calls",
    sampleGoal: "Make a family video call and handle an urgent fake KYC message safely",
    icon: MessageSquare,
  },
  {
    label: "Public services & rail",
    sampleGoal: "Apply for a merit scholarship form with document upload and slot selection",
    icon: Landmark,
  },
  {
    label: "Food & groceries",
    sampleGoal: "Order dinner (1 dosa + 1 idli) within ₹110 and check checkout fees",
    icon: Store,
  },
];

const DIFF_ROWS = [
  {
    dimension: "Practice interface",
    chatbot: "Static Q&A messages",
    lifelab: "Purpose-built banking, messaging, portal & storefront apps",
  },
  {
    dimension: "Mistake detection",
    chatbot: "Model guesses from text",
    lifelab: "Deterministic rules check exact balances, handles, slots & safety",
  },
  {
    dimension: "Learning progression",
    chatbot: "Single generic response",
    lifelab: "Guided Practice → Visual Mistake Replay → Independent Challenge",
  },
  {
    dimension: "Real-world documents",
    chatbot: "Text summary only",
    lifelab: "Sarvam Document AI turns blank PDFs & menus into interactive apps",
  },
];

function getAppMeta(templateId: AnyScenarioManifest["templateId"]) {
  if (templateId === "banking-transfer-v1") return { label: "Digital banking", Icon: Building2 };
  if (templateId === "messaging-safety-v1") return { label: "Messaging & calls", Icon: MessageSquare };
  if (templateId === "appointment-booking-v1")
    return { label: "Public services & travel", Icon: Landmark };
  return { label: "Food & groceries", Icon: Store };
}

export function HomeClient({
  curatedScenarios,
  runtime,
}: {
  curatedScenarios: CuratedCardItem[];
  templates: readonly TemplateMetadata[];
  runtime: RuntimeModeStatus;
}) {
  const router = useRouter();
  const [locale, setLocale] = useState<LocaleCode>("en-IN");
  const [composerTab, setComposerTab] = useState<"goal" | "document">("goal");
  const [goalText, setGoalText] = useState("");
  const [difficulty, setDifficulty] = useState<"beginner" | "intermediate">("beginner");
  const [learningMode, setLearningMode] = useState<"guided" | "challenge">("guided");
  const [activeFilter, setActiveFilter] = useState<CategoryFilter>("all");
  const [isGenerating, setIsGenerating] = useState(false);
  const [launchingKey, setLaunchingKey] = useState<string | null>(null);
  const [proposal, setProposal] = useState<GoalProposal | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [recentHistory, setRecentHistory] = useState<RecentAttemptSummary[]>([]);
  const [masteryEntries, setMasteryEntries] = useState<MasteryEntry[]>([]);

  const copy = getUiCopy(locale);

  useEffect(() => {
    try {
      const savedLocale = localStorage.getItem("lifelab_locale");
      if (savedLocale) setLocale(savedLocale as LocaleCode);
      const rawHistory = localStorage.getItem("lifelab_recent_sessions");
      if (rawHistory) setRecentHistory(JSON.parse(rawHistory) as RecentAttemptSummary[]);
      setMasteryEntries(readMasteryEntries());
    } catch {
      // Ignore
    }
  }, []);

  const handleLocaleChange = (next: LocaleCode) => {
    setLocale(next);
    try {
      localStorage.setItem("lifelab_locale", next);
    } catch {
      // Ignore
    }
  };

  const startScenarioSession = async (
    scenarioId: string,
    modeOverride?: "guided" | "challenge"
  ) => {
    const targetMode = modeOverride ?? learningMode;
    const key = `${scenarioId}:${targetMode}`;
    setLaunchingKey(key);
    setVoiceError(null);
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId, locale, learningMode: targetMode }),
      });
      const data = (await res.json()) as { sessionId?: string; error?: string };
      if (!res.ok || !data.sessionId) {
        setVoiceError(data.error ?? "Unable to start practice session.");
        return;
      }
      router.push(`/practice/${data.sessionId}`);
    } catch {
      setVoiceError("Could not connect to server to start practice.");
    } finally {
      setLaunchingKey(null);
    }
  };

  const handleGenerateGoal = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = goalText.trim();
    if (trimmed.length < 3) {
      setVoiceError("Describe what you want to practice (at least 3 characters).");
      return;
    }

    setIsGenerating(true);
    setVoiceError(null);
    setProposal(null);
    try {
      const res = await fetch("/api/scenarios/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goalText: trimmed, locale, difficulty }),
      });
      const data = (await res.json()) as GoalProposal & { error?: string };
      if (!res.ok) {
        setVoiceError(data.error ?? "Could not compile practice environment.");
        return;
      }
      setProposal(data);
    } catch {
      setVoiceError("Network error preparing your simulation. Pick any app below to begin.");
    } finally {
      setIsGenerating(false);
    }
  };

  const filteredScenarios =
    activeFilter === "all"
      ? curatedScenarios
      : curatedScenarios.filter((s) => s.manifest.templateId === activeFilter);

  const sources = Object.values(CREDIBLE_SOURCES);
  const masterySummary = summarizeMastery(masteryEntries);
  const masteryMap = new Map(masteryEntries.map((m) => [m.scenarioId, m]));

  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      {/* Handcrafted Minimal Navigation */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)]/92 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="#"
            className="text-lg font-semibold tracking-[-0.02em] text-[var(--ink-primary)]"
          >
            LifeLab<span className="text-[var(--accent-primary)]">.</span>
          </a>

          <div className="flex items-center gap-4">
            <a
              href="#explore"
              className="text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              Explore skills
            </a>
            <button
              type="button"
              onClick={() => {
                setComposerTab("document");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <FileUp className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Document to practice</span>
            </button>
            <span
              className="hidden md:inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)]"
              title={runtime.label}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  runtime.mode === "live-sarvam"
                    ? "bg-[var(--accent-primary)]"
                    : "bg-[var(--border-strong)]"
                }`}
              />
              {runtime.mode === "live-sarvam" ? "Sarvam AI live" : "Offline curated"}
            </span>
            <LanguagePicker value={locale} onChange={handleLocaleChange} compact />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6">
        {/* HERO — Focused, Interactive, Product-First */}
        <section className="pt-12 pb-12 sm:pt-16 sm:pb-14 space-y-10">
          <div className="mx-auto max-w-2xl text-center space-y-4">
            <h1 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)] sm:text-5xl leading-[1.12]">
              Real life. Zero risk.
            </h1>
            <p className="text-base text-[var(--ink-secondary)] sm:text-lg">
              Practice banking, messaging, public portals and ordering in realistic software — with
              voice guidance in 11 Indian languages and exact mistake rewind.
            </p>

            {/* Dual-Mode Entry Card: Describe Skill OR Upload Document (Sarvam Document AI) */}
            <div className="pt-3 surface-panel p-3.5 sm:p-4 space-y-3.5 shadow-[var(--shadow-sm)] text-left">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <div className="inline-flex rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setComposerTab("goal")}
                    className={`inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      composerTab === "goal"
                        ? "bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-xs)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    <span>Describe a skill</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerTab("document")}
                    className={`inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      composerTab === "document"
                        ? "bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-xs)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <FileUp className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    <span>Upload document (Document AI)</span>
                  </button>
                </div>

                {/* Mode + Difficulty Controls */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    aria-label="Learning mode"
                    value={learningMode}
                    onChange={(e) => setLearningMode(e.target.value as "guided" | "challenge")}
                    className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] cursor-pointer"
                  >
                    <option value="guided">Guided Practice</option>
                    <option value="challenge">Independent Challenge</option>
                  </select>
                  <select
                    aria-label="Difficulty"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as "beginner" | "intermediate")}
                    className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] cursor-pointer"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                  </select>
                </div>
              </div>

              {composerTab === "goal" ? (
                <form onSubmit={handleGenerateGoal} className="space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <label htmlFor="goal-input" className="sr-only">
                      What do you want to learn?
                    </label>
                    <input
                      id="goal-input"
                      type="text"
                      value={goalText}
                      onChange={(e) => setGoalText(e.target.value)}
                      placeholder="What do you want to learn?"
                      maxLength={320}
                      className="flex-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] min-h-[44px]"
                    />
                    <div className="flex items-center gap-2">
                      <VoiceRecorderButton
                        locale={locale}
                        label="Speak"
                        stopLabel={copy.stopRecording}
                        disabled={isGenerating}
                        onTranscript={(text) => {
                          setVoiceError(null);
                          setGoalText(text);
                        }}
                        onError={(msg) => setVoiceError(msg)}
                      />
                      <button
                        type="submit"
                        disabled={isGenerating}
                        className="btn-primary inline-flex items-center justify-center gap-1.5 px-5 py-2 text-sm font-medium cursor-pointer whitespace-nowrap"
                      >
                        {isGenerating ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Preparing</span>
                          </>
                        ) : (
                          <>
                            <span>Start</span>
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Quick Examples */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_PROMPTS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => setGoalText(item.sampleGoal)}
                          className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                        >
                          <Icon className="h-3 w-3 text-[var(--accent-primary)]" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {voiceError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] px-3.5 py-2.5 text-xs text-[var(--status-warn)]"
                    >
                      <Info className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{voiceError}</span>
                    </div>
                  )}

                  {proposal && (
                    <div className="rounded-[var(--radius-md)] border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] p-4 space-y-2.5">
                      {proposal.status === "ready" && proposal.scenario ? (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[var(--accent-primary)]">
                              Simulation ready · {getAppMeta(proposal.scenario.templateId).label}
                            </span>
                            <span className="text-[var(--ink-muted)]">{proposal.sourceMode}</span>
                          </div>

                          <div>
                            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                              {proposal.scenario.title}
                            </h2>
                            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                              {proposal.scenario.variables.taskPrompt}
                            </p>
                          </div>

                          {proposal.fallbackNote && (
                            <p className="text-[11px] text-[var(--ink-muted)]">
                              {proposal.fallbackNote}
                            </p>
                          )}

                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                startScenarioSession(proposal.scenario!.scenarioId, "guided")
                              }
                              disabled={launchingKey !== null}
                              className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
                            >
                              <span>Start Guided Practice</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                startScenarioSession(proposal.scenario!.scenarioId, "challenge")
                              }
                              disabled={launchingKey !== null}
                              className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
                            >
                              <span>Start Independent Challenge</span>
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--status-warn)] mt-0.5" />
                            <div className="space-y-0.5">
                              <p className="text-sm font-semibold text-[var(--ink-primary)]">
                                Outside currently verified simulators
                              </p>
                              <p className="text-xs text-[var(--ink-secondary)]">
                                {proposal.reason}
                              </p>
                            </div>
                          </div>
                          {proposal.suggestedScenario && (
                            <button
                              type="button"
                              onClick={() =>
                                startScenarioSession(proposal.suggestedScenario!.scenarioId)
                              }
                              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer"
                            >
                              <span>Try: {proposal.suggestedScenario.title}</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </form>
              ) : (
                <DocumentImportPanel
                  locale={locale}
                  difficulty={difficulty}
                  onStartScenario={(id) => startScenarioSession(id, learningMode)}
                />
              )}
            </div>
          </div>

          {/* Interactive 4-App Live Preview */}
          <InteractiveMistakePreview
            onLaunchScenario={(id) => startScenarioSession(id, learningMode)}
          />
        </section>

        {/* SKILL MASTERY & PROGRESS STRIP (Real Local Progress — Shown Once User Starts) */}
        {masterySummary.startedCount > 0 && (
          <section className="border-t border-[var(--border-subtle)] py-10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[var(--accent-primary)]" />
                <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                  Your skill mastery
                </h2>
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-[var(--ink-secondary)]">
                <span>
                  <strong className="text-[var(--ink-primary)]">
                    {masterySummary.completedCount}
                  </strong>{" "}
                  completed
                </span>
                <span>
                  <strong className="text-[var(--accent-primary)]">
                    {masterySummary.independentCount}
                  </strong>{" "}
                  independent mastery
                </span>
                <span>
                  <strong className="text-[var(--ink-primary)]">
                    {masterySummary.rewoundFixes}
                  </strong>{" "}
                  mistakes rewound &amp; fixed
                </span>
              </div>
            </div>

            {recentHistory.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {recentHistory.slice(0, 3).map((item) => (
                  <button
                    key={item.sessionId}
                    type="button"
                    onClick={() => router.push(`/practice/${item.sessionId}`)}
                    className="surface-panel flex items-center justify-between p-3.5 text-left hover:border-[var(--border-strong)] cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-sm font-medium text-[var(--ink-primary)]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                        <Clock className="h-3 w-3" />
                        <span>
                          {item.passed ? "Passed" : "In progress"} · {item.scorePercent}%
                        </span>
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* EXPLORE SKILLS — 12 Practical Scenarios Across 4 Realistic Applications */}
        <section
          id="explore"
          className="border-t border-[var(--border-subtle)] py-14 space-y-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                Explore skills
              </h2>
              <p className="text-sm text-[var(--ink-secondary)]">
                Choose Guided Practice to learn with your AI Tutor, or Independent Challenge to test
                yourself without hints.
              </p>
            </div>

            <div
              className="inline-flex flex-wrap gap-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1"
              role="tablist"
              aria-label="Filter practice apps"
            >
              {(
                [
                  { id: "all", label: `All (${curatedScenarios.length})` },
                  { id: "banking-transfer-v1", label: "Banking" },
                  { id: "messaging-safety-v1", label: "Messaging & calls" },
                  { id: "appointment-booking-v1", label: "Portals & rail" },
                  { id: "commerce-order-v1", label: "Ordering" },
                ] as Array<{ id: CategoryFilter; label: string }>
              ).map((tab) => {
                const active = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveFilter(tab.id)}
                    className={`rounded-[5px] px-3 py-1.5 text-xs font-medium cursor-pointer min-h-[34px] transition-colors ${
                      active
                        ? "bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-xs)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredScenarios.map(({ manifest, sources: cardSources, expectedTotalPaise }) => {
              const meta = getAppMeta(manifest.templateId);
              const Icon = meta.Icon;
              const primarySource = cardSources[0];
              const mEntry = masteryMap.get(manifest.scenarioId);

              return (
                <article
                  key={manifest.scenarioId}
                  className="surface-panel p-4 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
                >
                  <div className="space-y-3">
                    <CategoryVisual templateId={manifest.templateId} />

                    <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-secondary)]">
                        <Icon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                        {meta.label}
                      </span>
                      <span>
                        {manifest.difficulty}
                        {expectedTotalPaise ? ` · ${formatPaise(expectedTotalPaise)}` : ""}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-[var(--ink-primary)] leading-snug">
                        {manifest.title}
                      </h3>
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        {manifest.summary}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-[var(--border-subtle)]">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
                      <span className="truncate">
                        {primarySource ? primarySource.organization : "Curated practice"}
                      </span>
                      {mEntry?.challengePassed ? (
                        <span className="shrink-0 font-medium text-[var(--status-pass)]">
                          Mastered
                        </span>
                      ) : mEntry?.guidedPassed ? (
                        <span className="shrink-0 font-medium text-[var(--accent-primary)]">
                          Guided ✓
                        </span>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => startScenarioSession(manifest.scenarioId, "guided")}
                        disabled={launchingKey !== null}
                        className="btn-primary inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium min-h-[38px] cursor-pointer"
                      >
                        {launchingKey === `${manifest.scenarioId}:guided` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <span>Guided</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => startScenarioSession(manifest.scenarioId, "challenge")}
                        disabled={launchingKey !== null}
                        className="btn-secondary inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium min-h-[38px] cursor-pointer"
                      >
                        {launchingKey === `${manifest.scenarioId}:challenge` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <span>Challenge</span>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* WHY REAL PRACTICE SOFTWARE BEATS CHATBOTS */}
        <section className="border-t border-[var(--border-subtle)] py-14 space-y-5">
          <div className="space-y-1 max-w-xl">
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              Why real practice software beats a chatbot
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Six Sarvam AI products power multilingual voice, routing, document parsing, and
              tutoring — while deterministic rules verify every action objectively.
            </p>
          </div>

          <div className="surface-panel overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs text-[var(--ink-muted)]">
                  <th className="py-3 px-4 font-medium">Dimension</th>
                  <th className="py-3 px-4 font-medium">Traditional AI chatbots</th>
                  <th className="py-3 px-4 font-medium text-[var(--ink-primary)]">LifeLab.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {DIFF_ROWS.map((row) => (
                  <tr key={row.dimension}>
                    <td className="py-3.5 px-4 font-medium text-[var(--ink-primary)]">
                      {row.dimension}
                    </td>
                    <td className="py-3.5 px-4 text-[var(--ink-muted)]">{row.chatbot}</td>
                    <td className="py-3.5 px-4 font-medium text-[var(--ink-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                        {row.lifelab}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* DOCUMENTED SOURCES */}
        <section className="border-t border-[var(--border-subtle)] py-14 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              Documented public references
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Curated scenarios are grounded in verified public advisories and studies. LifeLab is
              an educational simulator and does not replace official portals.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sources.map((src) => (
              <a
                key={src.id}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[var(--ink-muted)]">{src.organization}</p>
                  <p className="text-sm font-medium text-[var(--ink-primary)]">{src.title}</p>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {src.factSummary}
                  </p>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] mt-1" />
              </a>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)] py-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-[var(--ink-muted)] sm:px-6">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
            <RotateCcw className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            LifeLab<span className="text-[var(--accent-primary)]">.</span>
          </span>
          <span>
            {copy.simBanner} · Safe educational practice only — not a real bank, store, or
            government portal.
          </span>
        </div>
      </footer>
    </div>
  );
}

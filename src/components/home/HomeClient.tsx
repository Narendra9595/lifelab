"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  Clock,
  ExternalLink,
  Info,
  Landmark,
  Loader2,
  MessageSquare,
  Store,
} from "lucide-react";
import { formatPaise, getUiCopy, LocaleCode } from "@/domain/locales";
import { CREDIBLE_SOURCES, CredibleSource } from "@/domain/sources";
import { TemplateMetadata } from "@/domain/template-registry";
import { AnyScenarioManifest } from "@/domain/unified-engine";
import { RuntimeModeStatus } from "@/integrations/sarvam/client";
import { LanguagePicker } from "@/components/shared/LanguagePicker";
import { VoiceRecorderButton } from "@/components/shared/VoiceRecorderButton";
import { InteractiveMistakePreview } from "@/components/home/InteractiveMistakePreview";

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
    sampleGoal: "Practice transferring ₹450 to a merchant and catching extra-zero mistakes",
    icon: Building2,
  },
  {
    label: "Messaging",
    sampleGoal: "Spot an urgent fake KYC or lottery SMS asking for a verification code",
    icon: MessageSquare,
  },
  {
    label: "Government services",
    sampleGoal: "Fill a skill grant portal form, attach documents, and book a verification slot",
    icon: Landmark,
  },
  {
    label: "Food ordering",
    sampleGoal: "Order dinner (1 dosa + 1 idli) within ₹110 and check checkout delivery fees",
    icon: Store,
  },
];

const DIFF_ROWS = [
  {
    dimension: "Practice surface",
    chatbot: "Static text chat",
    lifelab: "Purpose-built storefront, messenger, portal & banking apps",
  },
  {
    dimension: "Mistake detection",
    chatbot: "Model guesses from text",
    lifelab: "Deterministic state engine checks totals, handles, slots & safety",
  },
  {
    dimension: "Guidance style",
    chatbot: "Lengthy paragraphs up front",
    lifelab: "Quiet contextual AI tutor + exact Mistake Replay & Rewind",
  },
  {
    dimension: "Indian languages",
    chatbot: "Disconnected from app actions",
    lifelab: "Voice-to-voice coaching in 11 languages grounded in live state",
  },
];

function getAppMeta(templateId: AnyScenarioManifest["templateId"]) {
  if (templateId === "banking-transfer-v1") return { label: "Digital banking", Icon: Building2 };
  if (templateId === "messaging-safety-v1") return { label: "Messaging", Icon: MessageSquare };
  if (templateId === "appointment-booking-v1")
    return { label: "Government services", Icon: Landmark };
  return { label: "Food ordering", Icon: Store };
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
  const [goalText, setGoalText] = useState("");
  const [activeFilter, setActiveFilter] = useState<CategoryFilter>("all");
  const [isGenerating, setIsGenerating] = useState(false);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [proposal, setProposal] = useState<GoalProposal | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [recentHistory, setRecentHistory] = useState<RecentAttemptSummary[]>([]);

  const copy = getUiCopy(locale);

  useEffect(() => {
    try {
      const savedLocale = localStorage.getItem("lifelab_locale");
      if (savedLocale) setLocale(savedLocale as LocaleCode);
      const rawHistory = localStorage.getItem("lifelab_recent_sessions");
      if (rawHistory) setRecentHistory(JSON.parse(rawHistory) as RecentAttemptSummary[]);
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

  const startScenarioSession = async (scenarioId: string) => {
    setLaunchingId(scenarioId);
    setVoiceError(null);
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId, locale }),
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
      setLaunchingId(null);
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
        body: JSON.stringify({ goalText: trimmed, locale }),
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

  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      {/* Quiet Handcrafted Navigation */}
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
            <span
              className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)]"
              title={runtime.label}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  runtime.mode === "live-sarvam"
                    ? "bg-[var(--accent-primary)]"
                    : "bg-[var(--border-strong)]"
                }`}
              />
              {runtime.mode === "live-sarvam" ? "Sarvam AI connected" : "Offline curated"}
            </span>
            <LanguagePicker value={locale} onChange={handleLocaleChange} compact />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6">
        {/* HERO — Refined, Restrained, Product-First */}
        <section className="pt-12 pb-12 sm:pt-16 sm:pb-16 space-y-10">
          <div className="mx-auto max-w-2xl text-center space-y-4">
            <h1 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)] sm:text-5xl leading-[1.12]">
              Real life. Zero risk.
            </h1>
            <p className="text-base text-[var(--ink-secondary)] sm:text-lg">
              Practice everyday skills in realistic, interactive software with a contextual AI
              tutor.
            </p>

            {/* Primary Goal Input */}
            <form onSubmit={handleGenerateGoal} className="pt-3 space-y-3 text-left">
              <div className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-card)] p-2 shadow-[var(--shadow-sm)] sm:flex-row sm:items-center focus-within:border-[var(--accent-primary)]">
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
                  className="flex-1 bg-transparent px-3 py-2 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none min-h-[44px]"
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

              {/* Four Realistic App Family Prompts */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                {QUICK_PROMPTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => setGoalText(item.sampleGoal)}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer min-h-[34px]"
                    >
                      <Icon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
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

              {/* Compiled Goal Review Card */}
              {proposal && (
                <div className="rounded-[var(--radius-lg)] border border-[var(--accent-primary)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-sm)] space-y-3">
                  {proposal.status === "ready" && proposal.scenario ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[var(--accent-primary)]">
                          Practice environment ready · {getAppMeta(proposal.scenario.templateId).label}
                        </span>
                        <span className="text-[var(--ink-muted)]">{proposal.sourceMode}</span>
                      </div>

                      <div>
                        <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                          {proposal.scenario.title}
                        </h2>
                        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                          {proposal.scenario.variables.taskPrompt}
                        </p>
                      </div>

                      {proposal.fallbackNote && (
                        <p className="text-xs text-[var(--ink-muted)]">{proposal.fallbackNote}</p>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => startScenarioSession(proposal.scenario!.scenarioId)}
                          disabled={launchingId !== null}
                          className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium cursor-pointer"
                        >
                          {launchingId === proposal.scenario.scenarioId ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <>
                              <span>Open simulator</span>
                              <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setProposal(null)}
                          className="btn-secondary px-4 py-2 text-sm font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--status-warn)] mt-0.5" />
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-[var(--ink-primary)]">
                            No verified simulator for this topic yet
                          </p>
                          <p className="text-xs text-[var(--ink-secondary)]">{proposal.reason}</p>
                        </div>
                      </div>
                      {proposal.suggestedScenario && (
                        <button
                          type="button"
                          onClick={() =>
                            startScenarioSession(proposal.suggestedScenario!.scenarioId)
                          }
                          className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer"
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
          </div>

          {/* Live Interactive Preview Across All 4 Realistic Apps */}
          <InteractiveMistakePreview onLaunchScenario={startScenarioSession} />
        </section>

        {/* EXPLORE SKILLS — 9 Scenarios Across 4 Realistic Applications */}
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
                Real-world Indian practice environments — or type any supported skill above.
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
                  { id: "banking-transfer-v1", label: "Digital banking" },
                  { id: "messaging-safety-v1", label: "Messaging" },
                  { id: "appointment-booking-v1", label: "Government services" },
                  { id: "commerce-order-v1", label: "Food ordering" },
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

              return (
                <article
                  key={manifest.scenarioId}
                  className="surface-panel p-5 flex flex-col justify-between gap-5 hover:border-[var(--border-strong)] transition-colors"
                >
                  <div className="space-y-3">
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

                    <div className="space-y-1.5">
                      <h3 className="text-base font-semibold text-[var(--ink-primary)] leading-snug">
                        {manifest.title}
                      </h3>
                      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                        {manifest.summary}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
                    {primarySource && (
                      <p className="text-xs text-[var(--ink-muted)] truncate">
                        Reference: {primarySource.organization}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => startScenarioSession(manifest.scenarioId)}
                      disabled={launchingId !== null}
                      className="btn-secondary inline-flex w-full items-center justify-between px-3.5 py-2 text-sm font-medium cursor-pointer"
                    >
                      <span>Open simulator</span>
                      {launchingId === manifest.scenarioId ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
                      ) : (
                        <ArrowRight className="h-4 w-4 text-[var(--ink-muted)]" />
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Resume Recent Local Sessions */}
        {recentHistory.length > 0 && (
          <section className="border-t border-[var(--border-subtle)] py-10 space-y-4">
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">Continue practice</h2>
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
                        {item.passed ? "Verified" : "In progress"} · {item.scorePercent}%
                      </span>
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* WHY SIMULATION OVER CHATBOTS */}
        <section className="border-t border-[var(--border-subtle)] py-14 space-y-5">
          <div className="space-y-1 max-w-xl">
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              Why real practice software beats a chatbot
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              You interact directly with realistic screens; deterministic state checks catch
              mistakes and the AI tutor guides only when helpful.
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
              Curated scenarios are grounded in verified advisories and public data. LifeLab is an
              educational simulator and does not replace official portals.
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
          <span className="font-semibold text-[var(--ink-primary)]">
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

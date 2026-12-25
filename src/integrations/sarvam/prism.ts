import { CompiledCommerceScenario } from "@/domain/compile-scenario";
import { formatPaise } from "@/domain/locales";
import { CommerceState } from "@/domain/reducer";
import { DeterministicEvaluation } from "@/domain/rules";
import { TemplateId } from "@/domain/scenario-schema";
import { AnyCompiledScenario, AnyState } from "@/domain/unified-engine";
import { recordUsage, sarvamFetchJson } from "./client";

interface PrismResponse {
  model?: string;
  answers?: {
    needs_help?: { noul?: number; top_option?: string; confidence?: number };
    primary_gap?: {
      choice?: string;
      probabilities?: Record<string, number>;
      confidence?: number;
    };
    readiness?: {
      score?: number;
      probabilities?: Record<string, number>;
      confidence?: number;
    };
  };
}

export interface PrismCoachingTriage {
  model: "sarvam-prism";
  needsHelp: "yes" | "no" | "uncertain";
  needsHelpConfidence: number;
  primaryGap: string;
  primaryGapConfidence: number;
  readinessLevel: string;
  disclaimer: string;
}

/**
 * Sarvam Prism (`POST /v2/systemone`) System-1 calibrated triage across all 3 templates.
 * Strictly advisory coaching metadata — NEVER overrides deterministic rule checks.
 */
export async function triageUnifiedLearnerWithPrism(input: {
  scenario: AnyCompiledScenario;
  state: AnyState;
  evaluation: DeterministicEvaluation;
  userMessage?: string;
}): Promise<PrismCoachingTriage> {
  const manifest = input.scenario.compiled.manifest;

  const sanitizedState: Record<string, unknown> = {
    template: input.scenario.templateId,
    goal: manifest.variables.taskPrompt,
    submitted: input.state.data.submitted,
    failedRules: input.evaluation.checks.filter((c) => !c.passed).map((c) => c.label),
    learnerQuestion: input.userMessage?.slice(0, 200) ?? "",
  };

  if (input.state.kind === "commerce-order-v1" && input.scenario.templateId === "commerce-order-v1") {
    sanitizedState.cartItemCount = input.state.data.totals.totalItemCount;
    sanitizedState.currentTotal = formatPaise(input.state.data.totals.grandTotalPaise);
    sanitizedState.maxBudget = formatPaise(input.scenario.compiled.expected.maxTotalPaise);
    sanitizedState.hasInspectedBill = input.state.data.hasInspectedBill;
  }

  const gapCriteria =
    input.scenario.templateId === "commerce-order-v1"
      ? {
          quantity_or_item_mismatch: "Cart items or quantities do not match the goal.",
          fee_not_checked: "Learner has not inspected the full bill including delivery/packaging fees.",
          address_or_payment_missing: "Wrong or missing delivery address or simulated payment option.",
          ready_to_confirm: "Everything looks accurate and ready for final confirmation.",
        }
      : input.scenario.templateId === "messaging-safety-v1"
        ? {
            sender_or_clues_unverified: "Learner has not inspected the unknown sender or warning clues yet.",
            risky_action_chosen: "Learner picked a rushed or unsafe sharing response.",
            trusted_check_missing: "Learner has not checked in with their trusted contact yet.",
            ready_to_confirm: "Learner verified the risks and selected a safe refusal or verification step.",
          }
        : input.scenario.templateId === "banking-transfer-v1"
          ? {
              wrong_or_unverified_payee: "Selected an unverified lookalike payee or no payee yet.",
              amount_mismatch: "Entered wrong transfer amount or accidental extra zero.",
              review_not_checked: "Has not reviewed transfer confirmation sheet and remaining balance.",
              ready_to_confirm: "Recipient, exact amount, and review sheet are verified.",
            }
          : {
              form_details_mismatch: "One or more form fields do not match the Reference Card.",
              slot_conflict_or_missing: "Slot is missing or conflicts with an already-booked time.",
              summary_not_reviewed: "Learner has not reviewed the final form summary after editing.",
              ready_to_confirm: "All fields, slot, and summary review are accurate.",
            };

  const resp = await sarvamFetchJson<PrismResponse>("/v2/systemone", {
    model: "sarvam-prism",
    state: sanitizedState,
    questions: {
      needs_help: {
        type: "noul",
        instructions:
          "Is the learner currently stuck or likely to benefit from a simple step-by-step hint?",
      },
      primary_gap: {
        type: "choice",
        instructions: "Which practical habit needs attention right now?",
        criteria: gapCriteria,
      },
      readiness: {
        type: "score",
        instructions: "Estimate learner readiness to complete the final step independently.",
        criteria: ["needs_guidance", "almost_ready", "confident"],
      },
    },
  });

  recordUsage("sarvam-prism", {
    calls: 1,
    inputUnits: 340,
    estimatedCreditsInr: (340 / 1_000_000) * 4,
  });

  const helpConf = resp.answers?.needs_help?.confidence ?? 0;
  const helpTop = resp.answers?.needs_help?.top_option;
  const needsHelp: PrismCoachingTriage["needsHelp"] =
    helpConf < 0.6 ? "uncertain" : helpTop === "yes" ? "yes" : "no";

  const gapConf = resp.answers?.primary_gap?.confidence ?? 0;
  const primaryGap =
    gapConf < 0.6 ? "uncertain" : resp.answers?.primary_gap?.choice ?? "uncertain";

  const scoreNum = resp.answers?.readiness?.score ?? 1;
  const readinessLevel =
    scoreNum >= 2.4 ? "confident" : scoreNum >= 1.5 ? "almost_ready" : "needs_guidance";

  return {
    model: "sarvam-prism",
    needsHelp,
    needsHelpConfidence: Number(helpConf.toFixed(2)),
    primaryGap,
    primaryGapConfidence: Number(gapConf.toFixed(2)),
    readinessLevel,
    disclaimer: "AI triage signal for coaching only — does not determine your pass/fail grade.",
  };
}

/**
 * System-1 calibrated template router powered by Sarvam Prism (`POST /v2/systemone`).
 * Routes any natural-language learning goal across our 3 verified templates or `unsupported`
 * in ~150ms without generative text hallucinations.
 */
export async function routeGoalWithPrism(goalText: string): Promise<{
  supported: boolean;
  templateId: TemplateId | "unsupported";
  confidence: number;
  reason: string;
  suggestedTemplateId?: TemplateId;
}> {
  const resp = await sarvamFetchJson<{
    answers?: {
      template?: {
        choice?: string;
        probabilities?: Record<string, number>;
        confidence?: number;
      };
    };
  }>("/v2/systemone", {
    model: "sarvam-prism",
    state: {
      learnerGoal: goalText.slice(0, 300),
      context:
        "Educational practice simulator for everyday Indian skills (benign fictional training only).",
    },
    questions: {
      template: {
        type: "choice",
        instructions:
          "Pick the ONE LifeLab practice simulator template that best matches this learner goal, or `unsupported` if none apply.",
        criteria: {
          "commerce-order-v1":
            "Ordering food, groceries, pharmacy items, checking cart quantities, delivery/packaging fees, budgets, or checkout.",
          "messaging-safety-v1":
            "Spotting digital scams, fake KYC, fake lottery/prize SMS, phishing messages, fake job offers, or video-calling trusted contacts safely.",
          "appointment-booking-v1":
            "Filling government scheme, scholarship, exam, or public-service application forms accurately, uploading documents, or booking doctor/clinic/service appointments without slot conflicts.",
          "banking-transfer-v1":
            "Digital banking transfers, sending money via UPI/bank handle, verifying payee handles, checking bank balance, catching extra-zero amount typos, or paying utility bills safely.",
          unsupported:
            "Skills completely unrelated to shopping, messaging/scam safety, government forms/appointments, or digital banking (e.g. playing guitar, coding software, driving a car, cooking recipes).",
        },
      },
    },
  });

  recordUsage("sarvam-prism", {
    calls: 1,
    inputUnits: 290,
    estimatedCreditsInr: (290 / 1_000_000) * 4,
  });

  const ans = resp.answers?.template;
  const choice = ans?.choice as TemplateId | "unsupported" | undefined;
  const confidence = Number((ans?.confidence ?? 0).toFixed(2));
  const probs = ans?.probabilities ?? {};

  const supportedIds: TemplateId[] = [
    "commerce-order-v1",
    "messaging-safety-v1",
    "appointment-booking-v1",
    "banking-transfer-v1",
  ];
  const bestSupported = supportedIds.sort((a, b) => (probs[b] ?? 0) - (probs[a] ?? 0))[0];

  if (!choice || choice === "unsupported" || confidence < 0.45) {
    return {
      supported: false,
      templateId: "unsupported",
      confidence,
      reason:
        "This topic is outside LifeLab's four verified interactive apps (Food ordering, Messaging, Government services, and Digital banking). We only launch exercises where actions can be verified objectively.",
      suggestedTemplateId: bestSupported,
    };
  }

  return {
    supported: true,
    templateId: choice,
    confidence,
    reason: `Routed by Sarvam Prism (${Math.round(confidence * 100)}% confidence).`,
  };
}

/** Backwards-compatible wrapper for existing commerce smoke tests */
export async function triageLearnerWithPrism(input: {
  scenario: CompiledCommerceScenario;
  state: CommerceState;
  evaluation: DeterministicEvaluation;
  userMessage?: string;
}) {
  return triageUnifiedLearnerWithPrism({
    scenario: { templateId: "commerce-order-v1", compiled: input.scenario },
    state: { kind: "commerce-order-v1", data: input.state },
    evaluation: input.evaluation,
    userMessage: input.userMessage,
  });
}

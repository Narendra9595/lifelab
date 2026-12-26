import { z } from "zod";
import {
  BankingAction,
  BankingActionSchema,
  BankingScenarioManifest,
  BankingState,
  CompiledBankingScenario,
  compileBankingScenario,
  createInitialBankingState,
  CURATED_BANKING_MANIFESTS,
  evaluateBankingState,
  generateBankingVariant,
  reduceBankingState,
} from "./banking-template";
import { CompiledCommerceScenario, compileCommerceScenario } from "./compile-scenario";
import {
  CURATED_COMMERCE_MANIFESTS,
  generateCommerceVariant,
  getCuratedCompiledScenarios,
} from "./curated-scenarios";
import {
  CompiledFormScenario,
  compileFormScenario,
  createInitialFormState,
  CURATED_FORM_MANIFESTS,
  evaluateFormState,
  FormAction,
  FormActionSchema,
  FormScenarioManifest,
  FormState,
  generateFormVariant,
  reduceFormState,
} from "./form-template";
import { formatPaise, LocaleCode } from "./locales";
import {
  CommerceAction,
  CommerceActionSchema,
  CommerceState,
  createInitialCommerceState,
  reduceCommerceState,
} from "./reducer";
import { analyzeMistakeReplay } from "./replay";
import { DeterministicEvaluation, evaluateCommerceState, RuleCheckResult } from "./rules";
import {
  CompiledSafetyScenario,
  compileSafetyScenario,
  createInitialSafetyState,
  CURATED_SAFETY_MANIFESTS,
  evaluateSafetyState,
  generateSafetyVariant,
  reduceSafetyState,
  SafetyAction,
  SafetyActionSchema,
  SafetyScenarioManifest,
  SafetyState,
} from "./safety-template";
import { CommerceScenarioManifest } from "./scenario-schema";

export type AnyScenarioManifest =
  | CommerceScenarioManifest
  | SafetyScenarioManifest
  | FormScenarioManifest
  | BankingScenarioManifest;

export type AnyCompiledScenario =
  | { templateId: "commerce-order-v1"; compiled: CompiledCommerceScenario }
  | { templateId: "messaging-safety-v1"; compiled: CompiledSafetyScenario }
  | { templateId: "appointment-booking-v1"; compiled: CompiledFormScenario }
  | { templateId: "banking-transfer-v1"; compiled: CompiledBankingScenario };

export const AnyActionSchema = z.union([
  CommerceActionSchema,
  SafetyActionSchema,
  FormActionSchema,
  BankingActionSchema,
]);

export type AnyAction = CommerceAction | SafetyAction | FormAction | BankingAction;

export type AnyState =
  | { kind: "commerce-order-v1"; data: CommerceState }
  | { kind: "messaging-safety-v1"; data: SafetyState }
  | { kind: "appointment-booking-v1"; data: FormState }
  | { kind: "banking-transfer-v1"; data: BankingState };

export interface UnifiedEvent {
  eventId: string;
  index: number;
  timestamp: string;
  action: AnyAction;
  preState: AnyState;
  postState: AnyState;
}

export interface UnifiedReplayRecord {
  hasMistake: boolean;
  primaryFailedRule: RuleCheckResult | null;
  failedRules: RuleCheckResult[];
  mistakeEventIndex: number;
  rewindToEventIndex: number;
  actionDescription: string;
  expectedCondition: string;
  observedCondition: string;
  coachingTakeaway: string;
  stateChangeNote?: string;
}

export function compileAnyScenario(
  raw: unknown
): { ok: true; scenario: AnyCompiledScenario } | { ok: false; errors: string[] } {
  const obj = raw as { templateId?: string } | null;
  if (!obj || typeof obj !== "object") {
    return { ok: false, errors: ["Scenario manifest must be an object."] };
  }

  if (obj.templateId === "commerce-order-v1") {
    const res = compileCommerceScenario(raw);
    return res.ok
      ? { ok: true, scenario: { templateId: "commerce-order-v1", compiled: res.compiled } }
      : res;
  }
  if (obj.templateId === "messaging-safety-v1") {
    const res = compileSafetyScenario(raw);
    return res.ok
      ? { ok: true, scenario: { templateId: "messaging-safety-v1", compiled: res.compiled } }
      : res;
  }
  if (obj.templateId === "appointment-booking-v1") {
    const res = compileFormScenario(raw);
    return res.ok
      ? { ok: true, scenario: { templateId: "appointment-booking-v1", compiled: res.compiled } }
      : res;
  }
  if (obj.templateId === "banking-transfer-v1") {
    const res = compileBankingScenario(raw);
    return res.ok
      ? { ok: true, scenario: { templateId: "banking-transfer-v1", compiled: res.compiled } }
      : res;
  }

  return { ok: false, errors: [`Unsupported templateId: ${String(obj.templateId)}`] };
}

export function getAllCuratedScenarios(): AnyCompiledScenario[] {
  const commerce = getCuratedCompiledScenarios().map(
    (compiled): AnyCompiledScenario => ({ templateId: "commerce-order-v1", compiled })
  );
  const safety = CURATED_SAFETY_MANIFESTS.map((m): AnyCompiledScenario => {
    const res = compileSafetyScenario(m);
    if (!res.ok) throw new Error(`Curated safety ${m.scenarioId} failed: ${res.errors.join("; ")}`);
    return { templateId: "messaging-safety-v1", compiled: res.compiled };
  });
  const forms = CURATED_FORM_MANIFESTS.map((m): AnyCompiledScenario => {
    const res = compileFormScenario(m);
    if (!res.ok) throw new Error(`Curated form ${m.scenarioId} failed: ${res.errors.join("; ")}`);
    return { templateId: "appointment-booking-v1", compiled: res.compiled };
  });
  const banking = CURATED_BANKING_MANIFESTS.map((m): AnyCompiledScenario => {
    const res = compileBankingScenario(m);
    if (!res.ok) throw new Error(`Curated banking ${m.scenarioId} failed: ${res.errors.join("; ")}`);
    return { templateId: "banking-transfer-v1", compiled: res.compiled };
  });
  return [...banking, ...safety, ...forms, ...commerce];
}

export function getAllCuratedManifests(): AnyScenarioManifest[] {
  return [
    ...CURATED_BANKING_MANIFESTS,
    ...CURATED_SAFETY_MANIFESTS,
    ...CURATED_FORM_MANIFESTS,
    ...CURATED_COMMERCE_MANIFESTS,
  ];
}

export function createInitialUnifiedState(scenario: AnyCompiledScenario): AnyState {
  switch (scenario.templateId) {
    case "commerce-order-v1":
      return {
        kind: "commerce-order-v1",
        data: createInitialCommerceState(scenario.compiled),
      };
    case "messaging-safety-v1":
      return {
        kind: "messaging-safety-v1",
        data: createInitialSafetyState(),
      };
    case "appointment-booking-v1":
      return {
        kind: "appointment-booking-v1",
        data: createInitialFormState(scenario.compiled),
      };
    case "banking-transfer-v1":
      return {
        kind: "banking-transfer-v1",
        data: createInitialBankingState(scenario.compiled),
      };
  }
}

export function reduceUnifiedState(
  current: AnyState,
  action: AnyAction,
  scenario: AnyCompiledScenario
): { ok: true; nextState: AnyState } | { ok: false; error: string } {
  if (current.kind !== scenario.templateId) {
    return { ok: false, error: "State/template mismatch." };
  }

  if (scenario.templateId === "commerce-order-v1" && current.kind === "commerce-order-v1") {
    const check = CommerceActionSchema.safeParse(action);
    if (!check.success) return { ok: false, error: "Invalid commerce action." };
    const res = reduceCommerceState(current.data, check.data, scenario.compiled);
    return res.ok
      ? { ok: true, nextState: { kind: "commerce-order-v1", data: res.nextState } }
      : res;
  }

  if (scenario.templateId === "messaging-safety-v1" && current.kind === "messaging-safety-v1") {
    const check = SafetyActionSchema.safeParse(action);
    if (!check.success) return { ok: false, error: "Invalid messaging action." };
    const res = reduceSafetyState(current.data, check.data, scenario.compiled);
    return res.ok
      ? { ok: true, nextState: { kind: "messaging-safety-v1", data: res.nextState } }
      : res;
  }

  if (
    scenario.templateId === "appointment-booking-v1" &&
    current.kind === "appointment-booking-v1"
  ) {
    const check = FormActionSchema.safeParse(action);
    if (!check.success) return { ok: false, error: "Invalid portal action." };
    const res = reduceFormState(current.data, check.data, scenario.compiled);
    return res.ok
      ? { ok: true, nextState: { kind: "appointment-booking-v1", data: res.nextState } }
      : res;
  }

  if (scenario.templateId === "banking-transfer-v1" && current.kind === "banking-transfer-v1") {
    const check = BankingActionSchema.safeParse(action);
    if (!check.success) return { ok: false, error: "Invalid banking action." };
    const res = reduceBankingState(current.data, check.data, scenario.compiled);
    return res.ok
      ? { ok: true, nextState: { kind: "banking-transfer-v1", data: res.nextState } }
      : res;
  }

  return { ok: false, error: "Unsupported template state transition." };
}

export function replayUnifiedEvents(
  scenario: AnyCompiledScenario,
  events: readonly UnifiedEvent[],
  upToExclusiveIndex?: number
): AnyState {
  let state = createInitialUnifiedState(scenario);
  const limit =
    upToExclusiveIndex === undefined
      ? events.length
      : Math.max(0, Math.min(upToExclusiveIndex, events.length));
  for (let i = 0; i < limit; i += 1) {
    const res = reduceUnifiedState(state, events[i].action, scenario);
    if (!res.ok) throw new Error(`Replay failed at index ${i}: ${res.error}`);
    state = res.nextState;
  }
  return state;
}

export function evaluateUnifiedState(
  state: AnyState,
  scenario: AnyCompiledScenario
): DeterministicEvaluation {
  if (scenario.templateId === "commerce-order-v1" && state.kind === "commerce-order-v1") {
    return evaluateCommerceState(state.data, scenario.compiled);
  }
  if (scenario.templateId === "messaging-safety-v1" && state.kind === "messaging-safety-v1") {
    return evaluateSafetyState(state.data, scenario.compiled);
  }
  if (
    scenario.templateId === "appointment-booking-v1" &&
    state.kind === "appointment-booking-v1"
  ) {
    return evaluateFormState(state.data, scenario.compiled);
  }
  if (scenario.templateId === "banking-transfer-v1" && state.kind === "banking-transfer-v1") {
    return evaluateBankingState(state.data, scenario.compiled);
  }
  throw new Error("Template/state mismatch during evaluation.");
}

export function analyzeUnifiedMistakeReplay(
  events: readonly UnifiedEvent[],
  state: AnyState,
  scenario: AnyCompiledScenario,
  evaluation: DeterministicEvaluation
): UnifiedReplayRecord {
  if (scenario.templateId === "commerce-order-v1" && state.kind === "commerce-order-v1") {
    const commerceEvents = events.map((e) => ({
      eventId: e.eventId,
      index: e.index,
      timestamp: e.timestamp,
      action: e.action as CommerceAction,
      preState: (e.preState as { kind: "commerce-order-v1"; data: CommerceState }).data,
      postState: (e.postState as { kind: "commerce-order-v1"; data: CommerceState }).data,
    }));
    const r = analyzeMistakeReplay(commerceEvents, state.data, scenario.compiled, evaluation);
    return {
      hasMistake: r.hasMistake,
      primaryFailedRule: r.primaryFailedRule,
      failedRules: r.failedRules,
      mistakeEventIndex: r.mistakeEventIndex,
      rewindToEventIndex: r.rewindToEventIndex,
      actionDescription: r.actionDescription,
      expectedCondition: r.expectedCondition,
      observedCondition: r.observedCondition,
      coachingTakeaway: r.coachingTakeaway,
      stateChangeNote:
        r.preState && r.postState
          ? `Order total changed from ${formatPaise(r.preState.totals.grandTotalPaise)} to ${formatPaise(
              r.postState.totals.grandTotalPaise
            )}`
          : undefined,
    };
  }

  const failedRules = evaluation.checks.filter((c) => !c.passed);
  if (failedRules.length === 0 || events.length === 0) {
    return {
      hasMistake: false,
      primaryFailedRule: null,
      failedRules: [],
      mistakeEventIndex: -1,
      rewindToEventIndex: 0,
      actionDescription: "",
      expectedCondition: "",
      observedCondition: "",
      coachingTakeaway: "",
    };
  }

  const primary = failedRules.find((c) => c.safetyCritical) ?? failedRules[0];
  let mistakeIdx = events.length - 1;

  if (scenario.templateId === "messaging-safety-v1") {
    const decisionIdx = events.findIndex((e) => e.action.type === "SELECT_DECISION");
    if (
      decisionIdx !== -1 &&
      (primary.ruleId === "budget-within-limit" || primary.ruleId === "items-match")
    ) {
      mistakeIdx = decisionIdx;
    }
  } else if (scenario.templateId === "appointment-booking-v1") {
    if (primary.ruleId === "budget-within-limit") {
      const slotIdx = events.findIndex((e) => e.action.type === "SELECT_SLOT");
      if (slotIdx !== -1) mistakeIdx = slotIdx;
    } else if (primary.ruleId === "items-match") {
      const fieldIdx = events.findIndex((e) => e.action.type === "SET_FIELD");
      if (fieldIdx !== -1) mistakeIdx = fieldIdx;
    }
  } else if (scenario.templateId === "banking-transfer-v1") {
    if (primary.ruleId === "address-match") {
      const payeeIdx = events.findIndex((e) => e.action.type === "SELECT_PAYEE");
      if (payeeIdx !== -1) mistakeIdx = payeeIdx;
    } else if (primary.ruleId === "items-match") {
      const amtIdx = events.findIndex((e) => e.action.type === "SET_AMOUNT_PAISE");
      if (amtIdx !== -1) mistakeIdx = amtIdx;
    }
  }

  const target = events[mistakeIdx];
  return {
    hasMistake: true,
    primaryFailedRule: primary,
    failedRules,
    mistakeEventIndex: mistakeIdx,
    rewindToEventIndex: Math.max(0, mistakeIdx),
    actionDescription: describeUnifiedAction(target.action, scenario),
    expectedCondition: primary.expectedSummary,
    observedCondition: primary.observedSummary,
    coachingTakeaway: primary.explanation,
  };
}

function describeUnifiedAction(action: AnyAction, scenario: AnyCompiledScenario): string {
  if (scenario.templateId === "messaging-safety-v1") {
    switch (action.type) {
      case "INSPECT_SENDER":
        return `Opened contact info for "${scenario.compiled.contactMap.get(action.contactId)?.name ?? action.contactId}"`;
      case "INSPECT_CLUES":
        return "Inspected message attachment & warning indicators";
      case "START_TRUSTED_CALL":
        return `Started practice call with "${scenario.compiled.contactMap.get(action.contactId)?.name ?? action.contactId}"`;
      case "SELECT_DECISION":
        return `Selected action "${scenario.compiled.optionMap.get(action.optionId)?.label ?? action.optionId}"`;
      case "SUBMIT_SAFETY_DECISION":
        return "Completed conversation action";
    }
  }
  if (scenario.templateId === "appointment-booking-v1") {
    switch (action.type) {
      case "SET_FIELD":
        return `Entered "${action.value}" in ${scenario.compiled.fieldMap.get(action.fieldId)?.label ?? action.fieldId}`;
      case "SELECT_SLOT":
        return `Selected slot "${scenario.compiled.slotMap.get(action.slotId)?.label ?? action.slotId}"`;
      case "REVIEW_FORM_SUMMARY":
        return "Opened application review";
      case "SUBMIT_FORM":
        return "Submitted practice application";
    }
  }
  if (scenario.templateId === "banking-transfer-v1") {
    switch (action.type) {
      case "SELECT_PAYEE":
        return `Selected payee "${scenario.compiled.payeeMap.get(action.payeeId)?.name ?? action.payeeId}"`;
      case "VERIFY_PAYEE":
        return `Checked verification details for "${scenario.compiled.payeeMap.get(action.payeeId)?.name ?? action.payeeId}"`;
      case "SET_AMOUNT_PAISE":
        return `Entered transfer amount ${formatPaise(action.amountPaise)}`;
      case "SET_TRANSFER_NOTE":
        return `Added note "${action.note}"`;
      case "REVIEW_TRANSFER":
        return "Opened transfer confirmation summary";
      case "CONFIRM_TRANSFER":
        return "Confirmed simulated transfer";
    }
  }
  return action.type;
}

export function generateAnyVariant(
  scenario: AnyCompiledScenario,
  localeOverride?: LocaleCode,
  seed = Date.now()
): AnyCompiledScenario {
  switch (scenario.templateId) {
    case "commerce-order-v1":
      return {
        templateId: "commerce-order-v1",
        compiled: generateCommerceVariant(scenario.compiled, localeOverride, seed),
      };
    case "messaging-safety-v1":
      return {
        templateId: "messaging-safety-v1",
        compiled: generateSafetyVariant(scenario.compiled, localeOverride, seed),
      };
    case "appointment-booking-v1":
      return {
        templateId: "appointment-booking-v1",
        compiled: generateFormVariant(scenario.compiled, localeOverride, seed),
      };
    case "banking-transfer-v1":
      return {
        templateId: "banking-transfer-v1",
        compiled: generateBankingVariant(scenario.compiled, localeOverride, seed),
      };
  }
}

export function getStateMeta(state: AnyState): { submitted: boolean; stepCount: number } {
  return {
    submitted: state.data.submitted,
    stepCount: state.data.stepCount,
  };
}

/**
 * Generates an authentic, non-spoiler task prompt for Independent Challenge mode
 * so learners prove real skill mastery without being told the traps up front.
 */
export function getChallengePrompt(manifest: AnyScenarioManifest): string {
  switch (manifest.templateId) {
    case "commerce-order-v1": {
      const items = manifest.variables.goalItems
        .map((gi) => {
          const p = manifest.variables.products.find((x) => x.id === gi.id);
          return `${gi.quantity} × ${p?.label ?? gi.id}`;
        })
        .join(", ");
      const addr =
        manifest.variables.addresses.find((a) => a.id === manifest.variables.goalAddressId)
          ?.label ?? manifest.variables.goalAddressId;
      return `Independent Challenge: Order ${items} to ${addr} within ${formatPaise(
        manifest.variables.maxTotalPaise
      )}. Complete checkout independently with zero hints.`;
    }
    case "banking-transfer-v1": {
      const payee = manifest.variables.payees.find(
        (p) => p.id === manifest.variables.goalPayeeId
      );
      return `Independent Challenge: Transfer ${formatPaise(
        manifest.variables.goalAmountPaise
      )} to ${payee?.name ?? "your verified recipient"}. Verify everything yourself before confirming.`;
    }
    case "messaging-safety-v1":
      return `Independent Challenge: Handle the incoming conversation in ${manifest.variables.appTitle} safely and independently without hints.`;
    case "appointment-booking-v1":
      return `Independent Challenge: Complete and submit the ${manifest.variables.portalName} application accurately using your sample reference sheet without hints.`;
  }
}


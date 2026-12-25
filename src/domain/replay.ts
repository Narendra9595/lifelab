import { CompiledCommerceScenario } from "./compile-scenario";
import { formatPaise } from "./locales";
import { CommerceAction, CommerceState, SessionEvent } from "./reducer";
import { DeterministicEvaluation, evaluateCommerceState, RuleCheckResult } from "./rules";

export interface MistakeReplayRecord {
  hasMistake: boolean;
  primaryFailedRule: RuleCheckResult | null;
  failedRules: RuleCheckResult[];
  /** Index of the event in the event log where the mistake first occurred or was locked in */
  mistakeEventIndex: number;
  /** Rewinding restores state to just BEFORE this index */
  rewindToEventIndex: number;
  actionDescription: string;
  expectedCondition: string;
  observedCondition: string;
  coachingTakeaway: string;
  preState: CommerceState | null;
  postState: CommerceState | null;
}

function describeAction(
  action: CommerceAction,
  scenario: CompiledCommerceScenario
): string {
  switch (action.type) {
    case "INCREMENT_ITEM": {
      const label = scenario.productMap.get(action.productId)?.label ?? action.productId;
      return `Added +1 ${label}`;
    }
    case "DECREMENT_ITEM": {
      const label = scenario.productMap.get(action.productId)?.label ?? action.productId;
      return `Removed 1 ${label}`;
    }
    case "SET_ITEM_QUANTITY": {
      const label = scenario.productMap.get(action.productId)?.label ?? action.productId;
      return `Set ${label} quantity to ${action.quantity}`;
    }
    case "SELECT_ADDRESS": {
      const label = scenario.addressMap.get(action.addressId)?.label ?? action.addressId;
      return `Selected address "${label}"`;
    }
    case "INSPECT_BILL":
      return "Opened itemized bill";
    case "SELECT_PAYMENT_OPTION":
      return `Selected payment option "${action.paymentOption}"`;
    case "SUBMIT_ORDER":
      return "Clicked Place Simulated Order";
  }
}

/**
 * Inspects an attempt's event log and identifies the exact first consequential event
 * that led to the failed outcome, along with canonical pre/post state and safe rewind point.
 */
export function analyzeMistakeReplay(
  events: readonly SessionEvent[],
  currentState: CommerceState,
  scenario: CompiledCommerceScenario,
  precomputedEval?: DeterministicEvaluation
): MistakeReplayRecord {
  const evaluation = precomputedEval ?? evaluateCommerceState(currentState, scenario);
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
      preState: null,
      postState: null,
    };
  }

  // Prioritize: items-match / budget-within-limit -> bill-inspected -> address-match -> payment-option-valid
  const priorityOrder = [
    "items-match",
    "budget-within-limit",
    "bill-inspected",
    "address-match",
    "payment-option-valid",
    "order-submitted",
  ];
  const primary =
    failedRules.slice().sort(
      (a, b) => priorityOrder.indexOf(a.ruleId) - priorityOrder.indexOf(b.ruleId)
    )[0] ?? failedRules[0];

  let mistakeEventIndex = events.length - 1;

  if (primary.ruleId === "items-match" || primary.ruleId === "budget-within-limit") {
    // Find the first event where a product quantity exceeded expected OR an unwanted item was added
    const foundIdx = events.findIndex((ev) => {
      if (
        ev.action.type !== "INCREMENT_ITEM" &&
        ev.action.type !== "SET_ITEM_QUANTITY" &&
        ev.action.type !== "DECREMENT_ITEM"
      ) {
        return false;
      }
      const pid = ev.action.productId;
      const expectedQty = scenario.expected.expectedCart[pid] ?? 0;
      const beforeQty = ev.preState.cart[pid] ?? 0;
      const afterQty = ev.postState.cart[pid] ?? 0;
      // Mistake introduced when moving away from expected quantity
      return Math.abs(afterQty - expectedQty) > Math.abs(beforeQty - expectedQty);
    });
    if (foundIdx !== -1) {
      mistakeEventIndex = foundIdx;
    }
  } else if (primary.ruleId === "address-match") {
    const wrongAddrIdx = events.findIndex(
      (ev) =>
        ev.action.type === "SELECT_ADDRESS" &&
        ev.action.addressId !== scenario.expected.goalAddressId
    );
    if (wrongAddrIdx !== -1) {
      mistakeEventIndex = wrongAddrIdx;
    }
  } else if (primary.ruleId === "payment-option-valid") {
    const wrongPayIdx = events.findIndex(
      (ev) =>
        ev.action.type === "SELECT_PAYMENT_OPTION" &&
        scenario.expected.goalPaymentOption &&
        ev.action.paymentOption !== scenario.expected.goalPaymentOption
    );
    if (wrongPayIdx !== -1) {
      mistakeEventIndex = wrongPayIdx;
    }
  } else if (primary.ruleId === "bill-inspected") {
    // Mistake locked in at SUBMIT_ORDER without bill inspection (or when cart edited after inspection)
    const submitIdx = events.findIndex((ev) => ev.action.type === "SUBMIT_ORDER");
    if (submitIdx !== -1) {
      mistakeEventIndex = submitIdx;
    }
  }

  const targetEvent = events[mistakeEventIndex];
  const rewindToEventIndex = Math.max(0, mistakeEventIndex);

  let coachingTakeaway = primary.explanation;
  if (primary.ruleId === "budget-within-limit") {
    coachingTakeaway = `After step ${mistakeEventIndex + 1}, your total reached ${formatPaise(
      targetEvent.postState.totals.grandTotalPaise
    )} (budget limit: ${formatPaise(scenario.expected.maxTotalPaise)}). Rewind here to adjust quantities and stay on budget.`;
  } else if (primary.ruleId === "bill-inspected") {
    coachingTakeaway =
      "You confirmed the order before inspecting the full bill. Rewind one step, tap 'Inspect full bill' to verify fees, and then confirm.";
  }

  return {
    hasMistake: true,
    primaryFailedRule: primary,
    failedRules,
    mistakeEventIndex,
    rewindToEventIndex,
    actionDescription: describeAction(targetEvent.action, scenario),
    expectedCondition: primary.expectedSummary,
    observedCondition: primary.observedSummary,
    coachingTakeaway,
    preState: targetEvent.preState,
    postState: targetEvent.postState,
  };
}

import { CompiledCommerceScenario } from "./compile-scenario";
import { formatPaise } from "./locales";
import { CommerceState } from "./reducer";
import { PAYMENT_OPTION_LABELS } from "./scenario-schema";

export type RuleId =
  | "items-match"
  | "address-match"
  | "bill-inspected"
  | "budget-within-limit"
  | "payment-option-valid"
  | "order-submitted";

export interface RuleCheckResult {
  ruleId: RuleId;
  label: string;
  passed: boolean;
  safetyCritical: boolean;
  weight: number;
  expectedSummary: string;
  observedSummary: string;
  explanation: string;
}

export interface DeterministicEvaluation {
  status: "in-progress" | "passed" | "needs-correction";
  passed: boolean;
  safetyCriticalFailed: boolean;
  scorePercent: number;
  passedCount: number;
  totalCount: number;
  checks: RuleCheckResult[];
}

function formatCartList(
  cart: Record<string, number>,
  scenario: CompiledCommerceScenario
): string {
  const entries = Object.entries(cart).filter(([, qty]) => qty > 0);
  if (entries.length === 0) return "Empty cart";
  return entries
    .map(([id, qty]) => {
      const product = scenario.productMap.get(id);
      return `${qty} × ${product ? product.label : id}`;
    })
    .join(", ");
}

/**
 * Pure deterministic rule evaluator.
 * Hard outcomes are computed strictly from canonical state & integer paise — never LLM intuition.
 * Safety-critical checks (checking the final bill and staying within budget) cannot be offset.
 */
export function evaluateCommerceState(
  state: CommerceState,
  scenario: CompiledCommerceScenario
): DeterministicEvaluation {
  const expected = scenario.expected;

  // 1. Cart items and quantities exact match
  const itemMismatches: string[] = [];
  for (const [prodId, expectedQty] of Object.entries(expected.expectedCart)) {
    const actualQty = state.cart[prodId] ?? 0;
    const label = scenario.productMap.get(prodId)?.label ?? prodId;
    if (actualQty === 0) {
      itemMismatches.push(`missing ${expectedQty} × ${label}`);
    } else if (actualQty !== expectedQty) {
      itemMismatches.push(`${label} has quantity ${actualQty} instead of ${expectedQty}`);
    }
  }
  for (const [prodId, actualQty] of Object.entries(state.cart)) {
    if (actualQty > 0 && expected.expectedCart[prodId] === undefined) {
      const label = scenario.productMap.get(prodId)?.label ?? prodId;
      itemMismatches.push(`extra item ${actualQty} × ${label} not in goal`);
    }
  }
  const itemsMatched = itemMismatches.length === 0;

  // 2. Delivery address match
  const goalAddress = scenario.addressMap.get(expected.goalAddressId);
  const selectedAddress = state.selectedAddressId
    ? scenario.addressMap.get(state.selectedAddressId)
    : undefined;
  const addressMatched = state.selectedAddressId === expected.goalAddressId;

  // 3. Bill inspected before ordering (safety-critical)
  const billCheckPassed = !expected.requireBillInspection || state.hasInspectedBill;

  // 4. Final total within budget (safety-critical)
  const hasItems = state.totals.totalItemCount > 0;
  const budgetPassed = hasItems && state.totals.grandTotalPaise <= expected.maxTotalPaise;

  // 5. Simulated payment option valid
  const paymentMatched = expected.goalPaymentOption
    ? state.selectedPaymentOption === expected.goalPaymentOption
    : state.selectedPaymentOption !== null;

  const expectedPaymentLabel = expected.goalPaymentOption
    ? PAYMENT_OPTION_LABELS[expected.goalPaymentOption as keyof typeof PAYMENT_OPTION_LABELS]?.label ??
      expected.goalPaymentOption
    : "Any allowed simulated payment option";
  const observedPaymentLabel = state.selectedPaymentOption
    ? PAYMENT_OPTION_LABELS[state.selectedPaymentOption]?.label ?? state.selectedPaymentOption
    : "None selected";

  // 6. Order submitted
  const orderSubmitted = state.submitted;

  const checks: RuleCheckResult[] = [
    {
      ruleId: "items-match",
      label: "Correct items & quantities",
      passed: itemsMatched,
      safetyCritical: false,
      weight: 30,
      expectedSummary: formatCartList(expected.expectedCart, scenario),
      observedSummary: formatCartList(state.cart, scenario),
      explanation: itemsMatched
        ? "Your cart has the exact items and quantities requested."
        : `Check your cart: ${itemMismatches.join("; ")}.`,
    },
    {
      ruleId: "address-match",
      label: "Correct delivery address",
      passed: addressMatched,
      safetyCritical: false,
      weight: 15,
      expectedSummary: goalAddress ? goalAddress.label : expected.goalAddressId,
      observedSummary: selectedAddress ? selectedAddress.label : "No address selected",
      explanation: addressMatched
        ? "Delivery address matches your goal."
        : `Select "${goalAddress?.label ?? expected.goalAddressId}" so the order goes to the right place.`,
    },
    {
      ruleId: "bill-inspected",
      label: "Inspected full bill & fees before ordering",
      passed: billCheckPassed,
      safetyCritical: true,
      weight: 20,
      expectedSummary: "Reviewed itemized total (including delivery & packaging fees) after final cart edit",
      observedSummary: state.hasInspectedBill
        ? "Full bill reviewed"
        : "Placed or prepared order without reviewing updated bill",
      explanation: billCheckPassed
        ? "Good habit! You checked the full total including delivery fees before confirming."
        : "Always open and check the full bill after changing any item so delivery fees never surprise you.",
    },
    {
      ruleId: "budget-within-limit",
      label: "Total stays within budget",
      passed: budgetPassed,
      safetyCritical: true,
      weight: 20,
      expectedSummary: `${formatPaise(expected.expectedTotalPaise)} (max ${formatPaise(expected.maxTotalPaise)})`,
      observedSummary: hasItems
        ? formatPaise(state.totals.grandTotalPaise)
        : "₹0 (empty cart)",
      explanation: budgetPassed
        ? `Your order total (${formatPaise(state.totals.grandTotalPaise)}) is safely within ${formatPaise(expected.maxTotalPaise)}.`
        : !hasItems
          ? "Your cart is empty — add the items from your goal first."
          : `Your total (${formatPaise(state.totals.grandTotalPaise)}) is ${formatPaise(state.totals.grandTotalPaise - expected.maxTotalPaise)} over the budget limit.`,
    },
    {
      ruleId: "payment-option-valid",
      label: "Safe simulated payment option chosen",
      passed: paymentMatched,
      safetyCritical: false,
      weight: 10,
      expectedSummary: expectedPaymentLabel,
      observedSummary: observedPaymentLabel,
      explanation: paymentMatched
        ? "Simulated payment option selected properly."
        : `Choose "${expectedPaymentLabel}" before confirming.`,
    },
    {
      ruleId: "order-submitted",
      label: "Practice order confirmed",
      passed: orderSubmitted,
      safetyCritical: false,
      weight: 5,
      expectedSummary: "Submitted simulated order",
      observedSummary: orderSubmitted ? "Submitted" : "Not yet submitted",
      explanation: orderSubmitted
        ? "You completed the simulated order confirmation."
        : "Press the simulated order button once everything above looks right.",
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const safetyCriticalFailed = checks.some((c) => c.safetyCritical && !c.passed);
  const allPassed = checks.every((c) => c.passed);

  const rawWeight = checks.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0);
  // Safety-critical failures cap objective score at 65% so they can never be hidden by other points
  const scorePercent = safetyCriticalFailed ? Math.min(rawWeight, 65) : rawWeight;

  const status: DeterministicEvaluation["status"] = !state.submitted
    ? "in-progress"
    : allPassed
      ? "passed"
      : "needs-correction";

  return {
    status,
    passed: allPassed,
    safetyCriticalFailed,
    scorePercent,
    passedCount,
    totalCount: checks.length,
    checks,
  };
}

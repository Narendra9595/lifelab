import { describe, expect, it } from "vitest";
import { compileCommerceScenario } from "@/domain/compile-scenario";
import {
  CURATED_COMMERCE_MANIFESTS,
  generateCommerceVariant,
  getCuratedCompiledScenarios,
} from "@/domain/curated-scenarios";
import { formatPaise } from "@/domain/locales";
import {
  createInitialCommerceState,
  reduceCommerceState,
  replayCommerceEvents,
  SessionEvent,
} from "@/domain/reducer";
import { analyzeMistakeReplay } from "@/domain/replay";
import { evaluateCommerceState } from "@/domain/rules";

function applySequence(
  scenario: ReturnType<typeof getCuratedCompiledScenarios>[number],
  actions: Array<Parameters<typeof reduceCommerceState>[1]>
) {
  let state = createInitialCommerceState(scenario);
  const events: SessionEvent[] = [];

  actions.forEach((action, idx) => {
    const res = reduceCommerceState(state, action, scenario);
    if (!res.ok) {
      throw new Error(`Unexpected reducer rejection at index ${idx}: ${res.error}`);
    }
    events.push({
      eventId: `ev_${idx}`,
      index: idx,
      timestamp: new Date(1_700_000_000_000 + idx * 1000).toISOString(),
      action,
      preState: state,
      postState: res.nextState,
    });
    state = res.nextState;
  });

  return { state, events };
}

describe("LifeLab Commerce Simulation Engine", () => {
  const dinner = getCuratedCompiledScenarios()[0];
  const pharmacy = getCuratedCompiledScenarios()[2];

  it("calculates exact integer-paise totals including delivery & packaging fees", () => {
    const { state } = applySequence(pharmacy, [
      { type: "INCREMENT_ITEM", productId: "ors-pack" }, // 2500
      { type: "INCREMENT_ITEM", productId: "thermometer" }, // 14500
    ]);

    expect(state.totals.itemsSubtotalPaise).toBe(17000);
    expect(state.totals.deliveryFeePaise).toBe(2000);
    expect(state.totals.packagingFeePaise).toBe(500);
    expect(state.totals.grandTotalPaise).toBe(19500);
    expect(formatPaise(state.totals.grandTotalPaise)).toBe("₹195");
  });

  it("sets delivery and packaging fees to 0 when cart is empty", () => {
    const initial = createInitialCommerceState(dinner);
    expect(initial.totals.itemsSubtotalPaise).toBe(0);
    expect(initial.totals.deliveryFeePaise).toBe(0);
    expect(initial.totals.grandTotalPaise).toBe(0);
  });

  it("invalidates bill inspection whenever the cart is modified afterward", () => {
    const { state } = applySequence(dinner, [
      { type: "INCREMENT_ITEM", productId: "dosa" },
      { type: "INSPECT_BILL" },
      { type: "INCREMENT_ITEM", productId: "idli" },
    ]);

    expect(state.hasInspectedBill).toBe(false);
  });

  it("blocks invalid quantities, unknown products, and post-submission edits", () => {
    const initial = createInitialCommerceState(dinner);

    const unknownProd = reduceCommerceState(
      initial,
      { type: "INCREMENT_ITEM", productId: "non-existent" },
      dinner
    );
    expect(unknownProd.ok).toBe(false);

    const overMax = reduceCommerceState(
      initial,
      { type: "SET_ITEM_QUANTITY", productId: "dosa", quantity: 9 },
      dinner
    );
    expect(overMax.ok).toBe(false);

    const { state: submittedState } = applySequence(dinner, [{ type: "SUBMIT_ORDER" }]);
    const postSubmit = reduceCommerceState(
      submittedState,
      { type: "INCREMENT_ITEM", productId: "dosa" },
      dinner
    );
    expect(postSubmit.ok).toBe(false);
  });

  it("passes all 6 deterministic checks when learner executes dinner order accurately", () => {
    const { state } = applySequence(dinner, [
      { type: "INCREMENT_ITEM", productId: "dosa" },
      { type: "INCREMENT_ITEM", productId: "idli" },
      { type: "SELECT_ADDRESS", addressId: "home-demo" },
      { type: "INSPECT_BILL" },
      { type: "SELECT_PAYMENT_OPTION", paymentOption: "cash-on-delivery-sim" },
      { type: "SUBMIT_ORDER" },
    ]);

    const evaluation = evaluateCommerceState(state, dinner);
    expect(evaluation.status).toBe("passed");
    expect(evaluation.passed).toBe(true);
    expect(evaluation.safetyCriticalFailed).toBe(false);
    expect(evaluation.scorePercent).toBe(100);
    expect(evaluation.passedCount).toBe(evaluation.totalCount);
  });

  it("caps objective score when safety-critical bill inspection is skipped", () => {
    const { state } = applySequence(dinner, [
      { type: "INCREMENT_ITEM", productId: "dosa" },
      { type: "INCREMENT_ITEM", productId: "idli" },
      { type: "SELECT_ADDRESS", addressId: "home-demo" },
      { type: "SELECT_PAYMENT_OPTION", paymentOption: "cash-on-delivery-sim" },
      { type: "SUBMIT_ORDER" },
    ]);

    const evaluation = evaluateCommerceState(state, dinner);
    expect(evaluation.passed).toBe(false);
    expect(evaluation.safetyCriticalFailed).toBe(true);
    expect(evaluation.scorePercent).toBeLessThanOrEqual(65);
  });

  it("pinpoints the exact first mistaken event and succeeds after rewinding and fixing", () => {
    // Attempt 1: learner accidentally taps Idli twice (index 2 -> total becomes ₹140 > ₹110)
    const { state: failedState, events: attempt1Events } = applySequence(dinner, [
      { type: "INCREMENT_ITEM", productId: "dosa" }, // 0
      { type: "INCREMENT_ITEM", productId: "idli" }, // 1
      { type: "INCREMENT_ITEM", productId: "idli" }, // 2 <-- exact first mistake!
      { type: "SELECT_ADDRESS", addressId: "home-demo" }, // 3
      { type: "INSPECT_BILL" }, // 4
      { type: "SELECT_PAYMENT_OPTION", paymentOption: "cash-on-delivery-sim" }, // 5
      { type: "SUBMIT_ORDER" }, // 6
    ]);

    const eval1 = evaluateCommerceState(failedState, dinner);
    expect(eval1.passed).toBe(false);

    const replay = analyzeMistakeReplay(attempt1Events, failedState, dinner, eval1);
    expect(replay.hasMistake).toBe(true);
    expect(replay.mistakeEventIndex).toBe(2);
    expect(replay.rewindToEventIndex).toBe(2);
    expect(replay.preState?.totals.grandTotalPaise).toBe(11000);
    expect(replay.postState?.totals.grandTotalPaise).toBe(14000);

    // Rewind to just BEFORE event index 2 and finish cleanly
    let rewoundState = replayCommerceEvents(dinner, attempt1Events, replay.rewindToEventIndex);
    expect(rewoundState.cart).toEqual({ dosa: 1, idli: 1 });

    for (const action of [
      { type: "SELECT_ADDRESS" as const, addressId: "home-demo" },
      { type: "INSPECT_BILL" as const },
      { type: "SELECT_PAYMENT_OPTION" as const, paymentOption: "cash-on-delivery-sim" as const },
      { type: "SUBMIT_ORDER" as const },
    ]) {
      const next = reduceCommerceState(rewoundState, action, dinner);
      expect(next.ok).toBe(true);
      if (next.ok) rewoundState = next.nextState;
    }

    const eval2 = evaluateCommerceState(rewoundState, dinner);
    expect(eval2.passed).toBe(true);
    expect(eval2.scorePercent).toBe(100);
  });

  it("generates guaranteed-solvable variants across small and 64-bit timestamp seeds", () => {
    const seeds = [1, 17, 34, 1_798_205_000_001, 1_798_205_000_003, Date.now()];
    for (const seed of seeds) {
      const variant = generateCommerceVariant(dinner, "te-IN", seed);
      expect(variant.manifest.locale).toBe("te-IN");
      expect(variant.manifest.origin).toBe("variant");
      expect(variant.expected.expectedTotalPaise).toBeLessThanOrEqual(
        variant.expected.maxTotalPaise
      );

      // Re-compiling the variant manifest must succeed cleanly
      const recompiled = compileCommerceScenario(variant.manifest);
      expect(recompiled.ok).toBe(true);
    }
  });

  it("pre-populates initialCart for the grocery fixing lesson", () => {
    const grocery = getCuratedCompiledScenarios()[1];
    expect(CURATED_COMMERCE_MANIFESTS[1].variables.initialCart?.[0]?.quantity).toBe(3);
    const init = createInitialCommerceState(grocery);
    expect(init.cart["milk-500"]).toBe(3);
  });
});

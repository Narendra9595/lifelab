import { z } from "zod";
import { CompiledCommerceScenario } from "./compile-scenario";
import { PaymentOption, PaymentOptionSchema } from "./scenario-schema";

export const CommerceActionSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("SET_ITEM_QUANTITY"),
      productId: z.string().min(1).max(48),
      quantity: z.number().int().min(0).max(10),
    })
    .strict(),
  z
    .object({
      type: z.literal("INCREMENT_ITEM"),
      productId: z.string().min(1).max(48),
    })
    .strict(),
  z
    .object({
      type: z.literal("DECREMENT_ITEM"),
      productId: z.string().min(1).max(48),
    })
    .strict(),
  z
    .object({
      type: z.literal("SELECT_ADDRESS"),
      addressId: z.string().min(1).max(48),
    })
    .strict(),
  z
    .object({
      type: z.literal("INSPECT_BILL"),
    })
    .strict(),
  z
    .object({
      type: z.literal("SELECT_PAYMENT_OPTION"),
      paymentOption: PaymentOptionSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("SUBMIT_ORDER"),
    })
    .strict(),
]);

export type CommerceAction = z.infer<typeof CommerceActionSchema>;

export interface CommerceCartTotals {
  itemsSubtotalPaise: number;
  deliveryFeePaise: number;
  packagingFeePaise: number;
  grandTotalPaise: number;
  totalItemCount: number;
}

export interface CommerceState {
  cart: Record<string, number>;
  selectedAddressId: string | null;
  selectedPaymentOption: PaymentOption | null;
  hasInspectedBill: boolean;
  submitted: boolean;
  totals: CommerceCartTotals;
  stepCount: number;
}

export interface SessionEvent {
  eventId: string;
  index: number;
  timestamp: string;
  action: CommerceAction;
  preState: CommerceState;
  postState: CommerceState;
}

export function calculateCartTotals(
  cart: Record<string, number>,
  scenario: CompiledCommerceScenario
): CommerceCartTotals {
  let itemsSubtotalPaise = 0;
  let totalItemCount = 0;

  for (const [productId, qty] of Object.entries(cart)) {
    if (qty <= 0) continue;
    const product = scenario.productMap.get(productId);
    if (!product) continue;
    itemsSubtotalPaise += product.unitPricePaise * qty;
    totalItemCount += qty;
  }

  const deliveryFeePaise =
    totalItemCount > 0 ? scenario.manifest.variables.deliveryFeePaise : 0;
  const packagingFeePaise =
    totalItemCount > 0 ? scenario.manifest.variables.packagingFeePaise : 0;

  return {
    itemsSubtotalPaise,
    deliveryFeePaise,
    packagingFeePaise,
    grandTotalPaise: itemsSubtotalPaise + deliveryFeePaise + packagingFeePaise,
    totalItemCount,
  };
}

export function createInitialCommerceState(
  scenario: CompiledCommerceScenario
): CommerceState {
  const cart: Record<string, number> = {};
  if (scenario.manifest.variables.initialCart) {
    for (const item of scenario.manifest.variables.initialCart) {
      if (item.quantity > 0 && scenario.productMap.has(item.id)) {
        cart[item.id] = item.quantity;
      }
    }
  }

  return {
    cart,
    selectedAddressId: null,
    selectedPaymentOption: null,
    hasInspectedBill: false,
    submitted: false,
    totals: calculateCartTotals(cart, scenario),
    stepCount: 0,
  };
}

export type ReduceResult =
  | { ok: true; nextState: CommerceState }
  | { ok: false; error: string };

/**
 * Pure deterministic reducer: nextState = reduce(currentState, validatedAction, compiledScenario).
 * Never relies on LLM arithmetic or client-computed totals.
 */
export function reduceCommerceState(
  current: CommerceState,
  action: CommerceAction,
  scenario: CompiledCommerceScenario
): ReduceResult {
  if (current.submitted) {
    return {
      ok: false,
      error: "Order has already been submitted for this attempt. Rewind or start a new attempt.",
    };
  }

  const nextCart: Record<string, number> = { ...current.cart };

  switch (action.type) {
    case "SET_ITEM_QUANTITY": {
      const product = scenario.productMap.get(action.productId);
      if (!product) {
        return { ok: false, error: `Unknown product id: ${action.productId}` };
      }
      if (action.quantity < 0 || action.quantity > product.maxQuantity) {
        return {
          ok: false,
          error: `Quantity must be between 0 and ${product.maxQuantity} for ${product.label}.`,
        };
      }
      if (action.quantity === 0) {
        delete nextCart[action.productId];
      } else {
        nextCart[action.productId] = action.quantity;
      }
      return {
        ok: true,
        nextState: {
          ...current,
          cart: nextCart,
          // Modifying the cart invalidates previous bill inspection — learner must check updated total!
          hasInspectedBill: false,
          totals: calculateCartTotals(nextCart, scenario),
          stepCount: current.stepCount + 1,
        },
      };
    }

    case "INCREMENT_ITEM": {
      const product = scenario.productMap.get(action.productId);
      if (!product) {
        return { ok: false, error: `Unknown product id: ${action.productId}` };
      }
      const existing = nextCart[action.productId] ?? 0;
      if (existing >= product.maxQuantity) {
        return {
          ok: false,
          error: `Maximum allowed quantity (${product.maxQuantity}) reached for ${product.label}.`,
        };
      }
      nextCart[action.productId] = existing + 1;
      return {
        ok: true,
        nextState: {
          ...current,
          cart: nextCart,
          hasInspectedBill: false,
          totals: calculateCartTotals(nextCart, scenario),
          stepCount: current.stepCount + 1,
        },
      };
    }

    case "DECREMENT_ITEM": {
      const product = scenario.productMap.get(action.productId);
      if (!product) {
        return { ok: false, error: `Unknown product id: ${action.productId}` };
      }
      const existing = nextCart[action.productId] ?? 0;
      if (existing <= 0) {
        return { ok: false, error: `${product.label} is not currently in your cart.` };
      }
      if (existing === 1) {
        delete nextCart[action.productId];
      } else {
        nextCart[action.productId] = existing - 1;
      }
      return {
        ok: true,
        nextState: {
          ...current,
          cart: nextCart,
          hasInspectedBill: false,
          totals: calculateCartTotals(nextCart, scenario),
          stepCount: current.stepCount + 1,
        },
      };
    }

    case "SELECT_ADDRESS": {
      if (!scenario.addressMap.has(action.addressId)) {
        return { ok: false, error: `Unknown address id: ${action.addressId}` };
      }
      return {
        ok: true,
        nextState: {
          ...current,
          selectedAddressId: action.addressId,
          stepCount: current.stepCount + 1,
        },
      };
    }

    case "INSPECT_BILL": {
      return {
        ok: true,
        nextState: {
          ...current,
          hasInspectedBill: true,
          stepCount: current.stepCount + 1,
        },
      };
    }

    case "SELECT_PAYMENT_OPTION": {
      if (!scenario.manifest.variables.allowedPaymentOptions.includes(action.paymentOption)) {
        return {
          ok: false,
          error: `Payment option "${action.paymentOption}" is not enabled in this lesson.`,
        };
      }
      return {
        ok: true,
        nextState: {
          ...current,
          selectedPaymentOption: action.paymentOption,
          stepCount: current.stepCount + 1,
        },
      };
    }

    case "SUBMIT_ORDER": {
      return {
        ok: true,
        nextState: {
          ...current,
          submitted: true,
          stepCount: current.stepCount + 1,
        },
      };
    }
  }
}

/**
 * Reconstructs canonical state from scratch by replaying an ordered prefix of validated events.
 */
export function replayCommerceEvents(
  scenario: CompiledCommerceScenario,
  events: readonly SessionEvent[],
  upToExclusiveIndex?: number
): CommerceState {
  let state = createInitialCommerceState(scenario);
  const limit =
    upToExclusiveIndex === undefined
      ? events.length
      : Math.max(0, Math.min(upToExclusiveIndex, events.length));

  for (let i = 0; i < limit; i += 1) {
    const res = reduceCommerceState(state, events[i].action, scenario);
    if (!res.ok) {
      throw new Error(`Event replay failed at index ${i}: ${res.error}`);
    }
    state = res.nextState;
  }
  return state;
}

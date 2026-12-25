import {
  CommerceScenarioManifest,
  CommerceScenarioManifestSchema,
  CommerceProduct,
  CommerceAddress,
} from "./scenario-schema";

export interface ExpectedCommerceOutcome {
  expectedCart: Record<string, number>;
  expectedSubtotalPaise: number;
  deliveryFeePaise: number;
  packagingFeePaise: number;
  expectedTotalPaise: number;
  goalAddressId: string;
  goalPaymentOption?: string;
  requireBillInspection: boolean;
  maxTotalPaise: number;
}

export interface CompiledCommerceScenario {
  manifest: Readonly<CommerceScenarioManifest>;
  productMap: ReadonlyMap<string, CommerceProduct>;
  addressMap: ReadonlyMap<string, CommerceAddress>;
  expected: Readonly<ExpectedCommerceOutcome>;
  /** Deterministic step hints used both for accessibility and offline fallback */
  steps: readonly string[];
}

export type CompileResult =
  | { ok: true; compiled: CompiledCommerceScenario }
  | { ok: false; errors: string[] };

/**
 * Validates raw scenario manifest JSON and proves compile-time solvability:
 * 1. Strict schema validation (rejects unknown fields, unsafe strings, out-of-range values)
 * 2. Cross-reference integrity (product IDs, address IDs, unique IDs)
 * 3. Integer-paise arithmetic for expected outcome
 * 4. Solvability proof (expectedTotalPaise <= maxTotalPaise, quantities within maxQuantity)
 */
export function compileCommerceScenario(raw: unknown): CompileResult {
  const parsed = CommerceScenarioManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map(
        (issue) => `${issue.path.join(".") || "root"}: ${issue.message}`
      ),
    };
  }

  const manifest = parsed.data;
  const errors: string[] = [];

  // 1. Check unique products
  const productMap = new Map<string, CommerceProduct>();
  for (const product of manifest.variables.products) {
    if (productMap.has(product.id)) {
      errors.push(`Duplicate product id: ${product.id}`);
    } else {
      productMap.set(product.id, product);
    }
  }

  // 2. Check unique addresses
  const addressMap = new Map<string, CommerceAddress>();
  for (const address of manifest.variables.addresses) {
    if (addressMap.has(address.id)) {
      errors.push(`Duplicate address id: ${address.id}`);
    } else {
      addressMap.set(address.id, address);
    }
  }

  // 3. Check goalAddressId exists
  if (!addressMap.has(manifest.variables.goalAddressId)) {
    errors.push(`goalAddressId "${manifest.variables.goalAddressId}" does not match any address.`);
  }

  // 4. Check goalPaymentOption (if required) is in allowedPaymentOptions
  if (
    manifest.variables.goalPaymentOption &&
    !manifest.variables.allowedPaymentOptions.includes(manifest.variables.goalPaymentOption)
  ) {
    errors.push(
      `goalPaymentOption "${manifest.variables.goalPaymentOption}" is not in allowedPaymentOptions.`
    );
  }

  // 5. Check goalItems cross-references, duplicates, maxQuantity, and calculate exact paise subtotal
  const expectedCart: Record<string, number> = {};
  let expectedSubtotalPaise = 0;

  for (const item of manifest.variables.goalItems) {
    const product = productMap.get(item.id);
    if (!product) {
      errors.push(`goalItems references unknown product id: "${item.id}".`);
      continue;
    }
    if (expectedCart[item.id] !== undefined) {
      errors.push(`Duplicate goalItem id: "${item.id}".`);
      continue;
    }
    if (item.quantity > product.maxQuantity) {
      errors.push(
        `goalItem "${item.id}" quantity (${item.quantity}) exceeds product maxQuantity (${product.maxQuantity}).`
      );
      continue;
    }
    expectedCart[item.id] = item.quantity;
    expectedSubtotalPaise += product.unitPricePaise * item.quantity;
  }

  // 6. Validate optional initialCart items
  if (manifest.variables.initialCart) {
    for (const item of manifest.variables.initialCart) {
      const product = productMap.get(item.id);
      if (!product) {
        errors.push(`initialCart references unknown product id: "${item.id}".`);
      } else if (item.quantity > product.maxQuantity) {
        errors.push(
          `initialCart "${item.id}" quantity (${item.quantity}) exceeds product maxQuantity (${product.maxQuantity}).`
        );
      }
    }
  }

  // 7. Solvability proof in integer paise
  const expectedTotalPaise =
    expectedSubtotalPaise +
    manifest.variables.deliveryFeePaise +
    manifest.variables.packagingFeePaise;

  if (expectedTotalPaise > manifest.variables.maxTotalPaise) {
    errors.push(
      `Unsatisfiable budget: expected total (${expectedTotalPaise} paise) exceeds maxTotalPaise (${manifest.variables.maxTotalPaise} paise).`
    );
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const expected: ExpectedCommerceOutcome = {
    expectedCart,
    expectedSubtotalPaise,
    deliveryFeePaise: manifest.variables.deliveryFeePaise,
    packagingFeePaise: manifest.variables.packagingFeePaise,
    expectedTotalPaise,
    goalAddressId: manifest.variables.goalAddressId,
    goalPaymentOption: manifest.variables.goalPaymentOption,
    requireBillInspection: manifest.variables.requireBillInspection,
    maxTotalPaise: manifest.variables.maxTotalPaise,
  };

  const steps = [
    "Choose the exact items and quantities asked in your goal.",
    "Select the right fictional delivery address.",
    "Open and inspect the full bill (item prices + delivery & packaging fees).",
    "Choose the simulated payment option and place your practice order.",
  ];

  return {
    ok: true,
    compiled: {
      manifest: Object.freeze(manifest),
      productMap,
      addressMap,
      expected: Object.freeze(expected),
      steps,
    },
  };
}

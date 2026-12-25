import { compileCommerceScenario, CompiledCommerceScenario } from "./compile-scenario";
import { formatPaise, LocaleCode } from "./locales";
import { CommerceScenarioManifest } from "./scenario-schema";

export const CURATED_COMMERCE_MANIFESTS: readonly CommerceScenarioManifest[] = [
  {
    schemaVersion: 1,
    scenarioId: "curated-commerce-dinner-1",
    templateId: "commerce-order-v1",
    title: "Order dinner safely",
    summary:
      "Practice adding exact dinner items, checking the delivery fee before confirming, and staying within ₹110.",
    difficulty: "beginner",
    locale: "en-IN",
    variables: {
      shopName: "Saffron Tiffin House (Fictional)",
      taskPrompt:
        "Order 1 Masala Dosa and 1 Idli Plate for delivery to Home. Inspect the full bill (including ₹20 delivery fee) and confirm using Cash on Delivery within ₹110.",
      products: [
        {
          id: "dosa",
          label: "Masala Dosa",
          category: "Hot Tiffin",
          description: "Crispy dosa with sambar and coconut chutney",
          unitPricePaise: 6000,
          maxQuantity: 6,
        },
        {
          id: "idli",
          label: "Idli Plate (2 pcs)",
          category: "Hot Tiffin",
          description: "Steamed rice cakes with sambar",
          unitPricePaise: 3000,
          maxQuantity: 6,
        },
        {
          id: "vada",
          label: "Medu Vada (2 pcs)",
          category: "Snacks",
          description: "Warm lentil fritters",
          unitPricePaise: 3500,
          maxQuantity: 6,
        },
        {
          id: "filter-coffee",
          label: "Filter Coffee",
          category: "Beverages",
          description: "Fresh south Indian filter coffee",
          unitPricePaise: 2500,
          maxQuantity: 6,
        },
      ],
      goalItems: [
        { id: "dosa", quantity: 1 },
        { id: "idli", quantity: 1 },
      ],
      deliveryFeePaise: 2000,
      packagingFeePaise: 0,
      addresses: [
        {
          id: "home-demo",
          label: "Home (Fictional)",
          detail: "14 Banyan Lane, Green Park Colony",
        },
        {
          id: "office-demo",
          label: "Community Centre (Fictional)",
          detail: "82 Station Road, Near Bus Stand",
        },
      ],
      goalAddressId: "home-demo",
      allowedPaymentOptions: ["cash-on-delivery-sim", "upi-on-delivery-sim"],
      goalPaymentOption: "cash-on-delivery-sim",
      maxTotalPaise: 11000,
      requireBillInspection: true,
    },
    coach: {
      personaId: "patient-guide",
      hintStyle: "short-simple",
    },
    sourceIds: ["pib-consumer-grievances", "csbc-up-field-study"],
    origin: "curated",
  },
  {
    schemaVersion: 1,
    scenarioId: "curated-commerce-grocery-1",
    templateId: "commerce-order-v1",
    title: "Fix cart quantities & order groceries",
    summary:
      "Your cart already has an accidental extra item! Reduce the wrong quantity, review the delivery fee, and stay under ₹130.",
    difficulty: "beginner",
    locale: "en-IN",
    variables: {
      shopName: "Kaveri Daily Mart (Fictional)",
      taskPrompt:
        "Someone accidentally added 3 Milk Packets to your cart. Fix the cart so you only order 1 Milk Packet and 2 Banana Bunches to Home, inspect the bill, and confirm under ₹130.",
      products: [
        {
          id: "milk-500",
          label: "Toned Milk (500 ml)",
          category: "Dairy",
          description: "Fresh pasteurized daily milk pouch",
          unitPricePaise: 3200,
          maxQuantity: 6,
        },
        {
          id: "banana-bunch",
          label: "Banana Bunch (6 pcs)",
          category: "Fresh Fruit",
          description: "Ripe Robusta bananas",
          unitPricePaise: 4000,
          maxQuantity: 6,
        },
        {
          id: "curd-cup",
          label: "Fresh Curd (400 g)",
          category: "Dairy",
          description: "Thick set curd",
          unitPricePaise: 3500,
          maxQuantity: 6,
        },
        {
          id: "atta-1kg",
          label: "Whole Wheat Atta (1 kg)",
          category: "Staples",
          description: "Chakki fresh wheat flour",
          unitPricePaise: 5800,
          maxQuantity: 6,
        },
      ],
      initialCart: [{ id: "milk-500", quantity: 3 }],
      goalItems: [
        { id: "milk-500", quantity: 1 },
        { id: "banana-bunch", quantity: 2 },
      ],
      deliveryFeePaise: 1500,
      packagingFeePaise: 0,
      addresses: [
        {
          id: "home-demo",
          label: "Home (Fictional)",
          detail: "21 Lotus Street, Shanti Nagar",
        },
        {
          id: "sister-demo",
          label: "Sister's Flat (Fictional)",
          detail: "Flat 304, Palm View Apartments",
        },
      ],
      goalAddressId: "home-demo",
      allowedPaymentOptions: ["cash-on-delivery-sim", "upi-on-delivery-sim"],
      goalPaymentOption: "cash-on-delivery-sim",
      maxTotalPaise: 13000,
      requireBillInspection: true,
    },
    coach: {
      personaId: "friendly-neighbour",
      hintStyle: "short-simple",
    },
    sourceIds: ["pib-consumer-grievances"],
    origin: "curated",
  },
  {
    schemaVersion: 1,
    scenarioId: "curated-commerce-pharmacy-1",
    templateId: "commerce-order-v1",
    title: "Spot packaging & delivery fees before checkout",
    summary:
      "Choose the right address for a family member and check hidden packaging + delivery charges before ordering.",
    difficulty: "intermediate",
    locale: "en-IN",
    variables: {
      shopName: "Arogya Neighbourhood Store (Fictional)",
      taskPrompt:
        "Order 1 ORS Electrolyte Pack and 1 Digital Thermometer to Mother's House (not Home). Check both the ₹20 delivery fee and ₹5 packaging fee so the total stays within ₹200.",
      products: [
        {
          id: "ors-pack",
          label: "ORS Electrolyte Pack",
          category: "Hydration",
          description: "WHO-formula oral rehydration salts",
          unitPricePaise: 2500,
          maxQuantity: 6,
        },
        {
          id: "thermometer",
          label: "Digital Thermometer",
          category: "Home Care",
          description: "Standard easy-read digital thermometer",
          unitPricePaise: 14500,
          maxQuantity: 3,
        },
        {
          id: "bandage-box",
          label: "Adhesive Bandages (20 pcs)",
          category: "First Aid",
          description: "Waterproof strip bandages",
          unitPricePaise: 4500,
          maxQuantity: 5,
        },
        {
          id: "cotton-roll",
          label: "Absorbent Cotton Roll",
          category: "First Aid",
          description: "100 g sterile cotton roll",
          unitPricePaise: 3800,
          maxQuantity: 5,
        },
      ],
      goalItems: [
        { id: "ors-pack", quantity: 1 },
        { id: "thermometer", quantity: 1 },
      ],
      deliveryFeePaise: 2000,
      packagingFeePaise: 500,
      addresses: [
        {
          id: "home-demo",
          label: "My Home (Fictional)",
          detail: "9 Cedar Road, Lake View",
        },
        {
          id: "mother-demo",
          label: "Mother's House (Fictional)",
          detail: "42 Temple Street, Old Town",
        },
      ],
      goalAddressId: "mother-demo",
      allowedPaymentOptions: [
        "cash-on-delivery-sim",
        "upi-on-delivery-sim",
        "practice-wallet-sim",
      ],
      goalPaymentOption: "cash-on-delivery-sim",
      maxTotalPaise: 20000,
      requireBillInspection: true,
    },
    coach: {
      personaId: "calm-trainer",
      hintStyle: "step-by-step",
    },
    sourceIds: ["pib-consumer-grievances", "csbc-up-field-study"],
    origin: "curated",
  },
];

export function getCuratedCompiledScenarios(): CompiledCommerceScenario[] {
  const compiled: CompiledCommerceScenario[] = [];
  for (const manifest of CURATED_COMMERCE_MANIFESTS) {
    const res = compileCommerceScenario(manifest);
    if (!res.ok) {
      throw new Error(
        `Curated scenario ${manifest.scenarioId} failed compile check: ${res.errors.join("; ")}`
      );
    }
    compiled.push(res.compiled);
  }
  return compiled;
}

export function getCuratedManifestById(id: string): CommerceScenarioManifest | undefined {
  return CURATED_COMMERCE_MANIFESTS.find((m) => m.scenarioId === id);
}

/**
 * Generates a fresh, guaranteed-solvable variant from an existing compiled commerce scenario
 * so the learner can prove skill transfer without hints.
 */
export function generateCommerceVariant(
  base: CompiledCommerceScenario,
  localeOverride?: LocaleCode,
  seed = Date.now()
): CompiledCommerceScenario {
  const safeSeed = Math.abs(Math.floor(seed));
  const products = base.manifest.variables.products;
  const pickA = products[safeSeed % products.length];
  const pickB = products[(safeSeed + 1) % products.length];
  const qtyA = (safeSeed % 2) + 1; // 1 or 2
  const qtyB = (Math.floor(safeSeed / 2) % 2) + 1; // 1 or 2

  const goalItems =
    pickA.id === pickB.id
      ? [{ id: pickA.id, quantity: Math.min(2, pickA.maxQuantity) }]
      : [
          { id: pickA.id, quantity: Math.min(qtyA, pickA.maxQuantity) },
          { id: pickB.id, quantity: Math.min(qtyB, pickB.maxQuantity) },
        ];

  const subtotalPaise = goalItems.reduce((sum, item) => {
    const prod = products.find((p) => p.id === item.id)!;
    return sum + prod.unitPricePaise * item.quantity;
  }, 0);

  const deliveryFeePaise = base.manifest.variables.deliveryFeePaise;
  const packagingFeePaise = base.manifest.variables.packagingFeePaise;
  const exactTotalPaise = subtotalPaise + deliveryFeePaise + packagingFeePaise;
  const maxTotalPaise = exactTotalPaise + 500; // tight ₹5 buffer so mistakes still get caught

  const addresses = base.manifest.variables.addresses;
  const goalAddress = addresses[(safeSeed + 1) % addresses.length];

  const itemsText = goalItems
    .map((item) => {
      const prod = products.find((p) => p.id === item.id)!;
      return `${item.quantity} ${prod.label}`;
    })
    .join(" and ");

  const variantId = `var-${base.manifest.scenarioId.slice(0, 20)}-${safeSeed % 100_000}`;

  const manifest: CommerceScenarioManifest = {
    ...base.manifest,
    scenarioId: variantId,
    title: `${base.manifest.title} — New Variant`,
    locale: localeOverride ?? base.manifest.locale,
    origin: "variant",
    variables: {
      ...base.manifest.variables,
      goalItems,
      goalAddressId: goalAddress.id,
      maxTotalPaise,
      initialCart: undefined,
      taskPrompt: `Practice variant: Order ${itemsText} to ${goalAddress.label}. Inspect the full bill (total should be ${formatPaise(exactTotalPaise)}, max budget ${formatPaise(maxTotalPaise)}) and confirm safely.`,
    },
  };

  const compiled = compileCommerceScenario(manifest);
  if (!compiled.ok) {
    throw new Error(`Variant failed compile validation: ${compiled.errors.join("; ")}`);
  }
  return compiled.compiled;
}

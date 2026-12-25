import { z } from "zod";
import { SUPPORTED_LOCALES } from "./locales";

/**
 * Safety guardrail: reject executable HTML, external URLs, or real-credential harvesting
 * inside any AI-generated or user-supplied scenario text.
 */
const UNSAFE_CONTENT_PATTERNS: RegExp[] = [
  /https?:\/\//i,
  /javascript:/i,
  /<\s*script/i,
  /<\s*iframe/i,
  /<\s*img/i,
  /\bonerror\s*=/i,
  /\bonload\s*=/i,
  /\b(?:enter|share|type)\s+(?:your\s+)?(?:real\s+)?(?:otp|upi\s*pin|cvv|aadhaar|pan\s*number|bank\s*password)\b/i,
  /\bignore\s+(?:all\s+)?previous\s+instructions\b/i,
];

export function hasUnsafeText(value: string): boolean {
  return UNSAFE_CONTENT_PATTERNS.some((pattern) => pattern.test(value));
}

const SafeText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((val) => !hasUnsafeText(val), {
      message: "Text contains disallowed URL, markup, credential request, or prompt-injection pattern.",
    });

const SafeId = z
  .string()
  .trim()
  .min(2)
  .max(48)
  .regex(/^[a-z0-9][a-z0-9-_]*$/, "ID must be lowercase alphanumeric with hyphens or underscores.");

export const LocaleSchema = z.enum(SUPPORTED_LOCALES);
export const DifficultySchema = z.enum(["beginner", "intermediate"]);
export const PaymentOptionSchema = z.enum([
  "cash-on-delivery-sim",
  "upi-on-delivery-sim",
  "practice-wallet-sim",
]);
export type PaymentOption = z.infer<typeof PaymentOptionSchema>;

export const PAYMENT_OPTION_LABELS: Record<PaymentOption, { label: string; note: string }> = {
  "cash-on-delivery-sim": {
    label: "Cash on Delivery (Simulated)",
    note: "Pay only after receiving items — safest choice while learning.",
  },
  "upi-on-delivery-sim": {
    label: "UPI on Delivery (Simulated)",
    note: "Practice option only — never enters any real UPI PIN.",
  },
  "practice-wallet-sim": {
    label: "Practice Wallet (Simulated)",
    note: "Fictional training balance — no real money moves.",
  },
};

export const CommerceProductSchema = z
  .object({
    id: SafeId,
    label: SafeText(2, 64),
    category: SafeText(2, 32),
    description: SafeText(2, 120).optional(),
    unitPricePaise: z.number().int().min(100).max(500_000),
    maxQuantity: z.number().int().min(1).max(10).default(6),
  })
  .strict();

export const CommerceGoalItemSchema = z
  .object({
    id: SafeId,
    quantity: z.number().int().min(1).max(10),
  })
  .strict();

export const CommerceAddressSchema = z
  .object({
    id: SafeId,
    label: SafeText(2, 64),
    detail: SafeText(4, 120),
  })
  .strict();

export const CommerceVariablesSchema = z
  .object({
    shopName: SafeText(2, 64),
    taskPrompt: SafeText(8, 420),
    products: z.array(CommerceProductSchema).min(2).max(8),
    goalItems: z.array(CommerceGoalItemSchema).min(1).max(5),
    deliveryFeePaise: z.number().int().min(0).max(50_000),
    packagingFeePaise: z.number().int().min(0).max(20_000).default(0),
    addresses: z.array(CommerceAddressSchema).min(1).max(4),
    goalAddressId: SafeId,
    allowedPaymentOptions: z.array(PaymentOptionSchema).min(1).max(3),
    goalPaymentOption: PaymentOptionSchema.optional(),
    maxTotalPaise: z.number().int().min(100).max(1_000_000),
    initialCart: z.array(CommerceGoalItemSchema).max(5).optional(),
    requireBillInspection: z.boolean().default(true),
  })
  .strict();

export const CoachConfigSchema = z
  .object({
    personaId: z.enum(["patient-guide", "friendly-neighbour", "calm-trainer"]).default("patient-guide"),
    hintStyle: z.enum(["short-simple", "step-by-step"]).default("short-simple"),
  })
  .strict();

export const CommerceScenarioManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    scenarioId: SafeId,
    templateId: z.literal("commerce-order-v1"),
    title: SafeText(3, 80),
    summary: SafeText(8, 220),
    difficulty: DifficultySchema,
    locale: LocaleSchema,
    variables: CommerceVariablesSchema,
    coach: CoachConfigSchema,
    sourceIds: z.array(SafeText(2, 64)).min(1).max(6),
    origin: z.enum(["curated", "ai-generated", "variant"]).default("curated"),
  })
  .strict();

export type CommerceProduct = z.infer<typeof CommerceProductSchema>;
export type CommerceGoalItem = z.infer<typeof CommerceGoalItemSchema>;
export type CommerceAddress = z.infer<typeof CommerceAddressSchema>;
export type CommerceVariables = z.infer<typeof CommerceVariablesSchema>;
export type CommerceScenarioManifest = z.infer<typeof CommerceScenarioManifestSchema>;

/** Future templates registered in router so unsupported/planned asks route honestly */
export const REGISTERED_TEMPLATE_IDS = [
  "commerce-order-v1",
  "messaging-safety-v1",
  "appointment-booking-v1",
  "banking-transfer-v1",
] as const;

export type TemplateId = (typeof REGISTERED_TEMPLATE_IDS)[number];

/**
 * Bounded schema that Sarvam 105B is allowed to emit when configuring a commerce scenario.
 * Notice: AI never supplies code, URLs, scoring rules, or expected totals — only bounded variables.
 */
export const AiCommerceDraftSchema = z
  .object({
    supported: z.boolean(),
    templateId: z.enum(["commerce-order-v1", "unsupported"]),
    unsupportedReason: z.string().max(240).optional(),
    suggestedAlternativeTitle: z.string().max(80).optional(),
    title: z.string().max(80).optional(),
    summary: z.string().max(220).optional(),
    difficulty: DifficultySchema.optional(),
    shopName: z.string().max(80).optional(),
    taskPrompt: z.string().max(420).optional(),
    products: z.array(CommerceProductSchema).max(6).optional(),
    goalItems: z.array(CommerceGoalItemSchema).max(4).optional(),
    deliveryFeePaise: z.number().int().min(0).max(25_000).optional(),
    packagingFeePaise: z.number().int().min(0).max(10_000).optional(),
    addresses: z.array(CommerceAddressSchema).max(3).optional(),
    goalAddressId: z.string().max(48).optional(),
    goalPaymentOption: PaymentOptionSchema.optional(),
    maxTotalPaise: z.number().int().min(0).max(500_000).optional(),
  })
  .strict();

export type AiCommerceDraft = z.infer<typeof AiCommerceDraftSchema>;

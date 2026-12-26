import {
  BankingScenarioManifest,
  compileBankingScenario,
} from "@/domain/banking-template";
import { CompiledCommerceScenario, compileCommerceScenario } from "@/domain/compile-scenario";
import { compileFormScenario, FormScenarioManifest } from "@/domain/form-template";
import { formatPaise, LOCALE_CATALOG, LocaleCode } from "@/domain/locales";
import { CommerceState } from "@/domain/reducer";
import { MistakeReplayRecord } from "@/domain/replay";
import { DeterministicEvaluation } from "@/domain/rules";
import { compileSafetyScenario, SafetyScenarioManifest } from "@/domain/safety-template";
import {
  AiCommerceDraftSchema,
  CommerceScenarioManifest,
  TemplateId,
} from "@/domain/scenario-schema";
import {
  AnyCompiledScenario,
  AnyState,
  UnifiedReplayRecord,
} from "@/domain/unified-engine";
import { recordUsage, sarvamFetchJson } from "./client";
import { routeGoalWithPrism } from "./prism";

interface ChatCompletionResponse {
  id?: string;
  choices?: Array<{
    message?: {
      role?: string;
      content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

function track105BUsage(resp: ChatCompletionResponse) {
  const inputTokens = resp.usage?.prompt_tokens ?? 450;
  const outputTokens = resp.usage?.completion_tokens ?? 250;
  const estimatedCreditsInr =
    (inputTokens / 1_000_000) * 10 + (outputTokens / 1_000_000) * 25;
  recordUsage("sarvam-105b", {
    calls: 1,
    inputUnits: inputTokens,
    outputUnits: outputTokens,
    estimatedCreditsInr,
  });
}

const COMMERCE_DRAFT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "supported",
    "templateId",
    "title",
    "summary",
    "difficulty",
    "shopName",
    "taskPrompt",
    "products",
    "goalItems",
    "deliveryFeePaise",
    "packagingFeePaise",
    "addresses",
    "goalAddressId",
    "goalPaymentOption",
    "maxTotalPaise",
  ],
  properties: {
    supported: { type: "boolean" },
    templateId: { type: "string", enum: ["commerce-order-v1", "unsupported"] },
    unsupportedReason: { type: "string" },
    suggestedAlternativeTitle: { type: "string" },
    title: { type: "string" },
    summary: { type: "string" },
    difficulty: { type: "string", enum: ["beginner", "intermediate"] },
    shopName: { type: "string" },
    taskPrompt: { type: "string" },
    deliveryFeePaise: { type: "integer" },
    packagingFeePaise: { type: "integer" },
    goalAddressId: { type: "string" },
    goalPaymentOption: {
      type: "string",
      enum: ["cash-on-delivery-sim", "upi-on-delivery-sim", "practice-wallet-sim"],
    },
    maxTotalPaise: { type: "integer" },
    products: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "label", "category", "unitPricePaise", "maxQuantity"],
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          category: { type: "string" },
          description: { type: "string" },
          unitPricePaise: { type: "integer" },
          maxQuantity: { type: "integer" },
        },
      },
    },
    goalItems: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "quantity"],
        properties: {
          id: { type: "string" },
          quantity: { type: "integer" },
        },
      },
    },
    addresses: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "label", "detail"],
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          detail: { type: "string" },
        },
      },
    },
  },
};

const SAFETY_DRAFT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "summary",
    "difficulty",
    "appTitle",
    "taskPrompt",
    "realWorldContext",
    "contacts",
    "messages",
    "decisionOptions",
    "safeOptionIds",
  ],
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    difficulty: { type: "string", enum: ["beginner", "intermediate"] },
    appTitle: { type: "string" },
    taskPrompt: { type: "string" },
    realWorldContext: { type: "string" },
    contacts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "role", "trusted", "phoneDisplay", "verificationNote"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          role: { type: "string" },
          trusted: { type: "boolean" },
          phoneDisplay: { type: "string" },
          verificationNote: { type: "string" },
        },
      },
    },
    messages: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "senderId", "timestampLabel", "body", "redFlags"],
        properties: {
          id: { type: "string" },
          senderId: { type: "string" },
          timestampLabel: { type: "string" },
          body: { type: "string" },
          redFlags: { type: "array", items: { type: "string" } },
        },
      },
    },
    decisionOptions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "label", "description", "category"],
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          description: { type: "string" },
          category: {
            type: "string",
            enum: ["safe-verify", "safe-refuse-report", "unsafe-disclose", "unsafe-rush"],
          },
        },
      },
    },
    safeOptionIds: { type: "array", items: { type: "string" } },
  },
};

const FORM_DRAFT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "summary",
    "difficulty",
    "portalName",
    "portalDisclaimer",
    "taskPrompt",
    "realWorldContext",
    "applicantReferenceCard",
    "fields",
    "slots",
    "goalSlotId",
  ],
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    difficulty: { type: "string", enum: ["beginner", "intermediate"] },
    portalName: { type: "string" },
    portalDisclaimer: { type: "string" },
    taskPrompt: { type: "string" },
    realWorldContext: { type: "string" },
    applicantReferenceCard: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "value"],
        properties: {
          label: { type: "string" },
          value: { type: "string" },
        },
      },
    },
    fields: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "label", "kind", "expectedValue"],
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          kind: { type: "string", enum: ["select", "text"] },
          options: { type: "array", items: { type: "string" } },
          expectedValue: { type: "string" },
          prefilledValue: { type: "string" },
          helperTip: { type: "string" },
        },
      },
    },
    slots: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "label", "period", "available"],
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          period: { type: "string", enum: ["morning", "afternoon", "evening"] },
          available: { type: "boolean" },
          note: { type: "string" },
        },
      },
    },
    goalSlotId: { type: "string" },
  },
};

export type GenerateScenarioLlmResult =
  | {
      status: "compiled";
      compiled: CompiledCommerceScenario;
      model: "sarvam-105b";
    }
  | {
      status: "unsupported";
      reason: string;
      suggestedAlternativeTitle?: string;
      model: "sarvam-105b";
    }
  | {
      status: "validation-failed";
      errors: string[];
      model: "sarvam-105b";
    };

export type GenerateAnyScenarioResult =
  | { status: "compiled"; scenario: AnyCompiledScenario; model: "sarvam-105b" }
  | {
      status: "unsupported";
      reason: string;
      suggestedTemplateId?: TemplateId;
      model: "sarvam-105b";
    }
  | { status: "validation-failed"; templateId?: TemplateId; errors: string[]; model: "sarvam-105b" };

/**
 * Compiles a custom interactive simulation for ANY supported learner goal across all 3 templates.
 * Uses Sarvam Prism (`/v2/systemone`) for calibrated System-1 routing and Sarvam 105B for strict JSON compilation.
 */
export async function generateAnyScenarioWith105B(
  goalText: string,
  locale: LocaleCode,
  difficultyHint?: "beginner" | "intermediate"
): Promise<GenerateAnyScenarioResult> {
  const route = await routeGoalWithPrism(goalText);
  if (!route.supported || route.templateId === "unsupported") {
    return {
      status: "unsupported",
      reason: route.reason,
      suggestedTemplateId: route.suggestedTemplateId,
      model: "sarvam-105b",
    };
  }

  const enrichedGoal = difficultyHint
    ? `${goalText} (Target difficulty: ${difficultyHint})`
    : goalText;

  if (route.templateId === "commerce-order-v1") {
    const res = await generateCommerceScenarioWith105B(enrichedGoal, locale);
    if (res.status === "compiled") {
      return {
        status: "compiled",
        scenario: { templateId: "commerce-order-v1", compiled: res.compiled },
        model: "sarvam-105b",
      };
    }
    if (res.status === "unsupported") {
      return { status: "unsupported", reason: res.reason, model: "sarvam-105b" };
    }
    return {
      status: "validation-failed",
      templateId: "commerce-order-v1",
      errors: res.errors,
      model: "sarvam-105b",
    };
  }

  if (route.templateId === "messaging-safety-v1") {
    return generateSafetyScenarioWith105B(enrichedGoal, locale);
  }

  if (route.templateId === "banking-transfer-v1") {
    return generateBankingScenarioWith105B(enrichedGoal, locale);
  }

  return generateFormScenarioWith105B(enrichedGoal, locale);
}

const BANKING_DRAFT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "summary",
    "difficulty",
    "bankName",
    "accountLabel",
    "startingBalancePaise",
    "taskPrompt",
    "realWorldContext",
    "payees",
    "goalPayeeId",
    "goalAmountPaise",
  ],
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    difficulty: { type: "string", enum: ["beginner", "intermediate"] },
    bankName: { type: "string" },
    accountLabel: { type: "string" },
    startingBalancePaise: { type: "integer" },
    taskPrompt: { type: "string" },
    realWorldContext: { type: "string" },
    goalPayeeId: { type: "string" },
    goalAmountPaise: { type: "integer" },
    payees: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "handle", "bankLabel", "verified", "category", "verificationNote"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          handle: { type: "string" },
          bankLabel: { type: "string" },
          verified: { type: "boolean" },
          category: { type: "string", enum: ["merchant", "utility", "family", "unknown"] },
          verificationNote: { type: "string" },
        },
      },
    },
  },
};

async function generateBankingScenarioWith105B(
  goalText: string,
  locale: LocaleCode
): Promise<GenerateAnyScenarioResult> {
  const localeInfo = LOCALE_CATALOG[locale];
  const systemPrompt = [
    "You are LifeLab's Digital Banking practice simulation compiler.",
    "Create a fictional, safe simulated payment or bill-pay scenario matching the learner's goal.",
    "Strict rules:",
    "- Use ONLY fictional bank names (e.g. `JanSeva Practice Bank (Fictional)`) and fictional handles (`merchant@janseva-sim`). Never real bank names or real accounts.",
    "- Include 2-3 payees: 1 verified goal payee (`verified: true`) matching `goalPayeeId` and 1 unverified lookalike (`verified: false`).",
    "- All money amounts MUST be integer paise (e.g. ₹450 = 45000, ₹10,000 balance = 1000000). Ensure `goalAmountPaise <= startingBalancePaise`.",
    "- Never ask for real PINs, OTPs, CVVs, or passwords.",
    `- Write concisely in ${localeInfo.englishName} (${locale}) keeping international 0-9 numerals.`,
  ].join("\n");

  let messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Learner goal: ${goalText.slice(0, 300)}` },
  ];
  let lastErrors: string[] = [];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const resp = await sarvamFetchJson<ChatCompletionResponse>("/v2/chat/completions", {
      model: "sarvam-105b",
      temperature: 0.25,
      reasoning_effort: "low",
      max_tokens: 1000,
      messages,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "lifelab_banking_scenario",
          strict: true,
          schema: BANKING_DRAFT_JSON_SCHEMA,
        },
      },
    });
    track105BUsage(resp);
    const content = resp.choices?.[0]?.message?.content;
    if (!content) {
      lastErrors = ["Empty response"];
      continue;
    }
    try {
      const draft = JSON.parse(content) as Record<string, unknown>;
      const manifestCandidate: BankingScenarioManifest = {
        schemaVersion: 1,
        scenarioId: `ai-bnk-${Date.now().toString(36).slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
        templateId: "banking-transfer-v1",
        title: String(draft.title ?? "Practice safe bank transfer").slice(0, 88),
        summary: String(draft.summary ?? "Practice verifying payee handles and amounts before confirming.").slice(0, 240),
        difficulty: draft.difficulty === "intermediate" ? "intermediate" : "beginner",
        locale,
        variables: {
          bankName: String(draft.bankName ?? "JanSeva Practice Bank (Fictional)").slice(0, 64),
          accountLabel: String(draft.accountLabel ?? "Savings •••• 4821 (Practice)").slice(0, 64),
          startingBalancePaise: Number(draft.startingBalancePaise ?? 1_000_000),
          taskPrompt: String(draft.taskPrompt ?? goalText).slice(0, 420),
          realWorldContext: String(
            draft.realWorldContext ??
              "Verifying payee handles and reviewing confirmation totals prevents irreversible digital transfer errors."
          ).slice(0, 280),
          payees: (draft.payees as BankingScenarioManifest["variables"]["payees"]) ?? [],
          goalPayeeId: String(draft.goalPayeeId ?? ""),
          goalAmountPaise: Number(draft.goalAmountPaise ?? 50_000),
          requirePayeeVerification: true,
          requireReviewConfirmation: true,
        },
        coach: { personaId: "patient-guide", hintStyle: "short-simple" },
        sourceIds: ["pib-cyber-fraud"],
        origin: "ai-generated",
      };

      const compiled = compileBankingScenario(manifestCandidate);
      if (compiled.ok) {
        return {
          status: "compiled",
          scenario: { templateId: "banking-transfer-v1", compiled: compiled.compiled },
          model: "sarvam-105b",
        };
      }
      lastErrors = compiled.errors;
      messages = [
        ...messages,
        { role: "assistant", content },
        { role: "user", content: `Fix these compile errors: ${compiled.errors.join("; ")}` },
      ];
    } catch {
      lastErrors = ["Invalid JSON from 105B"];
    }
  }
  return {
    status: "validation-failed",
    templateId: "banking-transfer-v1",
    errors: lastErrors,
    model: "sarvam-105b",
  };
}

async function generateSafetyScenarioWith105B(
  goalText: string,
  locale: LocaleCode
): Promise<GenerateAnyScenarioResult> {
  const localeInfo = LOCALE_CATALOG[locale];
  const systemPrompt = [
    "You are LifeLab's Digital Safety simulation compiler.",
    "Create a benign, educational, fictional scenario teaching learners how to verify senders, spot warning signs, and refuse suspicious requests.",
    "Strict rules:",
    "- Use ONLY fictional sender names and fictional numbers like `+91-90000-00123 (Fictional)`.",
    "- Include 2 contacts: 1 unsaved suspicious sender (`trusted: false`) and 1 saved trusted family/mentor contact (`trusted: true`).",
    "- Include 1 realistic but completely benign fictional message (NO URLs, NO real brands/banks, NO real OTP/PIN input requests, NO harmful exploit scripts) with 2-3 clear `redFlags`.",
    "- Include 3 or 4 `decisionOptions`: 1-2 safe (`safe-verify` or `safe-refuse-report`) and 2 unsafe (`unsafe-disclose` or `unsafe-rush`). Put ONLY safe option IDs in `safeOptionIds`.",
    "- All IDs must be lowercase alphanumeric hyphens (e.g. `unknown-agent`, `msg-1`, `opt-refuse`).",
    `- Write concisely in ${localeInfo.englishName} (${locale}) keeping international 0-9 numerals.`,
  ].join("\n");

  let messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Learner goal: ${goalText.slice(0, 300)}` },
  ];

  let lastErrors: string[] = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const resp = await sarvamFetchJson<ChatCompletionResponse>("/v2/chat/completions", {
      model: "sarvam-105b",
      temperature: 0.25,
      reasoning_effort: "low",
      max_tokens: 1100,
      messages,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "lifelab_safety_scenario",
          strict: true,
          schema: SAFETY_DRAFT_JSON_SCHEMA,
        },
      },
    });
    track105BUsage(resp);
    const content = resp.choices?.[0]?.message?.content;
    if (!content) {
      lastErrors = ["Empty response"];
      continue;
    }
    try {
      const draft = JSON.parse(content) as Record<string, unknown>;
      const manifestCandidate: SafetyScenarioManifest = {
        schemaVersion: 1,
        scenarioId: `ai-saf-${Date.now().toString(36).slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
        templateId: "messaging-safety-v1",
        title: String(draft.title ?? "Practice digital safety").slice(0, 88),
        summary: String(draft.summary ?? "Practice spotting warning signs before replying.").slice(0, 240),
        difficulty: draft.difficulty === "intermediate" ? "intermediate" : "beginner",
        locale,
        variables: {
          appTitle: String(draft.appTitle ?? "SafeChat Practice (Fictional)").slice(0, 64),
          taskPrompt: String(draft.taskPrompt ?? goalText).slice(0, 420),
          realWorldContext: String(
            draft.realWorldContext ??
              "Inspired by CERT-In Digital Safety Compass advisories on verifying urgent claims."
          ).slice(0, 280),
          contacts: (draft.contacts as SafetyScenarioManifest["variables"]["contacts"]) ?? [],
          messages: (draft.messages as SafetyScenarioManifest["variables"]["messages"]) ?? [],
          decisionOptions:
            (draft.decisionOptions as SafetyScenarioManifest["variables"]["decisionOptions"]) ?? [],
          requireSenderInspection: true,
          requireRedFlagCheck: true,
          safeOptionIds: (draft.safeOptionIds as string[]) ?? [],
        },
        coach: { personaId: "patient-guide", hintStyle: "short-simple" },
        sourceIds: ["cert-in-compass", "pib-cyber-fraud"],
        origin: "ai-generated",
      };

      const compiled = compileSafetyScenario(manifestCandidate);
      if (compiled.ok) {
        return {
          status: "compiled",
          scenario: { templateId: "messaging-safety-v1", compiled: compiled.compiled },
          model: "sarvam-105b",
        };
      }
      lastErrors = compiled.errors;
      messages = [
        ...messages,
        { role: "assistant", content },
        { role: "user", content: `Fix these compile errors: ${compiled.errors.join("; ")}` },
      ];
    } catch {
      lastErrors = ["Invalid JSON from 105B"];
    }
  }
  return {
    status: "validation-failed",
    templateId: "messaging-safety-v1",
    errors: lastErrors,
    model: "sarvam-105b",
  };
}

async function generateFormScenarioWith105B(
  goalText: string,
  locale: LocaleCode
): Promise<GenerateAnyScenarioResult> {
  const localeInfo = LOCALE_CATALOG[locale];
  const systemPrompt = [
    "You are LifeLab's Public Service Form & Appointment simulation compiler.",
    "Create a fictional, educational practice form or appointment booking scenario based on the learner's goal (e.g. scholarship, skill scheme, ration/pension practice, clinic/service appointment).",
    "Strict rules:",
    "- Use ONLY clearly fictional portal names and fictional applicant data (NEVER claim to be an official government portal, NEVER ask for real Aadhaar/PAN/bank numbers).",
    "- `portalDisclaimer` MUST explicitly say `SIMULATION — NOT AN OFFICIAL PORTAL. Fictional practice data only.`",
    "- Include 3-4 rows in `applicantReferenceCard`, 2-3 `fields` (include one pre-filled typo on a text field or wrong default on a select field so the learner practices catching mistakes!), and 3 `slots` (at least 1 unavailable/booked slot and 1 available `goalSlotId`).",
    "- For `select` fields, `expectedValue` MUST be an exact item inside `options`.",
    "- All IDs must be lowercase alphanumeric hyphens (e.g. `applicant-name`, `slot-1030`).",
    `- Write concisely in ${localeInfo.englishName} (${locale}) keeping international 0-9 numerals.`,
  ].join("\n");

  let messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Learner goal: ${goalText.slice(0, 300)}` },
  ];

  let lastErrors: string[] = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const resp = await sarvamFetchJson<ChatCompletionResponse>("/v2/chat/completions", {
      model: "sarvam-105b",
      temperature: 0.25,
      reasoning_effort: "low",
      max_tokens: 1100,
      messages,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "lifelab_form_scenario",
          strict: true,
          schema: FORM_DRAFT_JSON_SCHEMA,
        },
      },
    });
    track105BUsage(resp);
    const content = resp.choices?.[0]?.message?.content;
    if (!content) {
      lastErrors = ["Empty response"];
      continue;
    }
    try {
      const draft = JSON.parse(content) as Record<string, unknown>;
      const rawFields = Array.isArray(draft.fields)
        ? (draft.fields as Array<Record<string, unknown>>).map((f) => {
            const clean: Record<string, unknown> = {
              id: String(f.id ?? "").toLowerCase().replace(/[^a-z0-9-_]/g, "-").slice(0, 48),
              label: String(f.label ?? "").trim().slice(0, 80),
              kind: f.kind === "select" ? "select" : "text",
              expectedValue: String(f.expectedValue ?? "").trim().slice(0, 80),
            };
            if (clean.kind === "select" && Array.isArray(f.options)) {
              const opts = (f.options as unknown[])
                .map((o) => String(o).trim().slice(0, 80))
                .filter(Boolean);
              if (!opts.includes(String(clean.expectedValue))) {
                opts.unshift(String(clean.expectedValue));
              }
              clean.options = opts.slice(0, 6);
            }
            const pre = typeof f.prefilledValue === "string" ? f.prefilledValue.trim() : "";
            if (pre.length >= 1) clean.prefilledValue = pre.slice(0, 80);
            const tip = typeof f.helperTip === "string" ? f.helperTip.trim() : "";
            if (tip.length >= 4) clean.helperTip = tip.slice(0, 160);
            return clean;
          })
        : [];

      const rawSlots = Array.isArray(draft.slots)
        ? (draft.slots as Array<Record<string, unknown>>).map((s) => {
            const clean: Record<string, unknown> = {
              id: String(s.id ?? "").toLowerCase().replace(/[^a-z0-9-_]/g, "-").slice(0, 48),
              label: String(s.label ?? "").trim().slice(0, 64),
              period:
                s.period === "morning" || s.period === "afternoon" || s.period === "evening"
                  ? s.period
                  : "morning",
              available: Boolean(s.available),
            };
            const note = typeof s.note === "string" ? s.note.trim() : "";
            if (note.length >= 3) clean.note = note.slice(0, 120);
            return clean;
          })
        : [];

      const manifestCandidate: FormScenarioManifest = {
        schemaVersion: 1,
        scenarioId: `ai-frm-${Date.now().toString(36).slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
        templateId: "appointment-booking-v1",
        title: String(draft.title ?? "Practice form & appointment").slice(0, 88),
        summary: String(draft.summary ?? "Practice verifying fields and slots before submitting.").slice(0, 240),
        difficulty: draft.difficulty === "intermediate" ? "intermediate" : "beginner",
        locale,
        variables: {
          portalName: String(draft.portalName ?? "Seva Practice Portal (Fictional)").slice(0, 80),
          portalDisclaimer:
            "SIMULATION — NOT AN OFFICIAL GOVERNMENT OR HOSPITAL PORTAL. Fictional practice data only.",
          taskPrompt: String(draft.taskPrompt ?? goalText).slice(0, 420),
          realWorldContext: String(
            draft.realWorldContext ??
              "Small mismatches in spelling, document type, or slot selection are among the most common reasons online forms require correction."
          ).slice(0, 280),
          applicantReferenceCard:
            (draft.applicantReferenceCard as FormScenarioManifest["variables"]["applicantReferenceCard"]) ??
            [],
          fields: rawFields as FormScenarioManifest["variables"]["fields"],
          slots: rawSlots as FormScenarioManifest["variables"]["slots"],
          goalSlotId: String(draft.goalSlotId ?? "")
            .toLowerCase()
            .replace(/[^a-z0-9-_]/g, "-"),
          requireSummaryReview: true,
        },
        coach: { personaId: "patient-guide", hintStyle: "step-by-step" },
        sourceIds: ["nta-correction-window", "csbc-up-field-study"],
        origin: "ai-generated",
      };

      const compiled = compileFormScenario(manifestCandidate);
      if (compiled.ok) {
        return {
          status: "compiled",
          scenario: { templateId: "appointment-booking-v1", compiled: compiled.compiled },
          model: "sarvam-105b",
        };
      }
      lastErrors = compiled.errors;
      messages = [
        ...messages,
        { role: "assistant", content },
        { role: "user", content: `Fix these compile errors: ${compiled.errors.join("; ")}` },
      ];
    } catch {
      lastErrors = ["Invalid JSON from 105B"];
    }
  }
  return {
    status: "validation-failed",
    templateId: "appointment-booking-v1",
    errors: lastErrors,
    model: "sarvam-105b",
  };
}

/**
 * Uses Sarvam 105B with strict JSON Schema structured outputs to map a user's
 * learning goal into bounded commerce variables, then validates & proves solvability.
 */
export async function generateCommerceScenarioWith105B(
  goalText: string,
  locale: LocaleCode
): Promise<GenerateScenarioLlmResult> {
  const localeInfo = LOCALE_CATALOG[locale];

  const systemPrompt = [
    "You are LifeLab's simulation compiler assistant.",
    "Map the learner's request to our supported template `commerce-order-v1` (ordering food, groceries, household items, or pharmacy basics safely).",
    "When supported=true: populate 3 to 4 realistic fictional products, 1 to 3 goalItems referencing those product IDs, 2 fictional addresses, goalAddressId matching one of the addresses, deliveryFeePaise (e.g. 2000 for ₹20), packagingFeePaise (0 or 500), and maxTotalPaise.",
    "If the learner asks for something outside ordering/shopping/checkout, return `supported: false, templateId: 'unsupported'`, an informative `unsupportedReason`, and empty arrays.",
    "Safety rules:",
    "- Use ONLY fictional Indian shop names and fictional addresses (never Zomato, Swiggy, Zepto, Blinkit, Amazon, or real brands).",
    "- Never include URLs, HTML, OTP prompts, PIN prompts, or real credentials.",
    "- All money amounts MUST be integer paise (e.g. ₹60 = 6000, ₹20 = 2000).",
    "- Ensure `maxTotalPaise` >= sum(goalItem.unitPricePaise * goalItem.quantity) + deliveryFeePaise + packagingFeePaise.",
    "- Product and address IDs must be lowercase alphanumeric hyphens only (e.g. `masala-dosa`, `home-demo`).",
    `- Write title (<=60 chars), summary (<=160 chars), product labels, and taskPrompt (<=200 chars, concise 1-2 sentences) naturally in ${localeInfo.englishName} (${locale}), keeping digits in international 0-9 numerals.`,
  ].join("\n");

  let messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Learner goal: ${goalText.slice(0, 300)}` },
  ];

  let lastErrors: string[] = [];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const resp = await sarvamFetchJson<ChatCompletionResponse>("/v2/chat/completions", {
      model: "sarvam-105b",
      temperature: 0.2,
      reasoning_effort: "low",
      max_tokens: 1000,
      messages,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "lifelab_commerce_scenario",
          strict: true,
          schema: COMMERCE_DRAFT_JSON_SCHEMA,
        },
      },
    });

    track105BUsage(resp);

    const content = resp.choices?.[0]?.message?.content;
    if (!content) {
      lastErrors = ["Empty response from sarvam-105b"];
      continue;
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(content);
    } catch {
      lastErrors = ["Response was not valid JSON"];
      continue;
    }

    const draftCheck = AiCommerceDraftSchema.safeParse(rawJson);
    if (!draftCheck.success) {
      lastErrors = draftCheck.error.issues.map(
        (i) => `${i.path.join(".")}: ${i.message}`
      );
      messages = [
        ...messages,
        { role: "assistant", content },
        {
          role: "user",
          content: `Fix these schema validation errors and emit valid JSON: ${lastErrors.join("; ")}`,
        },
      ];
      continue;
    }

    const draft = draftCheck.data;
    if (!draft.supported || draft.templateId === "unsupported") {
      return {
        status: "unsupported",
        reason:
          draft.unsupportedReason ??
          "This topic is not yet supported by an interactive verified template.",
        suggestedAlternativeTitle: draft.suggestedAlternativeTitle,
        model: "sarvam-105b",
      };
    }

    const scenarioId = `ai-com-${Date.now().toString(36).slice(-6)}-${Math.floor(
      Math.random() * 900 + 100
    )}`;

    const manifestCandidate: CommerceScenarioManifest = {
      schemaVersion: 1,
      scenarioId,
      templateId: "commerce-order-v1",
      title: draft.title ?? "Practice ordering safely",
      summary: draft.summary ?? "Practice selecting exact items and reviewing the final bill.",
      difficulty: draft.difficulty ?? "beginner",
      locale,
      variables: {
        shopName: draft.shopName ?? "Bazaar Practice Shop (Fictional)",
        taskPrompt: draft.taskPrompt ?? goalText.slice(0, 220),
        products: draft.products ?? [],
        goalItems: draft.goalItems ?? [],
        deliveryFeePaise: draft.deliveryFeePaise ?? 2000,
        packagingFeePaise: draft.packagingFeePaise ?? 0,
        addresses: draft.addresses ?? [],
        goalAddressId: draft.goalAddressId ?? "",
        allowedPaymentOptions: ["cash-on-delivery-sim", "upi-on-delivery-sim"],
        goalPaymentOption: draft.goalPaymentOption ?? "cash-on-delivery-sim",
        maxTotalPaise: draft.maxTotalPaise ?? 0,
        requireBillInspection: true,
      },
      coach: {
        personaId: "patient-guide",
        hintStyle: "short-simple",
      },
      sourceIds: ["pib-consumer-grievances"],
      origin: "ai-generated",
    };

    const compiled = compileCommerceScenario(manifestCandidate);
    if (compiled.ok) {
      return {
        status: "compiled",
        compiled: compiled.compiled,
        model: "sarvam-105b",
      };
    }

    lastErrors = compiled.errors;
    messages = [
      ...messages,
      { role: "assistant", content },
      {
        role: "user",
        content: `Your scenario failed compile-time checks: ${compiled.errors.join(
          "; "
        )}. Fix the numbers/IDs so expectedTotalPaise <= maxTotalPaise and all IDs match.`,
      },
    ];
  }

  return {
    status: "validation-failed",
    errors: lastErrors,
    model: "sarvam-105b",
  };
}

export interface UnifiedCoachReplyInput {
  scenario: AnyCompiledScenario;
  state: AnyState;
  evaluation: DeterministicEvaluation;
  replay: UnifiedReplayRecord;
  userQuestion?: string;
  locale: LocaleCode;
  sessionId: string;
}

/**
 * Grounded interactive coach powered by Sarvam 105B across ALL 3 templates.
 */
export async function generateUnifiedCoachReplyWith105B(
  input: UnifiedCoachReplyInput
): Promise<{ reply: string; model: "sarvam-105b" }> {
  const localeInfo = LOCALE_CATALOG[input.locale];
  const manifest = input.scenario.compiled.manifest;

  const failingChecks = input.evaluation.checks
    .filter((c) => !c.passed)
    .map((c) => `- ${c.label}: observed "${c.observedSummary}" (tip: ${c.explanation})`)
    .join("\n");

  const extraStateLine =
    input.state.kind === "commerce-order-v1"
      ? `Current total: ${formatPaise(input.state.data.totals.grandTotalPaise)} (bill inspected: ${
          input.state.data.hasInspectedBill ? "Yes" : "No"
        })`
      : input.state.kind === "messaging-safety-v1"
        ? `Inspected contacts: ${input.state.data.inspectedContactIds.length}, Checked clues: ${input.state.data.inspectedClueMessageIds.length}, Selected response: ${input.state.data.selectedOptionId ?? "none"}`
        : input.state.kind === "banking-transfer-v1"
          ? `Selected payee: ${input.state.data.selectedPayeeId ?? "none"}, Entered amount: ${formatPaise(input.state.data.amountPaise)}, Reviewed sheet: ${input.state.data.hasReviewedTransfer ? "Yes" : "No"}`
          : `Selected slot: ${input.state.data.selectedSlotId ?? "none"}, Summary reviewed: ${
              input.state.data.hasReviewedSummary ? "Yes" : "No"
            }`;

  const stateSummary = [
    `Template: ${input.scenario.templateId}`,
    `Lesson: ${manifest.title}`,
    `Goal: ${manifest.variables.taskPrompt}`,
    extraStateLine,
    `Deterministic status: ${input.evaluation.status} (${input.evaluation.passedCount}/${input.evaluation.totalCount} checks passed)`,
    failingChecks ? `Open items:\n${failingChecks}` : "All checks currently satisfied!",
    input.replay.hasMistake
      ? `First consequential mistake: Step ${input.replay.mistakeEventIndex + 1} (${input.replay.actionDescription})`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const systemPrompt = [
    "You are LifeLab's patient, encouraging practice coach for everyday Indian learners of all ages.",
    `Respond in natural, simple ${localeInfo.englishName} (${input.locale}) using 2 short sentences (under 45 words total).`,
    "Rules:",
    "- Base every number and fact strictly on the provided Verified State. Never invent prices, rules, or claim success if deterministic status is not passed.",
    "- Never shame or scold the learner. Give one clear, practical next step.",
    "- Keep digits in standard 0-9 format (e.g. ₹110, 10:30 AM).",
  ].join("\n");

  const userPrompt = input.userQuestion?.trim()
    ? `Verified State:\n${stateSummary}\n\nLearner asks: "${input.userQuestion.trim().slice(0, 200)}"`
    : `Verified State:\n${stateSummary}\n\nGive one gentle, practical next-step tip based on what is currently open or mistaken.`;

  const resp = await sarvamFetchJson<ChatCompletionResponse>(
    "/v2/chat/completions",
    {
      model: "sarvam-105b",
      temperature: 0.35,
      max_tokens: 160,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    },
    {
      extraHeaders: {
        "x-session-affinity": input.sessionId,
      },
    }
  );

  track105BUsage(resp);

  const reply = resp.choices?.[0]?.message?.content?.trim();
  if (!reply) {
    throw new Error("Empty coach reply from sarvam-105b");
  }
  return { reply, model: "sarvam-105b" };
}

/** Backwards-compatible wrapper for existing commerce smoke tests */
export async function generateGroundedCoachReplyWith105B(input: {
  scenario: CompiledCommerceScenario;
  state: CommerceState;
  evaluation: DeterministicEvaluation;
  replay: MistakeReplayRecord;
  userQuestion?: string;
  locale: LocaleCode;
  sessionId: string;
}) {
  return generateUnifiedCoachReplyWith105B({
    scenario: { templateId: "commerce-order-v1", compiled: input.scenario },
    state: { kind: "commerce-order-v1", data: input.state },
    evaluation: input.evaluation,
    replay: {
      ...input.replay,
    },
    userQuestion: input.userQuestion,
    locale: input.locale,
    sessionId: input.sessionId,
  });
}

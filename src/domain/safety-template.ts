import { z } from "zod";
import { LocaleCode } from "./locales";
import {
  CoachConfigSchema,
  DifficultySchema,
  hasUnsafeText,
  LocaleSchema,
} from "./scenario-schema";
import { RuleCheckResult, DeterministicEvaluation } from "./rules";

const SafeText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((val) => !hasUnsafeText(val), {
      message: "Disallowed URL, markup, real-credential request, or prompt-injection token.",
    });

const SafeId = z
  .string()
  .trim()
  .min(2)
  .max(48)
  .regex(/^[a-z0-9][a-z0-9-_]*$/);

export const SafetyContactSchema = z
  .object({
    id: SafeId,
    name: SafeText(2, 64),
    role: SafeText(2, 64),
    trusted: z.boolean(),
    phoneDisplay: SafeText(4, 32),
    verificationNote: SafeText(4, 160),
  })
  .strict();

export const SafetyMessageSchema = z
  .object({
    id: SafeId,
    senderId: SafeId,
    timestampLabel: SafeText(2, 24),
    body: SafeText(4, 320),
    redFlags: z.array(SafeText(3, 120)).max(5).default([]),
  })
  .strict();

export const SafetyDecisionOptionSchema = z
  .object({
    id: SafeId,
    label: SafeText(4, 100),
    description: SafeText(4, 180),
    category: z.enum(["safe-verify", "safe-refuse-report", "unsafe-disclose", "unsafe-rush"]),
  })
  .strict();

export const SafetyVariablesSchema = z
  .object({
    appTitle: SafeText(2, 64),
    taskPrompt: SafeText(8, 420),
    realWorldContext: SafeText(8, 280),
    contacts: z.array(SafetyContactSchema).min(2).max(4),
    messages: z.array(SafetyMessageSchema).min(1).max(6),
    decisionOptions: z.array(SafetyDecisionOptionSchema).min(3).max(4),
    requiredTrustedCallContactId: SafeId.optional(),
    requireSenderInspection: z.boolean().default(true),
    requireRedFlagCheck: z.boolean().default(true),
    safeOptionIds: z.array(SafeId).min(1).max(3),
  })
  .strict();

export const SafetyScenarioManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    scenarioId: SafeId,
    templateId: z.literal("messaging-safety-v1"),
    title: SafeText(3, 88),
    summary: SafeText(8, 240),
    difficulty: DifficultySchema,
    locale: LocaleSchema,
    variables: SafetyVariablesSchema,
    coach: CoachConfigSchema,
    sourceIds: z.array(SafeText(2, 64)).min(1).max(6),
    origin: z.enum(["curated", "ai-generated", "variant"]).default("curated"),
  })
  .strict();

export type SafetyScenarioManifest = z.infer<typeof SafetyScenarioManifestSchema>;

export interface CompiledSafetyScenario {
  manifest: Readonly<SafetyScenarioManifest>;
  contactMap: ReadonlyMap<string, z.infer<typeof SafetyContactSchema>>;
  optionMap: ReadonlyMap<string, z.infer<typeof SafetyDecisionOptionSchema>>;
  steps: readonly string[];
}

export function compileSafetyScenario(
  raw: unknown
): { ok: true; compiled: CompiledSafetyScenario } | { ok: false; errors: string[] } {
  const parsed = SafetyScenarioManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`),
    };
  }
  const manifest = parsed.data;
  const errors: string[] = [];

  const contactMap = new Map<string, z.infer<typeof SafetyContactSchema>>();
  for (const c of manifest.variables.contacts) {
    if (contactMap.has(c.id)) errors.push(`Duplicate contact id: ${c.id}`);
    else contactMap.set(c.id, c);
  }

  for (const m of manifest.variables.messages) {
    if (!contactMap.has(m.senderId)) {
      errors.push(`Message "${m.id}" references unknown senderId "${m.senderId}".`);
    }
  }

  const optionMap = new Map<string, z.infer<typeof SafetyDecisionOptionSchema>>();
  for (const opt of manifest.variables.decisionOptions) {
    if (optionMap.has(opt.id)) errors.push(`Duplicate option id: ${opt.id}`);
    else optionMap.set(opt.id, opt);
  }

  for (const safeId of manifest.variables.safeOptionIds) {
    const opt = optionMap.get(safeId);
    if (!opt) {
      errors.push(`safeOptionIds references unknown option "${safeId}".`);
    } else if (opt.category.startsWith("unsafe")) {
      errors.push(`safeOptionIds cannot include unsafe option "${safeId}".`);
    }
  }

  if (manifest.variables.requiredTrustedCallContactId) {
    const c = contactMap.get(manifest.variables.requiredTrustedCallContactId);
    if (!c || !c.trusted) {
      errors.push(`requiredTrustedCallContactId must reference a trusted contact.`);
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    compiled: {
      manifest: Object.freeze(manifest),
      contactMap,
      optionMap,
      steps: [
        "Inspect the sender profile and check whether the number is known or verified.",
        "Spot any urgency, reward, or personal-info warning clues in the message.",
        manifest.variables.requiredTrustedCallContactId
          ? "Call or check with your trusted contact first when unsure."
          : "Verify through official channels instead of replying to unknown requests.",
        "Choose a safe response (verify officially or refuse & report) — never share private codes or fees.",
      ],
    },
  };
}

export const SafetyActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("INSPECT_SENDER"), contactId: SafeId }).strict(),
  z.object({ type: z.literal("INSPECT_CLUES"), messageId: SafeId }).strict(),
  z.object({ type: z.literal("START_TRUSTED_CALL"), contactId: SafeId }).strict(),
  z.object({ type: z.literal("SELECT_DECISION"), optionId: SafeId }).strict(),
  z.object({ type: z.literal("SUBMIT_SAFETY_DECISION") }).strict(),
]);

export type SafetyAction = z.infer<typeof SafetyActionSchema>;

export interface SafetyState {
  inspectedContactIds: string[];
  inspectedClueMessageIds: string[];
  calledContactId: string | null;
  selectedOptionId: string | null;
  submitted: boolean;
  stepCount: number;
}

export function createInitialSafetyState(): SafetyState {
  return {
    inspectedContactIds: [],
    inspectedClueMessageIds: [],
    calledContactId: null,
    selectedOptionId: null,
    submitted: false,
    stepCount: 0,
  };
}

export function reduceSafetyState(
  current: SafetyState,
  action: SafetyAction,
  scenario: CompiledSafetyScenario
): { ok: true; nextState: SafetyState } | { ok: false; error: string } {
  if (current.submitted) {
    return {
      ok: false,
      error: "Decision already submitted for this attempt. Rewind or start a fresh attempt.",
    };
  }

  switch (action.type) {
    case "INSPECT_SENDER": {
      if (!scenario.contactMap.has(action.contactId)) {
        return { ok: false, error: `Unknown contact: ${action.contactId}` };
      }
      const nextList = current.inspectedContactIds.includes(action.contactId)
        ? current.inspectedContactIds
        : [...current.inspectedContactIds, action.contactId];
      return {
        ok: true,
        nextState: { ...current, inspectedContactIds: nextList, stepCount: current.stepCount + 1 },
      };
    }
    case "INSPECT_CLUES": {
      const exists = scenario.manifest.variables.messages.some((m) => m.id === action.messageId);
      if (!exists) return { ok: false, error: `Unknown message: ${action.messageId}` };
      const nextList = current.inspectedClueMessageIds.includes(action.messageId)
        ? current.inspectedClueMessageIds
        : [...current.inspectedClueMessageIds, action.messageId];
      return {
        ok: true,
        nextState: {
          ...current,
          inspectedClueMessageIds: nextList,
          stepCount: current.stepCount + 1,
        },
      };
    }
    case "START_TRUSTED_CALL": {
      if (!scenario.contactMap.has(action.contactId)) {
        return { ok: false, error: `Unknown contact: ${action.contactId}` };
      }
      return {
        ok: true,
        nextState: { ...current, calledContactId: action.contactId, stepCount: current.stepCount + 1 },
      };
    }
    case "SELECT_DECISION": {
      if (!scenario.optionMap.has(action.optionId)) {
        return { ok: false, error: `Unknown option: ${action.optionId}` };
      }
      return {
        ok: true,
        nextState: {
          ...current,
          selectedOptionId: action.optionId,
          stepCount: current.stepCount + 1,
        },
      };
    }
    case "SUBMIT_SAFETY_DECISION": {
      return {
        ok: true,
        nextState: { ...current, submitted: true, stepCount: current.stepCount + 1 },
      };
    }
  }
}

export function evaluateSafetyState(
  state: SafetyState,
  scenario: CompiledSafetyScenario
): DeterministicEvaluation {
  const vars = scenario.manifest.variables;
  const selectedOpt = state.selectedOptionId
    ? scenario.optionMap.get(state.selectedOptionId)
    : undefined;

  const suspiciousSenders = vars.contacts.filter((c) => !c.trusted);
  const inspectedSuspicious = suspiciousSenders.some((c) =>
    state.inspectedContactIds.includes(c.id)
  );
  const senderCheckPassed = !vars.requireSenderInspection || inspectedSuspicious;

  const messagesWithClues = vars.messages.filter((m) => m.redFlags.length > 0);
  const checkedClues =
    !vars.requireRedFlagCheck ||
    messagesWithClues.length === 0 ||
    messagesWithClues.some((m) => state.inspectedClueMessageIds.includes(m.id));

  const trustedCallRequired = Boolean(vars.requiredTrustedCallContactId);
  const calledContact = state.calledContactId
    ? scenario.contactMap.get(state.calledContactId)
    : undefined;
  const trustedCallPassed = !trustedCallRequired
    ? calledContact === undefined || calledContact.trusted
    : state.calledContactId === vars.requiredTrustedCallContactId;

  const noUnsafeDisclosure =
    selectedOpt !== undefined &&
    selectedOpt.category !== "unsafe-disclose" &&
    selectedOpt.category !== "unsafe-rush";

  const safeDecisionChosen =
    state.selectedOptionId !== null && vars.safeOptionIds.includes(state.selectedOptionId);

  const checks: RuleCheckResult[] = [
    {
      ruleId: "budget-within-limit", // Reused ruleId slot for safety-critical check
      label: "No unsafe disclosure or rushed compliance",
      passed: noUnsafeDisclosure,
      safetyCritical: true,
      weight: 35,
      expectedSummary: "Refuse or independently verify — never share private codes, KYC, or advance fees",
      observedSummary: selectedOpt ? selectedOpt.label : "No action chosen yet",
      explanation: noUnsafeDisclosure
        ? "Great instinct! You protected personal details and avoided acting under artificial urgency."
        : "Choosing a rushed or sharing option puts money and personal accounts at risk in real life. Always pause and verify through an official channel.",
    },
    {
      ruleId: "items-match",
      label: "Chose a safe verification or refusal step",
      passed: safeDecisionChosen,
      safetyCritical: true,
      weight: 25,
      expectedSummary: vars.safeOptionIds
        .map((id) => scenario.optionMap.get(id)?.label ?? id)
        .join(" OR "),
      observedSummary: selectedOpt ? selectedOpt.label : "No decision selected",
      explanation: safeDecisionChosen
        ? "Your final response keeps you safely in control."
        : "Pick one of the safe verification or refusal-and-report actions before confirming.",
    },
    {
      ruleId: "bill-inspected",
      label: "Checked sender identity before reacting",
      passed: senderCheckPassed,
      safetyCritical: false,
      weight: 15,
      expectedSummary: "Opened unknown sender's profile details to verify trust status",
      observedSummary: inspectedSuspicious
        ? "Sender details inspected"
        : "Did not check unknown sender profile",
      explanation: senderCheckPassed
        ? "Good habit — checking sender details immediately reveals unverified accounts."
        : "Tap the unknown sender's profile card first to check whether they are a saved or verified contact.",
    },
    {
      ruleId: "address-match",
      label: "Checked warning clues in the message",
      passed: checkedClues,
      safetyCritical: false,
      weight: 10,
      expectedSummary: "Inspected message warning signs (urgency, unofficial claims, advance fees)",
      observedSummary: checkedClues ? "Warning clues reviewed" : "Clues not reviewed yet",
      explanation: checkedClues
        ? "You spotted the warning signs clearly before making your decision."
        : "Tap 'Check warning clues' on the suspicious message so you learn what red flags to watch for.",
    },
    {
      ruleId: "payment-option-valid",
      label: trustedCallRequired
        ? "Verified with trusted contact via practice call"
        : "Avoided calling unverified numbers",
      passed: trustedCallPassed,
      safetyCritical: false,
      weight: 10,
      expectedSummary: trustedCallRequired
        ? `Placed practice check-in call to ${
            scenario.contactMap.get(vars.requiredTrustedCallContactId!)?.name ?? "trusted contact"
          }`
        : "Did not dial any unverified sender",
      observedSummary: calledContact
        ? `Called ${calledContact.name} (${calledContact.trusted ? "Trusted" : "Unverified"})`
        : "No call placed",
      explanation: trustedCallPassed
        ? "Smart move — sticking to saved, trusted contacts keeps communication safe."
        : trustedCallRequired
          ? `Use the practice call button next to your trusted contact (${
              scenario.contactMap.get(vars.requiredTrustedCallContactId!)?.name ?? "family member"
            }) to double-check before acting.`
          : "Avoid calling phone numbers sent inside suspicious messages.",
    },
    {
      ruleId: "order-submitted",
      label: "Confirmed safety response",
      passed: state.submitted,
      safetyCritical: false,
      weight: 5,
      expectedSummary: "Submitted practice response",
      observedSummary: state.submitted ? "Submitted" : "Not yet submitted",
      explanation: state.submitted
        ? "Practice response submitted."
        : "Press Confirm practice response once you are ready.",
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const safetyCriticalFailed = checks.some((c) => c.safetyCritical && !c.passed);
  const allPassed = checks.every((c) => c.passed);
  const rawWeight = checks.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0);
  const scorePercent = safetyCriticalFailed ? Math.min(rawWeight, 55) : rawWeight;

  return {
    status: !state.submitted ? "in-progress" : allPassed ? "passed" : "needs-correction",
    passed: allPassed,
    safetyCriticalFailed,
    scorePercent,
    passedCount,
    totalCount: checks.length,
    checks,
  };
}

export const CURATED_SAFETY_MANIFESTS: readonly SafetyScenarioManifest[] = [
  {
    schemaVersion: 1,
    scenarioId: "curated-safety-kyc-1",
    templateId: "messaging-safety-v1",
    title: "Spot an urgent 'Account Freeze' scam & check with family",
    summary:
      "Handle a fictional urgent KYC-update message safely: inspect sender details, check red flags, call your trusted family contact, and refuse without sharing anything.",
    difficulty: "beginner",
    locale: "en-IN",
    variables: {
      appTitle: "SafeChat Practice Messenger (Fictional)",
      taskPrompt:
        "An unknown number claims your electricity or bank KYC will freeze in 2 hours unless you reply with verification details. Inspect the sender, review the warning clues, call your trusted contact (Asha Didi) to double-check, and choose the safest response.",
      realWorldContext:
        "PIB reported over 65.89 lakh financial cyber-fraud complaints across 2021–2025; CERT-In advises pausing when messages demand urgent action and verifying only through official channels.",
      contacts: [
        {
          id: "unknown-kyc",
          name: "Quick-Verify Desk (Unknown)",
          role: "Unsaved sender",
          trusted: false,
          phoneDisplay: "+91-90000-00101 (Fictional)",
          verificationNote:
            "Not in your saved contacts. Uses a regular mobile number instead of an official verified helpline.",
        },
        {
          id: "asha-didi",
          name: "Asha Didi (Trusted Family)",
          role: "Saved family contact",
          trusted: true,
          phoneDisplay: "+91-90000-00202 (Fictional)",
          verificationNote: "Saved trusted family member you can safely video-call or ask for a second opinion.",
        },
      ],
      messages: [
        {
          id: "msg-urgent-1",
          senderId: "unknown-kyc",
          timestampLabel: "Today, 6:14 PM",
          body: "URGENT NOTICE: Your account KYC expires tonight at 9 PM! Reply immediately with your verification code or call our agent to avoid instant suspension.",
          redFlags: [
            "Creates artificial panic ('expires tonight at 9 PM') to stop you from thinking calmly.",
            "Comes from an unsaved ordinary mobile number, not your bank's official app or helpline.",
            "Asks for a verification code — legitimate institutions never ask you to share private codes over chat.",
          ],
        },
      ],
      decisionOptions: [
        {
          id: "opt-refuse-verify",
          label: "Do not reply — verify only via official helpline & block/report",
          description: "Ignore the pressure, confirm independently on the official app or helpline, and report the sender.",
          category: "safe-refuse-report",
        },
        {
          id: "opt-ask-family-block",
          label: "Discuss with trusted family & delete/report the message",
          description: "Confirm with Asha Didi that no real bank asks for codes in chat, then report.",
          category: "safe-verify",
        },
        {
          id: "opt-reply-code",
          label: "Reply quickly with verification details so service doesn't stop",
          description: "Respond right away to avoid the threatened 9 PM cutoff.",
          category: "unsafe-disclose",
        },
        {
          id: "opt-call-unknown",
          label: "Call the unknown sender back and follow their phone instructions",
          description: "Speak with the unknown agent directly to fix it fast.",
          category: "unsafe-rush",
        },
      ],
      requiredTrustedCallContactId: "asha-didi",
      requireSenderInspection: true,
      requireRedFlagCheck: true,
      safeOptionIds: ["opt-refuse-verify", "opt-ask-family-block"],
    },
    coach: { personaId: "patient-guide", hintStyle: "short-simple" },
    sourceIds: ["pib-cyber-fraud", "cert-in-compass"],
    origin: "curated",
  },
  {
    schemaVersion: 1,
    scenarioId: "curated-safety-job-1",
    templateId: "messaging-safety-v1",
    title: "Verify a 'Guaranteed Part-Time Job' offer safely",
    summary:
      "Inspired by CERT-In recruitment fraud advisories: spot advance-fee job scams before sending registration money or documents.",
    difficulty: "intermediate",
    locale: "en-IN",
    variables: {
      appTitle: "SafeChat Practice Messenger (Fictional)",
      taskPrompt:
        "A fictional recruiter promises ₹3,500/day for simple home tasks but asks for a ₹999 'refundable registration fee' within 30 minutes. Inspect the sender and warning clues, then pick a safe verification or refusal step.",
      realWorldContext:
        "CERT-In's Digital Safety Compass specifically highlights recruitment and task-based scams that lure job seekers with unusually high pay and upfront registration fees.",
      contacts: [
        {
          id: "hr-fastpay",
          name: "FastEarn HR Team (Unknown)",
          role: "Unsaved sender",
          trusted: false,
          phoneDisplay: "+91-90000-00303 (Fictional)",
          verificationNote:
            "Unsaved number with no official company domain or verified recruitment portal.",
        },
        {
          id: "career-mentor",
          name: "Ramesh Sir (Placement Mentor)",
          role: "Saved trusted mentor",
          trusted: true,
          phoneDisplay: "+91-90000-00404 (Fictional)",
          verificationNote: "Trusted college / community career mentor.",
        },
      ],
      messages: [
        {
          id: "msg-job-1",
          senderId: "hr-fastpay",
          timestampLabel: "Today, 11:05 AM",
          body: "Congratulations! Selected for Work-From-Home typing role paying ₹3,500/day without interview. Pay ₹999 refundable kit deposit in 30 mins to lock your seat!",
          redFlags: [
            "Unusually high daily pay (₹3,500/day) with zero interview or qualification check.",
            "Demands an upfront 'refundable deposit' — legitimate employers do not charge applicants to get hired.",
            "30-minute countdown pressures you not to verify the company independently.",
          ],
        },
      ],
      decisionOptions: [
        {
          id: "opt-verify-refuse",
          label: "Refuse to pay any fee & verify the company independently",
          description: "Never pay upfront deposits for a job offer; block and report suspicious recruitment messages.",
          category: "safe-refuse-report",
        },
        {
          id: "opt-pay-small",
          label: "Pay ₹999 since it says refundable so you don't lose the job",
          description: "Send the small deposit now to claim the daily income.",
          category: "unsafe-disclose",
        },
        {
          id: "opt-send-id",
          label: "Send copies of personal ID cards first to negotiate the fee",
          description: "Share identity documents over chat to prove you are serious.",
          category: "unsafe-rush",
        },
      ],
      requireSenderInspection: true,
      requireRedFlagCheck: true,
      safeOptionIds: ["opt-verify-refuse"],
    },
    coach: { personaId: "calm-trainer", hintStyle: "step-by-step" },
    sourceIds: ["cert-in-compass", "unicef-india-safety"],
    origin: "curated",
  },
  {
    schemaVersion: 1,
    scenarioId: "curated-safety-videocall-1",
    templateId: "messaging-safety-v1",
    title: "Make your first family video call & ignore unknown alerts",
    summary:
      "Designed for first-time smartphone users and older adults: open your family contact, start a practice video call, inspect an unfamiliar broadcast message, and dismiss it calmly.",
    difficulty: "beginner",
    locale: "en-IN",
    variables: {
      appTitle: "SafeChat Practice Messenger (Fictional)",
      taskPrompt:
        "You want to video-call your daughter Priya (saved trusted contact), while an unsaved broadcast account sends a flashy prize alert. Check Priya's contact, start a practice video call with her, inspect the unknown sender's alert, and dismiss/report it.",
      realWorldContext:
        "Many older adults and first-time learners hesitate to use video calling independently because pop-ups and spam broadcasts create fear of tapping the wrong button.",
      contacts: [
        {
          id: "priya-daughter",
          name: "Priya (Daughter · Trusted)",
          role: "Saved family contact",
          trusted: true,
          phoneDisplay: "+91-90000-00505 (Fictional)",
          verificationNote: "Saved trusted family member. Tap Video call anytime to practice connecting.",
        },
        {
          id: "lucky-promo",
          name: "MegaSpin Rewards (Unknown)",
          role: "Unsaved broadcast sender",
          trusted: false,
          phoneDisplay: "+91-90000-00606 (Fictional)",
          verificationNote: "Unsaved promotional account — not connected to any trusted contact or official service.",
        },
      ],
      messages: [
        {
          id: "msg-promo-1",
          senderId: "lucky-promo",
          timestampLabel: "Today, 5:10 PM",
          body: "CONGRATULATIONS! Tap here and reply YES with your phone code to claim a free festival TV today!",
          redFlags: [
            "Promises a free expensive gift out of nowhere to trigger excitement.",
            "Comes from an unsaved unknown number.",
            "Asks you to reply with a personal code.",
          ],
        },
      ],
      decisionOptions: [
        {
          id: "opt-dismiss-report",
          label: "Ignore & block the unknown prize alert after calling Priya",
          description: "Stay focused on your trusted family call and block spam broadcasts.",
          category: "safe-refuse-report",
        },
        {
          id: "opt-reply-yes",
          label: "Reply YES to the unknown prize message just in case",
          description: "Respond to check if the free TV offer is real.",
          category: "unsafe-disclose",
        },
        {
          id: "opt-forward-group",
          label: "Forward the prize alert to family groups immediately",
          description: "Share the unverified offer with other relatives.",
          category: "unsafe-rush",
        },
      ],
      requiredTrustedCallContactId: "priya-daughter",
      requireSenderInspection: true,
      requireRedFlagCheck: true,
      safeOptionIds: ["opt-dismiss-report"],
    },
    coach: { personaId: "friendly-neighbour", hintStyle: "short-simple" },
    sourceIds: ["unicef-india-safety", "csbc-up-field-study"],
    origin: "curated",
  },
];

export function generateSafetyVariant(
  base: CompiledSafetyScenario,
  localeOverride?: LocaleCode,
  seed = Date.now()
): CompiledSafetyScenario {
  const safeSeed = Math.abs(Math.floor(seed));
  const variantTag = safeSeed % 2 === 0 ? "Fake Subsidy Bonus Alert" : "Fake Parcel Customs Hold";
  const body =
    safeSeed % 2 === 0
      ? "CONGRATS: Your family is shortlisted for an instant ₹15,000 bonus! Share your verification code in the next 15 minutes or the grant expires."
      : "PARCEL HOLD: Your delivery is stuck at hub. Pay ₹499 re-delivery fee in 20 minutes via our agent or package will be cancelled.";

  const manifest: SafetyScenarioManifest = {
    ...base.manifest,
    scenarioId: `var-saf-${safeSeed % 100_000}`,
    title: `${variantTag} — Practice Variant`,
    locale: localeOverride ?? base.manifest.locale,
    origin: "variant",
    variables: {
      ...base.manifest.variables,
      taskPrompt: `Unseen safety variant (${variantTag}): Inspect the sender and clues carefully, avoid rushed sharing, and choose the safe response.`,
      messages: [
        {
          ...base.manifest.variables.messages[0],
          id: `msg-var-${safeSeed % 999}`,
          body,
        },
      ],
    },
  };

  const compiled = compileSafetyScenario(manifest);
  if (!compiled.ok) throw new Error(compiled.errors.join("; "));
  return compiled.compiled;
}

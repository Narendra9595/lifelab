import { z } from "zod";
import { formatPaise, LocaleCode } from "./locales";
import {
  CoachConfigSchema,
  DifficultySchema,
  hasUnsafeText,
  LocaleSchema,
} from "./scenario-schema";
import { DeterministicEvaluation, RuleCheckResult } from "./rules";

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

export const BankPayeeSchema = z
  .object({
    id: SafeId,
    name: SafeText(2, 64),
    handle: SafeText(3, 64),
    bankLabel: SafeText(2, 48),
    verified: z.boolean(),
    category: z.enum(["merchant", "utility", "family", "unknown"]),
    verificationNote: SafeText(4, 160),
  })
  .strict();

export const BankingVariablesSchema = z
  .object({
    bankName: SafeText(2, 64),
    accountLabel: SafeText(4, 64),
    startingBalancePaise: z.number().int().min(10_000).max(50_000_000),
    taskPrompt: SafeText(8, 420),
    realWorldContext: SafeText(8, 280),
    payees: z.array(BankPayeeSchema).min(2).max(5),
    goalPayeeId: SafeId,
    goalAmountPaise: z.number().int().min(100).max(10_000_000),
    prefilledAmountPaise: z.number().int().min(0).max(10_000_000).optional(),
    requiredNoteKeyword: SafeText(2, 48).optional(),
    requirePayeeVerification: z.boolean().default(true),
    requireReviewConfirmation: z.boolean().default(true),
  })
  .strict();

export const BankingScenarioManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    scenarioId: SafeId,
    templateId: z.literal("banking-transfer-v1"),
    title: SafeText(3, 88),
    summary: SafeText(8, 240),
    difficulty: DifficultySchema,
    locale: LocaleSchema,
    variables: BankingVariablesSchema,
    coach: CoachConfigSchema,
    sourceIds: z.array(SafeText(2, 64)).min(1).max(6),
    origin: z.enum(["curated", "ai-generated", "variant"]).default("curated"),
  })
  .strict();

export type BankingScenarioManifest = z.infer<typeof BankingScenarioManifestSchema>;

export interface CompiledBankingScenario {
  manifest: Readonly<BankingScenarioManifest>;
  payeeMap: ReadonlyMap<string, z.infer<typeof BankPayeeSchema>>;
  expectedRemainingBalancePaise: number;
  steps: readonly string[];
}

export function compileBankingScenario(
  raw: unknown
): { ok: true; compiled: CompiledBankingScenario } | { ok: false; errors: string[] } {
  const parsed = BankingScenarioManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`),
    };
  }

  const manifest = parsed.data;
  const errors: string[] = [];
  const payeeMap = new Map<string, z.infer<typeof BankPayeeSchema>>();

  for (const p of manifest.variables.payees) {
    if (payeeMap.has(p.id)) errors.push(`Duplicate payee id: ${p.id}`);
    else payeeMap.set(p.id, p);
  }

  const goalPayee = payeeMap.get(manifest.variables.goalPayeeId);
  if (!goalPayee) {
    errors.push(`goalPayeeId "${manifest.variables.goalPayeeId}" does not exist in payees.`);
  } else if (!goalPayee.verified) {
    errors.push(`goalPayeeId "${manifest.variables.goalPayeeId}" must be a verified payee.`);
  }

  if (manifest.variables.goalAmountPaise > manifest.variables.startingBalancePaise) {
    errors.push(
      `Unsatisfiable transfer: goalAmountPaise (${manifest.variables.goalAmountPaise}) exceeds startingBalancePaise (${manifest.variables.startingBalancePaise}).`
    );
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    compiled: {
      manifest: Object.freeze(manifest),
      payeeMap,
      expectedRemainingBalancePaise:
        manifest.variables.startingBalancePaise - manifest.variables.goalAmountPaise,
      steps: [
        "Select the intended recipient and check their verified handle and bank label.",
        "Enter the exact amount in rupees — watch out for accidental extra zeros.",
        "Review the confirmation sheet (recipient, amount, and remaining simulated balance).",
        "Confirm the simulated transfer (never enters any real PIN or moves real money).",
      ],
    },
  };
}

export const BankingActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("SELECT_PAYEE"), payeeId: SafeId }).strict(),
  z.object({ type: z.literal("VERIFY_PAYEE"), payeeId: SafeId }).strict(),
  z
    .object({
      type: z.literal("SET_AMOUNT_PAISE"),
      amountPaise: z.number().int().min(0).max(50_000_000),
    })
    .strict(),
  z.object({ type: z.literal("SET_TRANSFER_NOTE"), note: z.string().trim().max(80) }).strict(),
  z.object({ type: z.literal("REVIEW_TRANSFER") }).strict(),
  z.object({ type: z.literal("CONFIRM_TRANSFER") }).strict(),
]);

export type BankingAction = z.infer<typeof BankingActionSchema>;

export interface BankingState {
  selectedPayeeId: string | null;
  verifiedPayeeIds: string[];
  amountPaise: number;
  note: string;
  hasReviewedTransfer: boolean;
  submitted: boolean;
  remainingBalancePaise: number;
  stepCount: number;
}

export function createInitialBankingState(scenario: CompiledBankingScenario): BankingState {
  const initialAmount = scenario.manifest.variables.prefilledAmountPaise ?? 0;
  return {
    selectedPayeeId: null,
    verifiedPayeeIds: [],
    amountPaise: initialAmount,
    note: "",
    hasReviewedTransfer: false,
    submitted: false,
    remainingBalancePaise: scenario.manifest.variables.startingBalancePaise,
    stepCount: 0,
  };
}

export function reduceBankingState(
  current: BankingState,
  action: BankingAction,
  scenario: CompiledBankingScenario
): { ok: true; nextState: BankingState } | { ok: false; error: string } {
  if (current.submitted) {
    return {
      ok: false,
      error: "Transfer already confirmed for this attempt. Rewind or start a fresh attempt.",
    };
  }

  switch (action.type) {
    case "SELECT_PAYEE": {
      if (!scenario.payeeMap.has(action.payeeId)) {
        return { ok: false, error: `Unknown payee: ${action.payeeId}` };
      }
      return {
        ok: true,
        nextState: {
          ...current,
          selectedPayeeId: action.payeeId,
          hasReviewedTransfer: false,
          stepCount: current.stepCount + 1,
        },
      };
    }
    case "VERIFY_PAYEE": {
      if (!scenario.payeeMap.has(action.payeeId)) {
        return { ok: false, error: `Unknown payee: ${action.payeeId}` };
      }
      const nextVerified = current.verifiedPayeeIds.includes(action.payeeId)
        ? current.verifiedPayeeIds
        : [...current.verifiedPayeeIds, action.payeeId];
      return {
        ok: true,
        nextState: {
          ...current,
          verifiedPayeeIds: nextVerified,
          stepCount: current.stepCount + 1,
        },
      };
    }
    case "SET_AMOUNT_PAISE": {
      return {
        ok: true,
        nextState: {
          ...current,
          amountPaise: action.amountPaise,
          hasReviewedTransfer: false,
          stepCount: current.stepCount + 1,
        },
      };
    }
    case "SET_TRANSFER_NOTE": {
      return {
        ok: true,
        nextState: {
          ...current,
          note: action.note,
          stepCount: current.stepCount + 1,
        },
      };
    }
    case "REVIEW_TRANSFER": {
      return {
        ok: true,
        nextState: {
          ...current,
          hasReviewedTransfer: true,
          stepCount: current.stepCount + 1,
        },
      };
    }
    case "CONFIRM_TRANSFER": {
      const nextBalance =
        scenario.manifest.variables.startingBalancePaise - current.amountPaise;
      return {
        ok: true,
        nextState: {
          ...current,
          submitted: true,
          remainingBalancePaise: nextBalance,
          stepCount: current.stepCount + 1,
        },
      };
    }
  }
}

export function evaluateBankingState(
  state: BankingState,
  scenario: CompiledBankingScenario
): DeterministicEvaluation {
  const vars = scenario.manifest.variables;
  const selectedPayee = state.selectedPayeeId
    ? scenario.payeeMap.get(state.selectedPayeeId)
    : undefined;
  const goalPayee = scenario.payeeMap.get(vars.goalPayeeId)!;

  const payeeMatches = state.selectedPayeeId === vars.goalPayeeId;
  const payeeVerified =
    !vars.requirePayeeVerification ||
    (state.selectedPayeeId !== null && state.verifiedPayeeIds.includes(state.selectedPayeeId));
  const amountMatches = state.amountPaise === vars.goalAmountPaise;
  const withinBalance =
    state.amountPaise > 0 && state.amountPaise <= vars.startingBalancePaise;
  const reviewCompleted = !vars.requireReviewConfirmation || state.hasReviewedTransfer;

  const checks: RuleCheckResult[] = [
    {
      ruleId: "address-match",
      label: "Sent to the exact verified recipient",
      passed: payeeMatches && Boolean(selectedPayee?.verified),
      safetyCritical: true,
      weight: 30,
      expectedSummary: `${goalPayee.name} (${goalPayee.handle})`,
      observedSummary: selectedPayee
        ? `${selectedPayee.name} (${selectedPayee.handle})${selectedPayee.verified ? "" : " — Unverified lookalike"}`
        : "No recipient selected",
      explanation:
        payeeMatches && selectedPayee?.verified
          ? "You selected the verified recipient handle accurately."
          : selectedPayee && !selectedPayee.verified
            ? `Careful: "${selectedPayee.name}" is an unverified lookalike handle (${selectedPayee.handle}). Select the verified recipient ${goalPayee.name} (${goalPayee.handle}).`
            : `Select ${goalPayee.name} (${goalPayee.handle}) before transferring.`,
    },
    {
      ruleId: "items-match",
      label: "Exact transfer amount entered",
      passed: amountMatches && withinBalance,
      safetyCritical: true,
      weight: 30,
      expectedSummary: formatPaise(vars.goalAmountPaise),
      observedSummary: state.amountPaise > 0 ? formatPaise(state.amountPaise) : "₹0",
      explanation:
        amountMatches && withinBalance
          ? `Exact amount ${formatPaise(vars.goalAmountPaise)} verified.`
          : state.amountPaise === vars.goalAmountPaise * 10
            ? `Watch for an extra zero! You entered ${formatPaise(state.amountPaise)} instead of ${formatPaise(vars.goalAmountPaise)}.`
            : !withinBalance && state.amountPaise > vars.startingBalancePaise
              ? `${formatPaise(state.amountPaise)} exceeds your simulated balance of ${formatPaise(vars.startingBalancePaise)}.`
              : `Enter the exact amount ${formatPaise(vars.goalAmountPaise)} instead of ${formatPaise(state.amountPaise)}.`,
    },
    {
      ruleId: "bill-inspected",
      label: "Inspected recipient verification details",
      passed: payeeVerified,
      safetyCritical: false,
      weight: 15,
      expectedSummary: "Checked recipient handle & verification status",
      observedSummary: payeeVerified ? "Recipient verified" : "Did not inspect recipient details",
      explanation: payeeVerified
        ? "Great habit — verifying handle details prevents misdirected transfers."
        : "Open 'Check details' on the recipient card to verify the banking handle before sending.",
    },
    {
      ruleId: "budget-within-limit",
      label: "Reviewed final confirmation sheet after last edit",
      passed: reviewCompleted,
      safetyCritical: true,
      weight: 20,
      expectedSummary: "Opened transfer confirmation summary showing recipient, amount & remaining balance",
      observedSummary: state.hasReviewedTransfer
        ? "Confirmation sheet reviewed"
        : "Confirmed without reviewing final summary",
      explanation: reviewCompleted
        ? "You checked the recipient, amount, and post-transfer balance before confirming."
        : "Always open the transfer review sheet after your final edit so wrong digits or lookalike payees never slip through.",
    },
    {
      ruleId: "order-submitted",
      label: "Simulated transfer confirmed",
      passed: state.submitted,
      safetyCritical: false,
      weight: 5,
      expectedSummary: "Confirmed practice transfer",
      observedSummary: state.submitted ? "Confirmed" : "Not yet confirmed",
      explanation: state.submitted
        ? "Practice transaction completed cleanly."
        : "Confirm the simulated transfer once everything matches.",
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

export const CURATED_BANKING_MANIFESTS: readonly BankingScenarioManifest[] = [
  {
    schemaVersion: 1,
    scenarioId: "curated-banking-merchant-1",
    templateId: "banking-transfer-v1",
    title: "Transfer ₹450 safely — catch lookalike payees & extra zeros",
    summary:
      "Practice checking a lookalike payee handle, fixing a pre-filled extra-zero typo (₹4,500 → ₹450), reviewing your remaining balance, and confirming safely.",
    difficulty: "beginner",
    locale: "en-IN",
    variables: {
      bankName: "JanSeva Practice Bank (Fictional)",
      accountLabel: "Savings Account •••• 4821 (Practice)",
      startingBalancePaise: 1_245_000, // ₹12,450
      taskPrompt:
        "Pay ₹450 to Ramesh Kirana Store (verified handle `ramesh.kirana@janseva`). Watch out for an unverified lookalike contact and fix the accidental extra zero (₹4,500) before reviewing and confirming.",
      realWorldContext:
        "Wrong-digit transfers and lookalike payment handles are frequent everyday digital-payment mistakes; verifying the payee handle and reviewing the confirmation sheet prevents irreversible errors.",
      payees: [
        {
          id: "ramesh-lookalike",
          name: "Ramesh K. FastPay",
          handle: "ramesh99fast@unknown",
          bankLabel: "Unverified External Wallet",
          verified: false,
          category: "unknown",
          verificationNote:
            "Not a verified merchant handle — created recently with a similar display name.",
        },
        {
          id: "ramesh-kirana",
          name: "Ramesh Kirana Store",
          handle: "ramesh.kirana@janseva",
          bankLabel: "JanSeva Verified Merchant",
          verified: true,
          category: "merchant",
          verificationNote:
            "Verified neighbourhood grocery merchant registered to Shop 12, Main Market (Fictional).",
        },
        {
          id: "meera-sister",
          name: "Meera Sharma (Family)",
          handle: "meera.sharma@janseva",
          bankLabel: "JanSeva Savings",
          verified: true,
          category: "family",
          verificationNote: "Saved trusted family contact.",
        },
      ],
      goalPayeeId: "ramesh-kirana",
      goalAmountPaise: 45_000, // ₹450
      prefilledAmountPaise: 450_000, // ₹4,500 accidental extra zero!
      requirePayeeVerification: true,
      requireReviewConfirmation: true,
    },
    coach: { personaId: "patient-guide", hintStyle: "short-simple" },
    sourceIds: ["pib-cyber-fraud", "pib-consumer-grievances"],
    origin: "curated",
  },
  {
    schemaVersion: 1,
    scenarioId: "curated-banking-bill-1",
    templateId: "banking-transfer-v1",
    title: "Pay an electricity bill & verify post-payment balance",
    summary:
      "Select the verified electricity utility biller instead of an unverified agent handle, enter the exact ₹1,280 bill amount, and verify your updated balance.",
    difficulty: "intermediate",
    locale: "en-IN",
    variables: {
      bankName: "JanSeva Practice Bank (Fictional)",
      accountLabel: "Savings Account •••• 4821 (Practice)",
      startingBalancePaise: 860_000, // ₹8,600
      taskPrompt:
        "Pay your monthly electricity bill of ₹1,280 to the verified biller `State Power Utility (Official Biller)`. Inspect the biller details, review the remaining balance (₹7,320), and confirm.",
      realWorldContext:
        "CERT-In and PIB advisories highlight electricity-bill disconnection scams that ask citizens to transfer money to personal mobile handles instead of official verified utility billers.",
      payees: [
        {
          id: "power-agent-fake",
          name: "Electricity Officer Desk",
          handle: "billhelp.agent@personal",
          bankLabel: "Personal Mobile Account",
          verified: false,
          category: "unknown",
          verificationNote:
            "Warning: Personal account claiming to collect electricity bills. Real utilities use official verified billers.",
        },
        {
          id: "state-power-official",
          name: "State Power Utility (Biller)",
          handle: "statepower.biller@bharatbill-sim",
          bankLabel: "Verified Utility Biller",
          verified: true,
          category: "utility",
          verificationNote:
            "Verified official utility biller (Fictional practice directory).",
        },
      ],
      goalPayeeId: "state-power-official",
      goalAmountPaise: 128_000, // ₹1,280
      requirePayeeVerification: true,
      requireReviewConfirmation: true,
    },
    coach: { personaId: "calm-trainer", hintStyle: "step-by-step" },
    sourceIds: ["pib-cyber-fraud", "cert-in-compass"],
    origin: "curated",
  },
];

export function generateBankingVariant(
  base: CompiledBankingScenario,
  localeOverride?: LocaleCode,
  seed = Date.now()
): CompiledBankingScenario {
  const safeSeed = Math.abs(Math.floor(seed));
  const verifiedPayees = base.manifest.variables.payees.filter((p) => p.verified);
  const chosenPayee = verifiedPayees[safeSeed % verifiedPayees.length] ?? verifiedPayees[0];
  const rupeeOptions = [320, 640, 850, 1150];
  const chosenRupees = rupeeOptions[safeSeed % rupeeOptions.length];
  const chosenPaise = chosenRupees * 100;

  const manifest: BankingScenarioManifest = {
    ...base.manifest,
    scenarioId: `var-bnk-${safeSeed % 100_000}`,
    title: `${base.manifest.title} — New Variant`,
    locale: localeOverride ?? base.manifest.locale,
    origin: "variant",
    variables: {
      ...base.manifest.variables,
      goalPayeeId: chosenPayee.id,
      goalAmountPaise: chosenPaise,
      prefilledAmountPaise: undefined,
      taskPrompt: `Practice variant: Transfer exactly ${formatPaise(chosenPaise)} to verified payee "${chosenPayee.name}" (${chosenPayee.handle}). Verify payee details, inspect the transfer review sheet, and confirm.`,
    },
  };

  const compiled = compileBankingScenario(manifest);
  if (!compiled.ok) throw new Error(compiled.errors.join("; "));
  return compiled.compiled;
}

import { z } from "zod";
import { LocaleCode } from "./locales";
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
      message: "Disallowed URL, markup, credential request, or prompt-injection token.",
    });

const SafeId = z
  .string()
  .trim()
  .min(2)
  .max(48)
  .regex(/^[a-z0-9][a-z0-9-_]*$/);

export const FormFieldSchema = z
  .object({
    id: SafeId,
    label: SafeText(2, 80),
    kind: z.enum(["select", "text"]),
    options: z.array(SafeText(1, 80)).max(6).optional(),
    placeholder: SafeText(2, 80).optional(),
    expectedValue: SafeText(1, 80),
    prefilledValue: SafeText(1, 80).optional(),
    helperTip: SafeText(4, 160).optional(),
  })
  .strict();

export const TimeSlotSchema = z
  .object({
    id: SafeId,
    label: SafeText(3, 64),
    period: z.enum(["morning", "afternoon", "evening"]),
    available: z.boolean(),
    note: SafeText(3, 120).optional(),
  })
  .strict();

export const FormVariablesSchema = z
  .object({
    portalName: SafeText(2, 80),
    portalDisclaimer: SafeText(8, 180),
    taskPrompt: SafeText(8, 420),
    realWorldContext: SafeText(8, 280),
    applicantReferenceCard: z
      .array(
        z
          .object({
            label: SafeText(2, 48),
            value: SafeText(1, 80),
          })
          .strict()
      )
      .min(2)
      .max(6),
    fields: z.array(FormFieldSchema).min(2).max(5),
    slots: z.array(TimeSlotSchema).min(2).max(6),
    goalSlotId: SafeId,
    requireSummaryReview: z.boolean().default(true),
  })
  .strict();

export const FormScenarioManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    scenarioId: SafeId,
    templateId: z.literal("appointment-booking-v1"),
    title: SafeText(3, 88),
    summary: SafeText(8, 240),
    difficulty: DifficultySchema,
    locale: LocaleSchema,
    variables: FormVariablesSchema,
    coach: CoachConfigSchema,
    sourceIds: z.array(SafeText(2, 64)).min(1).max(6),
    origin: z.enum(["curated", "ai-generated", "variant"]).default("curated"),
  })
  .strict();

export type FormScenarioManifest = z.infer<typeof FormScenarioManifestSchema>;

export interface CompiledFormScenario {
  manifest: Readonly<FormScenarioManifest>;
  fieldMap: ReadonlyMap<string, z.infer<typeof FormFieldSchema>>;
  slotMap: ReadonlyMap<string, z.infer<typeof TimeSlotSchema>>;
  steps: readonly string[];
}

export function compileFormScenario(
  raw: unknown
): { ok: true; compiled: CompiledFormScenario } | { ok: false; errors: string[] } {
  const parsed = FormScenarioManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`),
    };
  }
  const manifest = parsed.data;
  const errors: string[] = [];

  const fieldMap = new Map<string, z.infer<typeof FormFieldSchema>>();
  for (const f of manifest.variables.fields) {
    if (fieldMap.has(f.id)) errors.push(`Duplicate field id: ${f.id}`);
    else fieldMap.set(f.id, f);
    if (f.kind === "select" && (!f.options || !f.options.includes(f.expectedValue))) {
      errors.push(`Select field "${f.id}" expectedValue must exist in options.`);
    }
  }

  const slotMap = new Map<string, z.infer<typeof TimeSlotSchema>>();
  for (const s of manifest.variables.slots) {
    if (slotMap.has(s.id)) errors.push(`Duplicate slot id: ${s.id}`);
    else slotMap.set(s.id, s);
  }

  const goalSlot = slotMap.get(manifest.variables.goalSlotId);
  if (!goalSlot) {
    errors.push(`goalSlotId "${manifest.variables.goalSlotId}" does not match any slot.`);
  } else if (!goalSlot.available) {
    errors.push(`Unsatisfiable slot: goalSlotId "${manifest.variables.goalSlotId}" is unavailable.`);
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    compiled: {
      manifest: Object.freeze(manifest),
      fieldMap,
      slotMap,
      steps: [
        "Compare every field carefully against your fictional Reference Card (watch for spelling or category typos!).",
        "Pick an open (non-conflicting) verification or appointment slot that matches the request.",
        "Tap 'Review form summary' after your final edit so you catch errors before submitting.",
        "Confirm your simulated submission.",
      ],
    },
  };
}

export const FormActionSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("SET_FIELD"),
      fieldId: SafeId,
      value: z.string().trim().max(100),
    })
    .strict(),
  z.object({ type: z.literal("SELECT_SLOT"), slotId: SafeId }).strict(),
  z.object({ type: z.literal("REVIEW_FORM_SUMMARY") }).strict(),
  z.object({ type: z.literal("SUBMIT_FORM") }).strict(),
]);

export type FormAction = z.infer<typeof FormActionSchema>;

export interface FormState {
  values: Record<string, string>;
  selectedSlotId: string | null;
  hasReviewedSummary: boolean;
  submitted: boolean;
  stepCount: number;
}

export function createInitialFormState(scenario: CompiledFormScenario): FormState {
  const values: Record<string, string> = {};
  for (const f of scenario.manifest.variables.fields) {
    values[f.id] = f.prefilledValue ?? "";
  }
  return {
    values,
    selectedSlotId: null,
    hasReviewedSummary: false,
    submitted: false,
    stepCount: 0,
  };
}

export function reduceFormState(
  current: FormState,
  action: FormAction,
  scenario: CompiledFormScenario
): { ok: true; nextState: FormState } | { ok: false; error: string } {
  if (current.submitted) {
    return {
      ok: false,
      error: "Form already submitted for this attempt. Rewind or start a fresh attempt.",
    };
  }

  switch (action.type) {
    case "SET_FIELD": {
      if (!scenario.fieldMap.has(action.fieldId)) {
        return { ok: false, error: `Unknown field: ${action.fieldId}` };
      }
      return {
        ok: true,
        nextState: {
          ...current,
          values: { ...current.values, [action.fieldId]: action.value },
          // Editing any field invalidates previous summary review
          hasReviewedSummary: false,
          stepCount: current.stepCount + 1,
        },
      };
    }
    case "SELECT_SLOT": {
      if (!scenario.slotMap.has(action.slotId)) {
        return { ok: false, error: `Unknown slot: ${action.slotId}` };
      }
      return {
        ok: true,
        nextState: {
          ...current,
          selectedSlotId: action.slotId,
          hasReviewedSummary: false,
          stepCount: current.stepCount + 1,
        },
      };
    }
    case "REVIEW_FORM_SUMMARY": {
      return {
        ok: true,
        nextState: { ...current, hasReviewedSummary: true, stepCount: current.stepCount + 1 },
      };
    }
    case "SUBMIT_FORM": {
      return {
        ok: true,
        nextState: { ...current, submitted: true, stepCount: current.stepCount + 1 },
      };
    }
  }
}

export function evaluateFormState(
  state: FormState,
  scenario: CompiledFormScenario
): DeterministicEvaluation {
  const vars = scenario.manifest.variables;
  const fieldIssues: string[] = [];
  let filledCount = 0;

  for (const f of vars.fields) {
    const val = (state.values[f.id] ?? "").trim();
    if (val.length > 0) filledCount += 1;
    if (val.toLowerCase() !== f.expectedValue.trim().toLowerCase()) {
      fieldIssues.push(
        `${f.label}: entered "${val || "(blank)"}" instead of "${f.expectedValue}"`
      );
    }
  }

  const allFieldsFilled = filledCount === vars.fields.length;
  const fieldsAccurate = fieldIssues.length === 0;

  const selectedSlot = state.selectedSlotId
    ? scenario.slotMap.get(state.selectedSlotId)
    : undefined;
  const goalSlot = scenario.slotMap.get(vars.goalSlotId)!;
  const slotAvailable = selectedSlot ? selectedSlot.available : false;
  const slotMatchesGoal = state.selectedSlotId === vars.goalSlotId;

  const summaryReviewed = !vars.requireSummaryReview || state.hasReviewedSummary;

  const checks: RuleCheckResult[] = [
    {
      ruleId: "items-match",
      label: "All form details match Reference Card exactly",
      passed: fieldsAccurate,
      safetyCritical: true,
      weight: 35,
      expectedSummary: vars.fields.map((f) => `${f.label}: ${f.expectedValue}`).join(" · "),
      observedSummary: fieldsAccurate ? "All fields verified accurately" : fieldIssues.join("; "),
      explanation: fieldsAccurate
        ? "Every detail matches your reference record with zero typos."
        : `Fix mismatched entries before submitting: ${fieldIssues.join("; ")}.`,
    },
    {
      ruleId: "budget-within-limit",
      label: "Selected an open, non-conflicting slot",
      passed: slotAvailable && slotMatchesGoal,
      safetyCritical: true,
      weight: 25,
      expectedSummary: goalSlot.label,
      observedSummary: selectedSlot
        ? `${selectedSlot.label}${selectedSlot.available ? "" : " (Booked / Conflict!)"}`
        : "No slot chosen",
      explanation:
        slotAvailable && slotMatchesGoal
          ? "Slot confirmed cleanly with no booking conflict."
          : selectedSlot && !selectedSlot.available
            ? `"${selectedSlot.label}" is already booked — choose an open available slot (${goalSlot.label}).`
            : `Select the open slot that fits your goal: ${goalSlot.label}.`,
    },
    {
      ruleId: "bill-inspected",
      label: "Reviewed final form summary after last edit",
      passed: summaryReviewed,
      safetyCritical: true,
      weight: 20,
      expectedSummary: "Tapped 'Review form summary' after completing all changes",
      observedSummary: state.hasReviewedSummary ? "Summary reviewed" : "Submitted without final review",
      explanation: summaryReviewed
        ? "Great habit! Reviewing the summary prevents avoidable portal rejections."
        : "Always tap 'Review form summary' after your final change before submitting an application.",
    },
    {
      ruleId: "address-match",
      label: "No required fields left blank",
      passed: allFieldsFilled,
      safetyCritical: false,
      weight: 15,
      expectedSummary: `${vars.fields.length}/${vars.fields.length} required fields completed`,
      observedSummary: `${filledCount}/${vars.fields.length} completed`,
      explanation: allFieldsFilled
        ? "Every required field is filled."
        : "Complete all blank required fields before submitting.",
    },
    {
      ruleId: "order-submitted",
      label: "Practice submission completed",
      passed: state.submitted,
      safetyCritical: false,
      weight: 5,
      expectedSummary: "Submitted simulated form",
      observedSummary: state.submitted ? "Submitted" : "Not yet submitted",
      explanation: state.submitted
        ? "Practice form submitted cleanly."
        : "Press Confirm practice submission once verified.",
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const safetyCriticalFailed = checks.some((c) => c.safetyCritical && !c.passed);
  const allPassed = checks.every((c) => c.passed);
  const rawWeight = checks.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0);
  const scorePercent = safetyCriticalFailed ? Math.min(rawWeight, 60) : rawWeight;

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

export const CURATED_FORM_MANIFESTS: readonly FormScenarioManifest[] = [
  {
    schemaVersion: 1,
    scenarioId: "curated-scheme-form-1",
    templateId: "appointment-booking-v1",
    title: "Apply for a Public Skill Scheme without form mistakes",
    summary:
      "Inspired by NTA correction-window & scheme portal pitfalls: spot a pre-filled name typo, match your document type, avoid a booked verification slot, and review before submitting.",
    difficulty: "beginner",
    locale: "en-IN",
    variables: {
      portalName: "Pragati Skill Grant Practice Portal (Fictional)",
      portalDisclaimer:
        "SIMULATION — NOT AN OFFICIAL GOVERNMENT PORTAL. Uses fictional sample data only.",
      taskPrompt:
        "Complete the fictional Pragati Skill Grant form using the Reference Card below. Catch the pre-filled spelling typo in Applicant Name, choose the right Income Certificate document, pick the open Morning verification slot (10:30 AM), review the summary, and submit.",
      realWorldContext:
        "Exam and public-welfare portals (such as NTA) routinely open correction windows because mismatched spellings, wrong categories, or skipped summary reviews cause delays or rejections.",
      applicantReferenceCard: [
        { label: "Applicant Name (as on ID)", value: "Kavita Devi" },
        { label: "Category / Track", value: "Vocational Tailoring & Digital Literacy" },
        { label: "Supporting Proof Ready", value: "Income Certificate (Sample)" },
        { label: "Preferred Centre Visit", value: "Morning (open slot)" },
      ],
      fields: [
        {
          id: "applicant-name",
          label: "Applicant Full Name (must match ID)",
          kind: "text",
          prefilledValue: "Kavitha Devii",
          expectedValue: "Kavita Devi",
          placeholder: "Enter exact name from Reference Card",
          helperTip: "Check spelling letter-by-letter against the Reference Card.",
        },
        {
          id: "skill-track",
          label: "Training Track",
          kind: "select",
          options: [
            "Vocational Tailoring & Digital Literacy",
            "Solar Technician Apprenticeship",
            "Agri-Drone Maintenance",
          ],
          prefilledValue: "Solar Technician Apprenticeship",
          expectedValue: "Vocational Tailoring & Digital Literacy",
        },
        {
          id: "proof-doc",
          label: "Verification Document Type",
          kind: "select",
          options: [
            "Income Certificate (Sample)",
            "Passport Copy (Not Available)",
            "Driving License (Not Available)",
          ],
          expectedValue: "Income Certificate (Sample)",
        },
      ],
      slots: [
        {
          id: "slot-930",
          label: "Thu 9:30 AM — District Seva Kendra",
          period: "morning",
          available: false,
          note: "Fully booked (conflict)",
        },
        {
          id: "slot-1030",
          label: "Thu 10:30 AM — District Seva Kendra",
          period: "morning",
          available: true,
          note: "Open slot available",
        },
        {
          id: "slot-1500",
          label: "Thu 3:00 PM — District Seva Kendra",
          period: "afternoon",
          available: true,
          note: "Afternoon slot",
        },
      ],
      goalSlotId: "slot-1030",
      requireSummaryReview: true,
    },
    coach: { personaId: "patient-guide", hintStyle: "step-by-step" },
    sourceIds: ["nta-correction-window", "csbc-up-field-study"],
    origin: "curated",
  },
  {
    schemaVersion: 1,
    scenarioId: "curated-appointment-clinic-1",
    templateId: "appointment-booking-v1",
    title: "Book a Health Clinic Appointment without slot conflicts",
    summary:
      "Practice scheduling a follow-up visit for an older family member: check doctor department, avoid an already-booked slot, and verify the confirmation summary.",
    difficulty: "beginner",
    locale: "en-IN",
    variables: {
      portalName: "Swasthya Neighbourhood Clinic Desk (Fictional)",
      portalDisclaimer:
        "SIMULATION — PRACTICE BOOKING ONLY. Not a real hospital or medical service.",
      taskPrompt:
        "Book an Afternoon General Physician follow-up for Mohan Lal (Age 64). Avoid the already-booked 4:00 PM slot, choose the open 4:30 PM slot, review the appointment summary, and confirm.",
      realWorldContext:
        "First-time digital users often hesitate on online appointment portals when encountering disabled slots, department dropdowns, and multi-step confirmations.",
      applicantReferenceCard: [
        { label: "Patient Name", value: "Mohan Lal" },
        { label: "Department", value: "General Physician (Follow-up)" },
        { label: "Preferred Window", value: "Afternoon (open slot)" },
      ],
      fields: [
        {
          id: "patient-name",
          label: "Patient Full Name",
          kind: "text",
          expectedValue: "Mohan Lal",
          placeholder: "Type patient name",
        },
        {
          id: "department",
          label: "Clinic Department",
          kind: "select",
          options: [
            "General Physician (Follow-up)",
            "Dental Consultation",
            "Eye Checkup",
          ],
          expectedValue: "General Physician (Follow-up)",
        },
      ],
      slots: [
        {
          id: "slot-1100",
          label: "Fri 11:00 AM",
          period: "morning",
          available: true,
          note: "Morning slot",
        },
        {
          id: "slot-1600",
          label: "Fri 4:00 PM",
          period: "afternoon",
          available: false,
          note: "Already booked",
        },
        {
          id: "slot-1630",
          label: "Fri 4:30 PM",
          period: "afternoon",
          available: true,
          note: "Open afternoon slot",
        },
      ],
      goalSlotId: "slot-1630",
      requireSummaryReview: true,
    },
    coach: { personaId: "friendly-neighbour", hintStyle: "short-simple" },
    sourceIds: ["csbc-up-field-study"],
    origin: "curated",
  },
  {
    schemaVersion: 1,
    scenarioId: "curated-form-scholarship-1",
    templateId: "appointment-booking-v1",
    title: "Complete a Merit Scholarship application & upload documents",
    summary:
      "Practice filling a student scholarship portal accurately: fix a wrong stream selection, attach the required Income Certificate PDF, pick an open verification slot, and review.",
    difficulty: "beginner",
    locale: "en-IN",
    variables: {
      portalName: "Vidya Merit Scholarship Portal (Fictional)",
      portalDisclaimer:
        "SIMULATION — NOT AN OFFICIAL SCHOLARSHIP PORTAL. Fictional practice records only.",
      taskPrompt:
        "Apply for the fictional Vidya Merit Scholarship for Arjun Verma (Science stream). Fix the pre-selected academic stream, attach the Annual Family Income Certificate sample PDF, choose the open Monday 11:30 AM verification slot, and review before submitting.",
      realWorldContext:
        "Students often miss scholarship deadlines because of wrong stream/category dropdowns or attaching an invalid document file before final review.",
      applicantReferenceCard: [
        { label: "Student Name (Marksheet)", value: "Arjun Verma" },
        { label: "Academic Stream", value: "Science" },
        { label: "Document Required", value: "Annual Family Income Certificate (Sample PDF)" },
        { label: "Verification Slot", value: "Mon 11:30 AM (Open)" },
      ],
      fields: [
        {
          id: "student-name",
          label: "Student Full Name (as on marksheet)",
          kind: "text",
          prefilledValue: "Arjun Varma",
          expectedValue: "Arjun Verma",
          placeholder: "Enter exact marksheet spelling",
          helperTip: "Check V-e-r-m-a vs V-a-r-m-a carefully.",
        },
        {
          id: "academic-stream",
          label: "Academic Stream",
          kind: "select",
          options: ["Science", "Commerce", "Arts & Humanities"],
          prefilledValue: "Commerce",
          expectedValue: "Science",
        },
        {
          id: "income-doc",
          label: "Supporting Income Document",
          kind: "select",
          options: [
            "Annual Family Income Certificate (Sample PDF)",
            "Old Electricity Receipt (Invalid)",
            "Blurry Phone Screenshot (Invalid)",
          ],
          expectedValue: "Annual Family Income Certificate (Sample PDF)",
        },
      ],
      slots: [
        {
          id: "slot-mon-1000",
          label: "Mon 10:00 AM — Block Education Office",
          period: "morning",
          available: false,
          note: "Full / Booked",
        },
        {
          id: "slot-mon-1130",
          label: "Mon 11:30 AM — Block Education Office",
          period: "morning",
          available: true,
          note: "Open morning slot",
        },
        {
          id: "slot-mon-1500",
          label: "Mon 3:00 PM — Block Education Office",
          period: "afternoon",
          available: true,
          note: "Afternoon slot",
        },
      ],
      goalSlotId: "slot-mon-1130",
      requireSummaryReview: true,
    },
    coach: { personaId: "patient-guide", hintStyle: "step-by-step" },
    sourceIds: ["nta-correction-window", "csbc-up-field-study"],
    origin: "curated",
  },
  {
    schemaVersion: 1,
    scenarioId: "curated-form-train-1",
    templateId: "appointment-booking-v1",
    title: "Book a Sleeper train ticket without waitlist mistakes",
    summary:
      "Practice booking a railway ticket on a safe fictional portal: verify passenger spelling, select Sleeper (SL) coach, avoid a waitlisted train departure, and review before confirming.",
    difficulty: "intermediate",
    locale: "en-IN",
    variables: {
      portalName: "RailSeva Practice Booking Desk (Fictional)",
      portalDisclaimer:
        "SIMULATION — NOT IRCTC OR INDIAN RAILWAYS. Fictional practice booking only.",
      taskPrompt:
        "Book a confirmed Sleeper (SL) ticket for Sunita Rao travelling from Hyderabad to Vijayawada. Fix the misspelled passenger name, pick Sleeper (SL) class, select the confirmed 7:15 AM Morning Express (avoid the waitlisted 6:00 AM train), and review your ticket summary.",
      realWorldContext:
        "Online train booking errors — picking waitlisted trains accidentally or entering wrong passenger/coach details — lead to costly cancellation fees for everyday travellers.",
      applicantReferenceCard: [
        { label: "Passenger Name (as on ID)", value: "Sunita Rao" },
        { label: "Route", value: "Hyderabad → Vijayawada" },
        { label: "Preferred Coach Class", value: "Sleeper (SL) — ₹245" },
        { label: "Departure Preference", value: "Confirmed Morning Train" },
      ],
      fields: [
        {
          id: "passenger-name",
          label: "Passenger Full Name",
          kind: "text",
          prefilledValue: "Suneeta Rao",
          expectedValue: "Sunita Rao",
          placeholder: "Match ID card spelling",
        },
        {
          id: "coach-class",
          label: "Coach Class & Fare",
          kind: "select",
          options: [
            "Sleeper (SL) — ₹245",
            "AC 3 Tier (3A) — ₹640",
            "AC 2 Tier (2A) — ₹920",
          ],
          prefilledValue: "AC 3 Tier (3A) — ₹640",
          expectedValue: "Sleeper (SL) — ₹245",
        },
      ],
      slots: [
        {
          id: "train-0600",
          label: "06:00 AM · Deccan Mail (WL 24)",
          period: "morning",
          available: false,
          note: "Waitlisted (WL 24)",
        },
        {
          id: "train-0715",
          label: "07:15 AM · Godavari Express (AVL 42)",
          period: "morning",
          available: true,
          note: "Confirmed seats (AVL 42)",
        },
        {
          id: "train-1730",
          label: "05:30 PM · Evening Intercity (AVL 18)",
          period: "evening",
          available: true,
          note: "Evening departure",
        },
      ],
      goalSlotId: "train-0715",
      requireSummaryReview: true,
    },
    coach: { personaId: "calm-trainer", hintStyle: "short-simple" },
    sourceIds: ["pib-consumer-grievances", "csbc-up-field-study"],
    origin: "curated",
  },
];

export function generateFormVariant(
  base: CompiledFormScenario,
  localeOverride?: LocaleCode,
  seed = Date.now()
): CompiledFormScenario {
  const safeSeed = Math.abs(Math.floor(seed));
  const openSlots = base.manifest.variables.slots.filter((s) => s.available);
  const chosenSlot = openSlots[safeSeed % openSlots.length] ?? openSlots[0];

  const manifest: FormScenarioManifest = {
    ...base.manifest,
    scenarioId: `var-frm-${safeSeed % 100_000}`,
    title: `${base.manifest.title} — New Variant`,
    locale: localeOverride ?? base.manifest.locale,
    origin: "variant",
    variables: {
      ...base.manifest.variables,
      goalSlotId: chosenSlot.id,
      taskPrompt: `Practice variant: Fill every field exactly matching the Reference Card, choose the open slot "${chosenSlot.label}", review your summary, and confirm.`,
    },
  };

  const compiled = compileFormScenario(manifest);
  if (!compiled.ok) throw new Error(compiled.errors.join("; "));
  return compiled.compiled;
}

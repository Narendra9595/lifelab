import { describe, expect, it } from "vitest";
import {
  compileBankingScenario,
  CURATED_BANKING_MANIFESTS,
} from "@/domain/banking-template";
import {
  compileFormScenario,
  CURATED_FORM_MANIFESTS,
} from "@/domain/form-template";
import {
  compileSafetyScenario,
  CURATED_SAFETY_MANIFESTS,
} from "@/domain/safety-template";
import {
  analyzeUnifiedMistakeReplay,
  AnyAction,
  createInitialUnifiedState,
  evaluateUnifiedState,
  generateAnyVariant,
  getAllCuratedScenarios,
  getChallengePrompt,
  reduceUnifiedState,
  replayUnifiedEvents,
  UnifiedEvent,
} from "@/domain/unified-engine";

function runUnifiedSequence(
  scenario: ReturnType<typeof getAllCuratedScenarios>[number],
  actions: AnyAction[]
) {
  let state = createInitialUnifiedState(scenario);
  const events: UnifiedEvent[] = [];

  actions.forEach((action, idx) => {
    const res = reduceUnifiedState(state, action, scenario);
    if (!res.ok) throw new Error(`Action ${idx} rejected: ${res.error}`);
    events.push({
      eventId: `u_${idx}`,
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

describe("Multi-Template Shared Engine (Digital Safety + Scheme/Appointment Forms)", () => {
  const all = getAllCuratedScenarios();
  const kycSafety = all.find((s) => s.compiled.manifest.scenarioId === "curated-safety-kyc-1")!;
  const schemeForm = all.find((s) => s.compiled.manifest.scenarioId === "curated-scheme-form-1")!;
  const merchantBank = all.find(
    (s) => s.compiled.manifest.scenarioId === "curated-banking-merchant-1"
  )!;

  it("compiles all 12 curated scenarios across all 4 realistic application templates", () => {
    expect(all.length).toBe(12);
    expect(all.filter((s) => s.templateId === "commerce-order-v1").length).toBe(3);
    expect(all.filter((s) => s.templateId === "messaging-safety-v1").length).toBe(3);
    expect(all.filter((s) => s.templateId === "appointment-booking-v1").length).toBe(4);
    expect(all.filter((s) => s.templateId === "banking-transfer-v1").length).toBe(2);

    // Every scenario generates a clean non-spoiler Independent Challenge prompt
    for (const s of all) {
      const cp = getChallengePrompt(s.compiled.manifest);
      expect(cp.startsWith("Independent Challenge:")).toBe(true);
    }
  });

  it("catches lookalike banking payee and extra-zero typo, rewinds, and updates simulated balance accurately", () => {
    // Attempt 1: picks unverified lookalike & leaves prefilled ₹4,500 (extra zero!)
    const { state: failState, events: failEvents } = runUnifiedSequence(merchantBank, [
      { type: "SELECT_PAYEE", payeeId: "ramesh-lookalike" }, // 0 <- lookalike!
      { type: "REVIEW_TRANSFER" }, // 1
      { type: "CONFIRM_TRANSFER" }, // 2
    ]);

    const eval1 = evaluateUnifiedState(failState, merchantBank);
    expect(eval1.passed).toBe(false);
    expect(eval1.safetyCriticalFailed).toBe(true);

    const replay = analyzeUnifiedMistakeReplay(failEvents, failState, merchantBank, eval1);
    expect(replay.hasMistake).toBe(true);
    expect(replay.mistakeEventIndex).toBe(0);

    // Attempt 2: rewind to 0, pick verified Ramesh Kirana, verify handle, fix to ₹450, review, confirm
    let state2 = replayUnifiedEvents(merchantBank, failEvents, replay.rewindToEventIndex);
    for (const action of [
      { type: "SELECT_PAYEE" as const, payeeId: "ramesh-kirana" },
      { type: "VERIFY_PAYEE" as const, payeeId: "ramesh-kirana" },
      { type: "SET_AMOUNT_PAISE" as const, amountPaise: 45_000 },
      { type: "REVIEW_TRANSFER" as const },
      { type: "CONFIRM_TRANSFER" as const },
    ]) {
      const next = reduceUnifiedState(state2, action, merchantBank);
      expect(next.ok).toBe(true);
      if (next.ok) state2 = next.nextState;
    }

    const eval2 = evaluateUnifiedState(state2, merchantBank);
    expect(eval2.passed).toBe(true);
    expect(eval2.scorePercent).toBe(100);
    if (state2.kind === "banking-transfer-v1") {
      expect(state2.data.remainingBalancePaise).toBe(1_200_000); // ₹12,450 - ₹450 = ₹12,000
    }
  });

  it("rejects banking manifest with goalAmountPaise > startingBalancePaise or unverified goal payee", () => {
    const overdraft = structuredClone(CURATED_BANKING_MANIFESTS[0]);
    overdraft.variables.goalAmountPaise = 9_999_900;
    expect(compileBankingScenario(overdraft).ok).toBe(false);

    const unverifiedGoal = structuredClone(CURATED_BANKING_MANIFESTS[0]);
    unverifiedGoal.variables.goalPayeeId = "ramesh-lookalike";
    expect(compileBankingScenario(unverifiedGoal).ok).toBe(false);
  });

  it("catches unsafe scam disclosure, pinpoints exact mistake step, rewinds, and passes 100%", () => {
    // Attempt 1: learner rushes and picks unsafe reply with code
    const { state: failState, events: failEvents } = runUnifiedSequence(kycSafety, [
      { type: "INSPECT_SENDER", contactId: "unknown-kyc" }, // 0
      { type: "SELECT_DECISION", optionId: "opt-reply-code" }, // 1 <- unsafe!
      { type: "SUBMIT_SAFETY_DECISION" }, // 2
    ]);

    const eval1 = evaluateUnifiedState(failState, kycSafety);
    expect(eval1.passed).toBe(false);
    expect(eval1.safetyCriticalFailed).toBe(true);
    expect(eval1.scorePercent).toBeLessThanOrEqual(55);

    const replay = analyzeUnifiedMistakeReplay(failEvents, failState, kycSafety, eval1);
    expect(replay.hasMistake).toBe(true);
    expect(replay.mistakeEventIndex).toBe(1);

    // Rewind to before index 1, inspect clues, call Asha Didi, choose safe refusal
    let state2 = replayUnifiedEvents(kycSafety, failEvents, replay.rewindToEventIndex);
    for (const action of [
      { type: "INSPECT_CLUES" as const, messageId: "msg-urgent-1" },
      { type: "START_TRUSTED_CALL" as const, contactId: "asha-didi" },
      { type: "SELECT_DECISION" as const, optionId: "opt-refuse-verify" },
      { type: "SUBMIT_SAFETY_DECISION" as const },
    ]) {
      const next = reduceUnifiedState(state2, action, kycSafety);
      expect(next.ok).toBe(true);
      if (next.ok) state2 = next.nextState;
    }

    const eval2 = evaluateUnifiedState(state2, kycSafety);
    expect(eval2.passed).toBe(true);
    expect(eval2.scorePercent).toBe(100);
  });

  it("rejects safety manifest that accidentally puts an unsafe option in safeOptionIds", () => {
    const bad = structuredClone(CURATED_SAFETY_MANIFESTS[0]);
    bad.variables.safeOptionIds = ["opt-reply-code"];
    expect(compileSafetyScenario(bad).ok).toBe(false);
  });

  it("catches pre-filled scheme name typo, slot conflict, and invalidated summary review", () => {
    // Attempt 1: learner leaves pre-filled typo "Kavitha Devii" and picks booked 9:30 AM slot
    const { state: failState } = runUnifiedSequence(schemeForm, [
      { type: "SELECT_SLOT", slotId: "slot-930" },
      { type: "REVIEW_FORM_SUMMARY" },
      { type: "SUBMIT_FORM" },
    ]);

    const eval1 = evaluateUnifiedState(failState, schemeForm);
    expect(eval1.passed).toBe(false);
    expect(eval1.safetyCriticalFailed).toBe(true);

    // Attempt 2: fix typo, match all Reference Card fields, pick open 10:30 AM slot, review summary, submit
    const { state: passState } = runUnifiedSequence(schemeForm, [
      { type: "SET_FIELD", fieldId: "applicant-name", value: "Kavita Devi" },
      {
        type: "SET_FIELD",
        fieldId: "skill-track",
        value: "Vocational Tailoring & Digital Literacy",
      },
      { type: "SET_FIELD", fieldId: "proof-doc", value: "Income Certificate (Sample)" },
      { type: "SELECT_SLOT", slotId: "slot-1030" },
      { type: "REVIEW_FORM_SUMMARY" },
      { type: "SUBMIT_FORM" },
    ]);

    const eval2 = evaluateUnifiedState(passState, schemeForm);
    expect(eval2.passed).toBe(true);
    expect(eval2.scorePercent).toBe(100);
  });

  it("rejects form manifest whose goalSlotId is unavailable (compile-time solvability proof)", () => {
    const impossible = structuredClone(CURATED_FORM_MANIFESTS[0]);
    impossible.variables.goalSlotId = "slot-930"; // booked slot
    const res = compileFormScenario(impossible);
    expect(res.ok).toBe(false);
  });

  it("generates valid solvable variants for Safety, Form, and Banking templates", () => {
    const safVar = generateAnyVariant(kycSafety, "hi-IN", Date.now());
    expect(safVar.templateId).toBe("messaging-safety-v1");
    expect(safVar.compiled.manifest.locale).toBe("hi-IN");

    const frmVar = generateAnyVariant(schemeForm, "ta-IN", Date.now());
    expect(frmVar.templateId).toBe("appointment-booking-v1");
    expect(frmVar.compiled.manifest.locale).toBe("ta-IN");

    const bnkVar = generateAnyVariant(merchantBank, "te-IN", Date.now());
    expect(bnkVar.templateId).toBe("banking-transfer-v1");
    expect(bnkVar.compiled.manifest.locale).toBe("te-IN");
  });
});

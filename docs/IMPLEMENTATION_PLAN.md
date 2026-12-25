# LifeLab — Architecture Review & Implementation Plan

**Track:** Learn a New Skill (Resolution 04) — Sarvam Year-End Hackathon  
**Timeline:** Dec 25, 2026 (evening IST) → Dec 29, 2026 6:00 PM IST (internal cutoff; hard deadline Dec 30 12:00 AM IST)  
**Budget:** 1,000 hackathon credits (strict server-side telemetry, caching & 60%/80% circuit breakers)

---

## 1. Architecture Review & Key Improvements

The specification's core thesis—**AI compiles bounded scenario configurations while a deterministic engine executes state transitions, checks, and mistake replay**—is unusually strong for a hackathon because it eliminates hallucinated grading and enables genuine skill transfer. We improve upon the baseline proposal in five high-leverage ways:

1. **Compile-Time Solvability Proof (`compile-scenario.ts`)**
   - Every AI-generated or curated manifest is validated with strict Zod schemas (`.strict()`, bounded numeric ranges, integer paise, cross-reference checks) **and** verified to have a valid winning action sequence before rendering. Unsatisfiable goals (e.g., `maxTotalPaise` lower than `goalItems + deliveryFeePaise`) are rejected and retried once, then safely fallen back to a labelled curated lesson.
2. **Event-Sourced Immutable Attempts + Exact Step Rewind (`reducer.ts`, `replay.ts`)**
   - Rather than storing only mutable form state, every action is stored as an idempotent `SessionEvent` with canonical pre/post snapshots. Rewinding creates a new `attemptId` branched directly at the first failed or consequential event, preserving Attempt #1 immutably so the learner (and judges!) see concrete attempt-over-attempt progress.
3. **Strict Separation of Objective Grading vs. AI Coaching (`rules.ts` vs. `prism.ts` / `llm.ts`)**
   - Hard outcomes (cart contents, exact paise total, fee inspection, address selection, recipient verification, slot conflicts) are evaluated purely deterministically.
   - `sarvam-prism` (`/v2/systemone`) classifies learner confusion/error category with calibrated probabilities, while `sarvam-105b` generates short, empathetic native-language hints—explicitly displayed in a separate Coaching panel and never overriding programmatic checks.
4. **Credit-Safe Sarvam Adapter Layer (`src/integrations/sarvam/`)**
   - Verified against latest Dec 25, 2026 Sarvam docs:
     - `sarvam-105b` via `POST /v2/chat/completions` with strict `response_format: { type: "json_schema" }` and `x-session-affinity` for prompt caching.
     - `saaras:v4` via `POST /speech-to-text` (push-to-talk ≤30s, `transcribe` / `codemix`).
     - `bulbul:v4-flash` via `POST /text-to-speech` (200+ persona voices, `bulbul:v3` fallback, content-hash disk cache).
     - `sarvam-prism` via `POST /v2/systemone` (`noul`, `choice`, `score` calibrated decisions at ₹4/M input, ₹0 output).
     - `mayura:v1` / `sarvam-translate:v1` via `POST /translate` with `numerals_format: "international"` so currency/quantities never drift across scripts, cached by `(model, locale, textHash)`.
   - Honest mode detection: real `Live Sarvam` when `SARVAM_API_KEY` is configured and within quota; explicitly labelled `Curated Offline Mode` otherwise—never fake API responses.
5. **Accessible, Mobile-First Indian UI**
   - Warm high-contrast paper/ink aesthetic with terracotta/emerald accents, ≥48px touch targets, Indic script-ready typography (`Noto Sans` + `Plus Jakarta Sans`), always-visible `SIMULATION — NO REAL TRANSACTION` indicator, push-to-talk with explicit consent + seamless text fallback.

---

## 2. Prioritized Implementation Checklist & Daily Milestones

### Day 1 — Dec 25 (Tonight): Core Engine + Vertical Slice #1 (Commerce)
- [x] Verify latest Sarvam API endpoints, models, and pricing (105B, Saaras v4, Bulbul v4-flash, Prism, Mayura/Translate, Dictate)
- [x] Initialize Next.js App Router + TypeScript + Tailwind + Zod + Vitest stack
- [x] Implement reusable Simulation Kernel: `scenario-schema.ts`, `template-registry.ts`, `compile-scenario.ts`, `reducer.ts`, `rules.ts`, `replay.ts`
- [x] Implement Template #1 (`commerce-order-v1`) with 3 curated scenarios (Dinner order, Morning groceries, Pharmacy basics) + variant generator
- [x] Implement real Sarvam adapters (`client.ts`, `llm.ts`, `speech.ts`, `tts.ts`, `translate.ts`, `prism.ts`) + content-hash cache + credit usage ledger
- [x] Implement API routes: `/api/scenarios/generate`, `/api/scenarios/[id]`, `/api/sessions`, `/api/sessions/[id]/events`, `/api/sessions/[id]/coach`, `/api/sessions/[id]/retry`, `/api/speech/transcribe`, `/api/speech/synthesize`, `/api/translate`, `/api/health`
- [x] Build mobile-first Home, Goal Review, Practice, Mistake Replay, and Results views
- [x] Write & pass unit + compiler tests (15/15 passing: paise arithmetic, solvability, prompt injection rejection, replay branching)
- [x] Start local dev server for Narendra verification (`http://localhost:3005`)
- [ ] *(Narendra action)* Submit Checkpoint 1 Blueprint before 11:59 PM IST, add `SARVAM_API_KEY` in `.env.local` for live smoke test, approve GitHub repo push

### Day 2 — Dec 26: Live Sarvam Smoke Tests + Voice Polish + Multilingual Flow
- [ ] Run live opt-in smoke tests against all 5 P0 Sarvam APIs (`105b`, `saaras:v4`, `bulbul:v4-flash`, `prism`, `translate`) and record sanitized evidence
- [ ] Verify push-to-talk audio recording (`MediaRecorder`) → Saaras v4 → editable transcript → Goal generation → Bulbul v4-flash coach audio
- [ ] Verify language switcher localizes UI + scenario labels via cached Translate while preserving exact paise/quantities
- [ ] End-to-end Playwright smoke test of Commerce: wrong quantity → deterministic error → native coach feedback → rewind → corrected retry → new variant

### Day 3 — Dec 27: Multi-Template Proof (3 Task Families, 1 Engine)
- [ ] Implement Template #2 (`messaging-safety-v1`): video call trusted contact + safe refusal/verification of fictional suspicious message (reusing same reducer/replay/results protocol)
- [ ] Implement Template #3 (`appointment-booking-v1`): schedule/reschedule appointment with conflict checking, missing-field prompts, and structured form confirmation
- [ ] Add Prism confusion/read-back triage into Coach & Results panels
- [ ] Begin 10 Indian languages test matrix (hi-IN, te-IN, ta-IN, kn-IN, bn-IN, mr-IN, gu-IN, ml-IN, pa-IN, od-IN + en-IN)

### Day 4 — Dec 28: P1 Integrations + Adult User Testing + Preview Deploy
- [ ] If P0 is 100% green: add **Dictate** (`POST /v2/dictate`) for long-form goal dictation & **Document AI** (`Parse/Extract`) Creator Mode to import an authorized menu/price list into a validated `commerce-order-v1` lesson
- [ ] Test with 3–5 consenting adult learners across languages/backgrounds; log real observations without exaggerating
- [ ] Complete 10-language verification matrix with recorded evidence
- [ ] Deploy public preview (with Narendra approval) and enforce public rate limits + judge credit reserve
- [ ] Feature freeze by Dec 28 night

### Day 5 — Dec 29 (Submit by 6:00 PM IST): Final QA, Demo & Submission
- [ ] Clean-clone verification (`npm install`, `npm test`, `npm run build`), accessibility & security audit
- [ ] Finalize README with architecture diagram, setup steps, language matrix, verified credit spend, and honest limitations
- [ ] Record 90–120s demo video following Section 8 script
- [ ] Submit genuine Sarvam product feedback report (`https://tally.so/r/EqK2bo`)
- [ ] Submit official final submission form before 6:00 PM IST and update leaderboard to Shipped

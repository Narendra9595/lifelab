# LifeLab.

**Real life. Zero risk.**

Built for the **Sarvam Year-End Hackathon** under the **Learn a New Skill (Resolution 04)** track.

LifeLab is a multilingual, mistake-first interactive practice simulator for everyday Indian learners. Instead of passively reading advice or chatting with a bot, users interact with realistic, purpose-built simulated applications—making mistakes safely where nothing is at risk, receiving voice-to-voice coaching in 11 Indian languages, rewinding to the exact mistaken step, and proving mastery on a fresh variant.

---

## Four Purpose-Built Practice Applications (Powered by One Shared Engine)

1. **Digital Banking (`banking-transfer-v1`)** — Simulated account balances, recipient handle verification (catching unverified lookalike handles), rupee amount entry (catching accidental extra zeros), and transfer confirmation sheets.
2. **Messaging & Digital Safety (`messaging-safety-v1`)** — Two-pane practice messenger with conversations, contact verification drawer, practice video calls with trusted contacts, inspectable fictional attachments, and safe refusal/reporting actions.
3. **Government Services & Appointments (`appointment-booking-v1`)** — Multi-step citizen portal (`Applicant Details → Document Upload → Verification Slot → Application Review`) with a sample fictional reference sheet and slot-conflict detection.
4. **Food Ordering & Smart Spending (`commerce-order-v1`)** — Two-view storefront (`Catalogue` with category filters and cart steppers → `Cart & Checkout` with delivery addresses, expandable itemized bill breakdown, and simulated payment methods).

Learners can pick any of **9 curated Indian scenarios** grounded in public advisories (PIB, CERT-In, NTA, UNICEF India, CSBC) **or describe any supported skill** in their own words/voice to compile a personalized, schema-validated simulation on the fly.

---

## Architecture: AI-Assisted Simulation Compiler

- **AI configures bounded variables — never arbitrary code or grades:** `sarvam-prism` (`/v2/systemone`) performs calibrated System-1 routing across the 4 app templates (or honestly reports `unsupported`), and `sarvam-105b` compiles strict JSON Schema variables (`src/domain/`).
- **Compile-time safety & solvability proofs:** Rejects unknown fields, URLs, HTML, real-credential requests, prompt injection, broken IDs, unavailable goal slots, overdrafts, and unsatisfiable budgets before rendering.
- **Deterministic state machine & exact Mistake Replay:** Every interaction dispatches a typed event to a pure server reducer (`src/domain/unified-engine.ts`). Mistakes pinpoint the exact consequential event and branch a clean `Attempt #2` via Rewind while preserving `Attempt #1` immutably for comparison.
- **Separate Contextual AI Tutor:** Observes live state changes quietly and offers voice-to-voice coaching (`Saaras v4` → `Sarvam 105B` + `Sarvam Prism` → `Bulbul v4-flash`) and cached `Mayura` localization across 11 Indian languages.

---

## Verified Sarvam AI Integrations

| Product | Model | Endpoint | Role in LifeLab |
|---|---|---|---|
| **Sarvam 105B** | `sarvam-105b` | `POST /v2/chat/completions` | Structured scenario compilation + grounded contextual tutoring (`x-session-affinity`) |
| **Sarvam Prism** | `sarvam-prism` | `POST /v2/systemone` | Calibrated System-1 template routing + learner confusion triage (separate from deterministic grades) |
| **Saaras** | `saaras:v4` | `POST /speech-to-text` | Consent-based push-to-talk Indian speech-to-text (≤30s) |
| **Bulbul** | `bulbul:v4-flash` (`bulbul:v3` fallback) | `POST /text-to-speech` | Native-language tutor & mistake-replay voice synthesis (SHA-256 cached) |
| **Mayura / Translate** | `mayura:v1` / `sarvam-translate:v1` | `POST /translate` | Cached multilingual lesson localization preserving exact 0–9 numerals |

---

## Local Setup & Verification

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment
```bash
cp .env.example .env.local
# Set SARVAM_API_KEY in .env.local (never commit .env or .env.local)
```

If `SARVAM_API_KEY` is omitted, LifeLab runs cleanly in **Curated Offline Mode** (honestly labelled) without ever faking live API calls.

### 3. Run verification & start locally
```bash
npm run typecheck
npm test          # 23/23 unit & compiler guardrail tests
npm run build
npm run dev
```

### 4. Opt-in Live Sarvam Smoke Test
```bash
npm run smoke:sarvam
```

---

## Safety & Scope Boundaries

- **Simulation only:** All shops, banks, balances, contacts, attachments, and portals are fictional and visibly marked **SIMULATION — NO REAL TRANSACTION**.
- **No real transactions or PII:** Never collects real bank details, OTPs, UPI PINs, or identity numbers; microphone activates strictly on deliberate button tap.
- **Honest limitations:** Requests outside the 4 verified simulation templates are clearly labelled unsupported rather than faked.

---

## Tracking Docs

- Architecture & Daily Milestones: [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)
- Live Progress & Sarvam Integration Ledger: [docs/STATUS.md](docs/STATUS.md)
- Hackathon Leaderboard Tracker: [docs/LEADERBOARD_TRACKER.md](docs/LEADERBOARD_TRACKER.md)

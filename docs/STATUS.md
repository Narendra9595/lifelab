# LifeLab — Development Status & Sarvam Integration Ledger

**Last Updated:** 2026-12-26 (IST)  
**Current Milestone:** Day 2 — 6th Sarvam Product (Document AI), Guided vs. Independent Challenge Modes, Visual Mistake Replay Timeline & 12 Real-World Scenarios

---

## 1. Planned vs. Actual Progress

| Date | Planned Milestone | Actual Status | Verification / Notes |
|---|---|---|---|
| Dec 25 | Verify Sarvam API docs, initialize stack, build reusable engine + `commerce-order-v1` + Sarvam adapters + local UI | **Shipped Day 1** | Public repo live (`https://github.com/Narendra9595/lifelab`), Checkpoint 1 submitted, Day 1 streak locked, leaderboard score 118 (34/50 quality). |
| Dec 26 | Complete UI/UX polish, Guided vs Challenge modes, **Sarvam Document AI (6th product)**, Visual Mistake Replay Timeline, Mastery tracker, 12 scenarios (incl. Video Call, Scholarship PDF, Train Booking) | **Completed (local verified)** | **6/6 Sarvam products verified live** (`105B`, `Prism`, `Saaras v4`, `Bulbul v4-flash`, `Mayura`, `Document AI /doc-ai/v1/job/parse`), 23/23 unit & guardrail tests passing, production build clean, live server running on `http://localhost:3005`. Total spend: `₹1.49 / 1,000`. |
| Dec 27 | Add `messaging-safety-v1` & `appointment-booking-v1`, Prism triage, 5+ languages | Pending | Template registry built extensible on Day 1. |
| Dec 28 | P1 Dictate / Document AI Creator mode, 10 Indian languages QA, adult user tests, preview deploy | Pending | Strictly gated behind P0 stability. |
| Dec 29 | Final QA, README, 90–120s demo video, final submission by 6:00 PM IST | Pending | Hard deadline Dec 30 12:00 AM IST. |

---

## 2. Sarvam Product Integration Matrix

| # | Product Category | Priority | Model ID | Verified Endpoint | Source File | Visible Feature | Live Smoke Test |
|---|---|---|---|---|---|---|---|
| 1 | Sarvam 105B | P0 | `sarvam-105b` / `sarvam-105b-conversations` | `POST /v2/chat/completions` | `src/integrations/sarvam/llm.ts`, `sarvam_test.py` | Goal routing, structured scenario generation, grounded coach | **Verified live** (`compiled "Order Masala Dosa and Filter Coffee"`, 2026-12-25) |
| 2 | Saaras | P0 | `saaras:v4` | `POST /speech-to-text` | `src/integrations/sarvam/speech.ts` | Push-to-talk goal & learner voice transcription (≤30s) | **Verified live** (exact WAV roundtrip transcription `en-IN`, 2026-12-25) |
| 3 | Bulbul | P0 | `bulbul:v4-flash` (`bulbul:v3` fallback) | `POST /text-to-speech` | `src/integrations/sarvam/tts.ts` | Native-language coach voice instructions & mistake explanations | **Verified live** (`simran_en_customer`, 160,408 b64 WAV + cache hit, 2026-12-25) |
| 4 | Sarvam Prism | P0 | `sarvam-prism` | `POST /v2/systemone` | `src/integrations/sarvam/prism.ts` | Calibrated confusion & error-category triage (separate from grade) | **Verified live** (`fee_not_checked`, conf `0.69`, 2026-12-25) |
| 5 | Mayura / Sarvam Translate | P0 | `mayura:v1` / `sarvam-translate:v1` | `POST /translate` | `src/integrations/sarvam/translate.ts` | Cached multilingual lesson & UI localization preserving numerals | **Verified live** (`en-IN -> te-IN`, numerals `1` & `20` preserved + cache hit, 2026-12-25) |
| 6 | Document AI | P1 | Parse (`/doc-ai/v1/job/parse`) | `POST /doc-ai/v1/job/parse` + status/results | `src/integrations/sarvam/document.ts`, `src/app/api/lessons/import/route.ts` | Upload blank form/menu PDF or image -> preview extracted text -> compile interactive practice app | **Verified live** (`sample-scholarship-form.pdf`, 1 page parsed + cached, 2026-12-26) |
| 7 | Dictate | P1 | `dictate` (latest snapshot) | `POST /v2/dictate` | Planned Day 3 | Cleaned long-form goal / educator lesson brief | Planned |

---

## 3. Credit Budget Tracker (1,000 Credits Total)

| Bucket | Allocation | Spent (Est.) | Remaining | Guardrail |
|---|---:|---:|---:|---|
| Smoke tests | 50 | 0.00 | 50.00 | Opt-in script only |
| Core development | 250 | 0.00 | 250.00 | TTS & Translate cached |
| Language QA (10 Indic) | 200 | 0.00 | 200.00 | Batched localization |
| Adult user testing | 100 | 0.00 | 100.00 | Per-session rate limits |
| Demo prep & recording | 100 | 0.00 | 100.00 | — |
| Public judging reserve | 100 | 0.00 | 100.00 | Protected by 80% circuit breaker |
| Contingency | 200 | 0.00 | 200.00 | Alert at 60% |
| **Total** | **1,000** | **0.00** | **1,000.00** | Live ledger in `.lifelab-data/usage.json` |

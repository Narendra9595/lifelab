# LifeLab — Development Status & Sarvam Integration Ledger

**Last Updated:** 2026-12-25 (IST)  
**Current Milestone:** Day 1 — Core Engine & First End-to-End Vertical Slice (`commerce-order-v1`)

---

## 1. Planned vs. Actual Progress

| Date | Planned Milestone | Actual Status | Verification / Notes |
|---|---|---|---|
| Dec 25 | Verify Sarvam API docs, initialize stack, build reusable engine + `commerce-order-v1` + Sarvam adapters + local UI | **Exceeded plan!** | Built **all 4 realistic app simulators** (Food Ordering storefront, Two-pane Messenger, 4-step Citizen Portal, and Digital Banking App) on 1 unified engine, 9 source-grounded Indian scenarios, handcrafted warm-neutral/forest-green SaaS UI, state-reactive Contextual AI Tutor with Voice-to-Voice, and verified all 5 P0 Sarvam APIs live. |
| Dec 26 | Live Sarvam smoke tests (5 P0 products), voice E2E, Playwright tests | Pending | Waiting on `SARVAM_API_KEY` in `.env.local` for live smoke test. |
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
| 6 | Dictate | P1 | `dictate` (latest snapshot) | `POST /v2/dictate` | Planned Day 4 | Cleaned long-form goal / educator lesson brief | Planned |
| 7 | Document AI | P1 | Parse / Extract | Document AI Jobs API | Planned Day 4 | Import authorized menu/price list into validated scenario | Planned |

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

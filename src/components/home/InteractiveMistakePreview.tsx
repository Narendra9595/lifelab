"use client";

import { useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Landmark,
  MessageSquare,
  RotateCcw,
  Store,
  Volume2,
  XCircle,
} from "lucide-react";

interface PreviewApp {
  id: "banking" | "messaging" | "government" | "food";
  scenarioId: string;
  tab: string;
  appTitle: string;
  screenSnippet: string;
  mistakeLabel: string;
  mistakeDetail: string;
  fixedDetail: string;
  tutorNote: string;
  sourceRef: string;
}

const PREVIEW_APPS: PreviewApp[] = [
  {
    id: "banking",
    scenarioId: "curated-banking-merchant-1",
    tab: "Digital banking",
    appTitle: "JanSeva Practice Bank · Balance ₹12,450",
    screenSnippet:
      "Transfer to Ramesh Kirana Store (`ramesh.kirana@janseva`) · Target: ₹450",
    mistakeLabel: "State change detected · Extra zero & lookalike payee",
    mistakeDetail: "Selected unverified `ramesh99fast@unknown` and left ₹4,500 entered",
    fixedDetail: "Verified `ramesh.kirana@janseva`, fixed to ₹450 & confirmed balance ₹12,000",
    tutorNote:
      "Before confirming, verify the merchant handle and check that you didn't add an extra zero.",
    sourceRef: "PIB financial cyber-fraud & digital payment complaints",
  },
  {
    id: "messaging",
    scenarioId: "curated-safety-kyc-1",
    tab: "Messaging",
    appTitle: "SafeChat Messenger · 2 conversations",
    screenSnippet:
      "Unsaved sender: “Your KYC expires at 9 PM. Reply with your verification code now.”",
    mistakeLabel: "State change detected · Unsafe reply drafted",
    mistakeDetail: "Replied to unsaved number without inspecting contact info or attachment",
    fixedDetail: "Inspected unsaved profile, video-called Asha Didi & reported safely",
    tutorNote:
      "Legitimate banks never ask for verification codes in chat. Inspect contact info first.",
    sourceRef: "CERT-In Digital Safety Compass · PIB 2021–2025",
  },
  {
    id: "government",
    scenarioId: "curated-scheme-form-1",
    tab: "Government services",
    appTitle: "Pragati Skill Grant · 4-step portal",
    screenSnippet:
      "Applicant Details → Documents → Verification Slot → Application Review",
    mistakeLabel: "State change detected · Name typo & slot conflict",
    mistakeDetail: "Left pre-filled spelling 'Kavitha Devii' and picked booked 9:30 AM slot",
    fixedDetail: "Matched 'Kavita Devi', attached Income Certificate & chose open 10:30 AM slot",
    tutorNote:
      "Check spellings letter-by-letter against your ID sheet before moving to review.",
    sourceRef: "NTA application correction window guidance",
  },
  {
    id: "food",
    scenarioId: "curated-commerce-dinner-1",
    tab: "Food ordering",
    appTitle: "Saffron Tiffin House · Catalogue & Checkout",
    screenSnippet: "Goal: 1 Masala Dosa (₹60) + 1 Idli Plate (₹30) + ₹20 delivery within ₹110",
    mistakeLabel: "State change detected · Cart over budget (₹140)",
    mistakeDetail: "Added 2 Idli Plates and checked out without expanding bill details",
    fixedDetail: "Rewound cart to 1 Dosa + 1 Idli, inspected ₹20 delivery fee & stayed at ₹110",
    tutorNote:
      "Expand the bill breakdown after every cart change so delivery fees never surprise you.",
    sourceRef: "PIB Dec 2026 consumer grievances (2.18L/month)",
  },
];

export function InteractiveMistakePreview({
  onLaunchScenario,
}: {
  onLaunchScenario: (scenarioId: string) => void;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [rewound, setRewound] = useState(false);

  const item = PREVIEW_APPS[activeIdx];

  return (
    <div className="surface-panel overflow-hidden">
      {/* App Family Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-4 py-2.5">
        <div
          className="flex flex-wrap items-center gap-1"
          role="tablist"
          aria-label="Simulated applications preview"
        >
          {PREVIEW_APPS.map((tabItem, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={tabItem.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveIdx(idx);
                  setRewound(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? "bg-[var(--surface-card)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-[var(--shadow-xs)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {tabItem.id === "banking" && <Building2 className="h-3.5 w-3.5" />}
                {tabItem.id === "messaging" && <MessageSquare className="h-3.5 w-3.5" />}
                {tabItem.id === "government" && <Landmark className="h-3.5 w-3.5" />}
                {tabItem.id === "food" && <Store className="h-3.5 w-3.5" />}
                <span>{tabItem.tab}</span>
              </button>
            );
          })}
        </div>

        <span className="text-xs text-[var(--ink-muted)]">{item.appTitle}</span>
      </div>

      {/* Interactive Split Workspace Preview */}
      <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] md:grid-cols-12 md:divide-x md:divide-y-0">
        {/* Simulated App Panel */}
        <div className="md:col-span-7 p-5 sm:p-6 space-y-4 bg-[var(--surface-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--ink-muted)]">
              Live simulated application
            </span>
            <span
              className={`inline-flex items-center gap-1 text-xs font-medium ${
                rewound ? "text-[var(--status-pass)]" : "text-[var(--status-fail)]"
              }`}
            >
              {rewound ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Verified after rewind</span>
                </>
              ) : (
                <>
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Mistake caught safely</span>
                </>
              )}
            </span>
          </div>

          <p className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-4 py-3 text-sm text-[var(--ink-primary)]">
            {item.screenSnippet}
          </p>

          {!rewound ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--status-fail-border)] bg-[var(--status-fail-soft)] px-4 py-3 space-y-1">
              <p className="text-xs font-semibold text-[var(--status-fail)]">{item.mistakeLabel}</p>
              <p className="text-xs text-[var(--ink-secondary)]">{item.mistakeDetail}</p>
            </div>
          ) : (
            <div className="rounded-[var(--radius-md)] border border-[var(--status-pass-border)] bg-[var(--status-pass-soft)] px-4 py-3 space-y-1">
              <p className="text-xs font-semibold text-[var(--status-pass)]">
                Attempt #2 · All deterministic checks passed
              </p>
              <p className="text-xs text-[var(--ink-primary)]">{item.fixedDetail}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setRewound(!rewound)}
              className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>{rewound ? "Show mistake state" : "Rewind & fix"}</span>
            </button>

            <button
              type="button"
              onClick={() => onLaunchScenario(item.scenarioId)}
              className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
            >
              <span>Launch this app</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Separate Contextual AI Tutor Panel */}
        <div className="md:col-span-5 p-5 sm:p-6 bg-[var(--surface-canvas)] flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--ink-primary)]">Contextual AI Tutor</span>
              <span className="inline-flex items-center gap-1 text-[var(--accent-primary)] font-medium">
                <Volume2 className="h-3.5 w-3.5" />
                Voice in 11 languages
              </span>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 text-sm text-[var(--ink-secondary)] leading-relaxed">
              “{item.tutorNote}”
            </div>

            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              The tutor stays quiet while you explore and steps in when real state changes reveal
              a risk or mistake.
            </p>
          </div>

          <p className="border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--ink-muted)]">
            Reference: {item.sourceRef}
          </p>
        </div>
      </div>
    </div>
  );
}

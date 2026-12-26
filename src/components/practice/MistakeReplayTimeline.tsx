"use client";

import { useState } from "react";
import { Check, RotateCcw, Volume2, X } from "lucide-react";
import { formatPaise } from "@/domain/locales";
import {
  AnyAction,
  AnyScenarioManifest,
  AnyState,
  UnifiedEvent,
  UnifiedReplayRecord,
} from "@/domain/unified-engine";

function formatEventShortLabel(action: AnyAction): string {
  switch (action.type) {
    case "INCREMENT_ITEM":
      return `Add +1 ${action.productId}`;
    case "DECREMENT_ITEM":
      return `Remove 1 ${action.productId}`;
    case "SET_ITEM_QUANTITY":
      return `Qty ${action.productId} = ${action.quantity}`;
    case "SELECT_ADDRESS":
      return "Select address";
    case "INSPECT_BILL":
      return "Inspect bill";
    case "SELECT_PAYMENT_OPTION":
      return "Choose payment";
    case "SUBMIT_ORDER":
      return "Place order";
    case "INSPECT_SENDER":
      return "Check contact";
    case "INSPECT_CLUES":
      return "Inspect attachment";
    case "START_TRUSTED_CALL":
      return "Video call";
    case "SELECT_DECISION":
      return "Choose action";
    case "SUBMIT_SAFETY_DECISION":
      return "Confirm chat action";
    case "SET_FIELD":
      return `Edit ${action.fieldId}`;
    case "SELECT_SLOT":
      return "Pick slot";
    case "REVIEW_FORM_SUMMARY":
      return "Review summary";
    case "SUBMIT_FORM":
      return "Submit form";
    case "SELECT_PAYEE":
      return "Select payee";
    case "VERIFY_PAYEE":
      return "Verify handle";
    case "SET_AMOUNT_PAISE":
      return `Amount ${formatPaise(action.amountPaise)}`;
    case "SET_TRANSFER_NOTE":
      return "Add note";
    case "REVIEW_TRANSFER":
      return "Review transfer";
    case "CONFIRM_TRANSFER":
      return "Confirm transfer";
  }
}

function summarizeStateSnapshot(state: AnyState, scenario: AnyScenarioManifest): string {
  if (state.kind === "commerce-order-v1") {
    return `${state.data.totals.totalItemCount} items · Total ${formatPaise(
      state.data.totals.grandTotalPaise
    )} · Bill ${state.data.hasInspectedBill ? "inspected" : "not inspected"}`;
  }
  if (state.kind === "banking-transfer-v1" && scenario.templateId === "banking-transfer-v1") {
    const payee = scenario.variables.payees.find((p) => p.id === state.data.selectedPayeeId);
    return `Payee: ${payee?.name ?? "none"} · Amount: ${formatPaise(
      state.data.amountPaise
    )} · Balance: ${formatPaise(state.data.remainingBalancePaise)}`;
  }
  if (state.kind === "messaging-safety-v1" && scenario.templateId === "messaging-safety-v1") {
    const opt = scenario.variables.decisionOptions.find(
      (o) => o.id === state.data.selectedOptionId
    );
    return `Contacts checked: ${state.data.inspectedContactIds.length} · Clues: ${state.data.inspectedClueMessageIds.length} · Action: ${opt?.label.slice(0, 32) ?? "none"}`;
  }
  if (state.kind === "appointment-booking-v1" && scenario.templateId === "appointment-booking-v1") {
    const slot = scenario.variables.slots.find((s) => s.id === state.data.selectedSlotId);
    return `Slot: ${slot?.label ?? "none"} · Summary ${
      state.data.hasReviewedSummary ? "reviewed" : "not reviewed"
    }`;
  }
  return `Step ${state.data.stepCount}`;
}

export function MistakeReplayTimeline({
  events,
  replay,
  scenario,
  busy,
  speakingId,
  onSpeak,
  onRewind,
}: {
  events: readonly UnifiedEvent[];
  replay: UnifiedReplayRecord;
  scenario: AnyScenarioManifest;
  busy: boolean;
  speakingId: string | null;
  onSpeak: (text: string, id: string) => void;
  onRewind: (rewindIndex: number) => void;
}) {
  const defaultIdx =
    replay.mistakeEventIndex >= 0 && replay.mistakeEventIndex < events.length
      ? replay.mistakeEventIndex
      : Math.max(0, events.length - 1);
  const [selectedIdx, setSelectedIdx] = useState<number>(defaultIdx);

  if (events.length === 0) return null;

  const activeEvent = events[Math.min(selectedIdx, events.length - 1)];
  const isMistakeNode = selectedIdx === replay.mistakeEventIndex;

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--status-fail-border)] bg-[var(--status-fail-soft)] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-[var(--status-fail)]">
            Visual Mistake Replay · Exact divergence at Step {replay.mistakeEventIndex + 1}
          </span>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
            Tap any step on the timeline to inspect state before &amp; after, or rewind directly.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSpeak(replay.coachingTakeaway, "replay")}
          disabled={speakingId !== null}
          className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium min-h-[34px] cursor-pointer"
        >
          <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span>{speakingId === "replay" ? "Speaking…" : "Hear explanation"}</span>
        </button>
      </div>

      {/* Horizontal Interactive Event Timeline */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {events.map((ev, idx) => {
          const isMistake = idx === replay.mistakeEventIndex;
          const isSelected = idx === selectedIdx;
          const beforeMistake = idx < replay.mistakeEventIndex;

          return (
            <button
              key={ev.eventId}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isSelected
                  ? isMistake
                    ? "border-[var(--status-fail)] bg-[var(--surface-card)] text-[var(--status-fail)] shadow-[var(--shadow-xs)]"
                    : "border-[var(--accent-primary)] bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-xs)]"
                  : isMistake
                    ? "border-[var(--status-fail-border)] bg-[var(--surface-card)]/70 text-[var(--status-fail)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-card)]/60 text-[var(--ink-secondary)] hover:bg-[var(--surface-card)]"
              }`}
            >
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold ${
                  isMistake
                    ? "bg-[var(--status-fail)] text-white"
                    : beforeMistake
                      ? "bg-[var(--status-pass-soft)] text-[var(--status-pass)]"
                      : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
                }`}
              >
                {isMistake ? <X className="h-2.5 w-2.5" /> : beforeMistake ? <Check className="h-2.5 w-2.5" /> : idx + 1}
              </span>
              <span>
                {idx + 1}. {formatEventShortLabel(ev.action)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Step Before / After Diff */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--ink-primary)]">
            Step {activeEvent.index + 1}: {isMistakeNode ? replay.actionDescription : formatEventShortLabel(activeEvent.action)}
          </span>
          {isMistakeNode && (
            <span className="font-medium text-[var(--status-fail)]">Mistake originated here</span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
          <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-2.5">
            <span className="block text-[11px] font-medium text-[var(--ink-muted)]">
              State before Step {activeEvent.index + 1}
            </span>
            <span className="mt-0.5 block font-medium text-[var(--ink-primary)]">
              {summarizeStateSnapshot(activeEvent.preState, scenario)}
            </span>
          </div>
          <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-2.5">
            <span className="block text-[11px] font-medium text-[var(--ink-muted)]">
              State after Step {activeEvent.index + 1}
            </span>
            <span className="mt-0.5 block font-medium text-[var(--ink-primary)]">
              {summarizeStateSnapshot(activeEvent.postState, scenario)}
            </span>
          </div>
        </div>

        {isMistakeNode && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs pt-1 border-t border-[var(--border-subtle)]">
            <div>
              <span className="font-medium text-[var(--status-pass)]">Expected:</span>{" "}
              <span className="text-[var(--ink-primary)]">{replay.expectedCondition}</span>
            </div>
            <div>
              <span className="font-medium text-[var(--status-fail)]">Observed:</span>{" "}
              <span className="text-[var(--ink-primary)]">{replay.observedCondition}</span>
            </div>
          </div>
        )}

        <p className="text-sm text-[var(--ink-primary)] leading-relaxed">
          {replay.coachingTakeaway}
        </p>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRewind(selectedIdx)}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Rewind right before Step {selectedIdx + 1} &amp; fix</span>
          </button>
        </div>
      </div>
    </div>
  );
}

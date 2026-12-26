"use client";

import { useState } from "react";
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  BankingAction,
  BankingScenarioManifest,
  BankingState,
} from "@/domain/banking-template";
import { formatPaise } from "@/domain/locales";

type BankStep = "payee" | "amount" | "confirm";

export function BankingSimulator({
  scenario,
  state,
  busy,
  onDispatch,
}: {
  scenario: BankingScenarioManifest;
  state: BankingState;
  busy: boolean;
  onDispatch: (action: BankingAction) => void;
}) {
  const vars = scenario.variables;
  const [step, setStep] = useState<BankStep>("payee");
  const [rupeeInput, setRupeeInput] = useState<string>(
    state.amountPaise > 0 ? String(state.amountPaise / 100) : ""
  );
  const [noteDraft, setNoteDraft] = useState(state.note);

  const selectedPayee = vars.payees.find((p) => p.id === state.selectedPayeeId);
  const projectedBalance = vars.startingBalancePaise - state.amountPaise;

  const commitAmount = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, "");
    const parsed = Number(cleaned);
    const paise = Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : 0;
    if (paise !== state.amountPaise) {
      onDispatch({ type: "SET_AMOUNT_PAISE", amountPaise: paise });
    }
  };

  const openConfirmStep = () => {
    commitAmount(rupeeInput);
    if (noteDraft !== state.note) {
      onDispatch({ type: "SET_TRANSFER_NOTE", note: noteDraft });
    }
    setStep("confirm");
    if (!state.hasReviewedTransfer && !state.submitted) {
      onDispatch({ type: "REVIEW_TRANSFER" });
    }
  };

  return (
    <section className="surface-panel overflow-hidden">
      {/* Realistic Account Summary Header */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-5 py-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">{vars.bankName}</h2>
              <p className="text-xs text-[var(--ink-muted)]">{vars.accountLabel}</p>
            </div>
          </div>

          <div className="text-right">
            <span className="block text-[11px] font-medium text-[var(--ink-muted)]">
              Simulated available balance
            </span>
            <span className="text-lg font-semibold tabular-nums text-[var(--ink-primary)]">
              {formatPaise(state.submitted ? state.remainingBalancePaise : vars.startingBalancePaise)}
            </span>
          </div>
        </div>

        {/* Transfer Flow Step Tabs */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: "payee", label: "1. Recipient" },
              { id: "amount", label: "2. Amount" },
              { id: "confirm", label: "3. Confirm" },
            ] as Array<{ id: BankStep; label: string }>
          ).map((t) => {
            const active = t.id === step;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.id === "confirm") openConfirmStep();
                  else {
                    if (step === "amount") commitAmount(rupeeInput);
                    setStep(t.id);
                  }
                }}
                className={`rounded-[var(--radius-sm)] border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* STEP 1: RECIPIENT PICKER */}
        {step === "payee" && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
              Select recipient or biller
            </h3>

            <div className="space-y-2.5">
              {vars.payees.map((payee) => {
                const selected = state.selectedPayeeId === payee.id;
                const inspected = state.verifiedPayeeIds.includes(payee.id);

                return (
                  <div
                    key={payee.id}
                    className={`rounded-[var(--radius-md)] border p-3.5 transition-colors space-y-2.5 ${
                      selected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/60"
                        : "border-[var(--border-subtle)] bg-[var(--surface-card)]"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <button
                        type="button"
                        disabled={state.submitted || busy}
                        onClick={() => onDispatch({ type: "SELECT_PAYEE", payeeId: payee.id })}
                        className="flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--ink-primary)]">
                            {payee.name}
                          </span>
                          {selected && (
                            <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--accent-primary)]">
                              <Check className="h-3.5 w-3.5" /> Selected
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-[var(--ink-muted)] mt-0.5">
                          {payee.handle} · {payee.bankLabel}
                        </p>
                      </button>

                      <button
                        type="button"
                        disabled={state.submitted || busy}
                        onClick={() => onDispatch({ type: "VERIFY_PAYEE", payeeId: payee.id })}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer min-h-[34px]"
                      >
                        <Info className="h-3.5 w-3.5" />
                        <span>{inspected ? "Checked" : "Verify handle"}</span>
                      </button>
                    </div>

                    {inspected && (
                      <div
                        className={`rounded-[var(--radius-sm)] border px-3 py-2 text-xs flex items-start gap-2 ${
                          payee.verified
                            ? "border-[var(--status-pass-border)] bg-[var(--status-pass-soft)] text-[var(--ink-primary)]"
                            : "border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] text-[var(--ink-primary)]"
                        }`}
                      >
                        {payee.verified ? (
                          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--status-pass)] mt-0.5" />
                        ) : (
                          <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--status-warn)] mt-0.5" />
                        )}
                        <span>{payee.verificationNote}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStep("amount")}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium cursor-pointer"
              >
                <span>Enter Amount</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: AMOUNT & NOTE */}
        {step === "amount" && (
          <div className="space-y-4">
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3.5 py-2.5 text-xs flex items-center justify-between">
              <span className="text-[var(--ink-muted)]">Paying to</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {selectedPayee ? `${selectedPayee.name} (${selectedPayee.handle})` : "Not selected yet"}
              </span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="bank-amount"
                className="block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Transfer amount (INR)
              </label>
              <div className="flex items-center rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-card)] px-3.5 py-2 focus-within:border-[var(--accent-primary)]">
                <span className="text-xl font-semibold text-[var(--ink-muted)] pr-2">₹</span>
                <input
                  id="bank-amount"
                  type="text"
                  inputMode="decimal"
                  disabled={state.submitted || busy}
                  value={rupeeInput}
                  placeholder="0"
                  onChange={(e) => setRupeeInput(e.target.value)}
                  onBlur={() => commitAmount(rupeeInput)}
                  className="w-full bg-transparent text-2xl font-semibold tabular-nums text-[var(--ink-primary)] focus:outline-none min-h-[44px]"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[100, 450, 500, 1280].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={state.submitted || busy}
                    onClick={() => {
                      setRupeeInput(String(preset));
                      commitAmount(String(preset));
                    }}
                    className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    ₹{preset}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={state.submitted || busy}
                  onClick={() => {
                    setRupeeInput("");
                    commitAmount("0");
                  }}
                  className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <p
                className={`text-xs ${
                  projectedBalance < 0 ? "text-[var(--status-fail)] font-medium" : "text-[var(--ink-muted)]"
                }`}
              >
                Simulated balance after transfer:{" "}
                <strong>{formatPaise(Math.max(0, projectedBalance))}</strong>
                {projectedBalance < 0 ? " (Insufficient simulated funds)" : ""}
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="bank-note"
                className="block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Payment note (optional)
              </label>
              <input
                id="bank-note"
                type="text"
                disabled={state.submitted || busy}
                value={noteDraft}
                placeholder="e.g. Monthly groceries or electricity bill"
                onChange={(e) => setNoteDraft(e.target.value)}
                onBlur={() => {
                  if (noteDraft !== state.note) {
                    onDispatch({ type: "SET_TRANSFER_NOTE", note: noteDraft });
                  }
                }}
                className="w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] min-h-[44px]"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  commitAmount(rupeeInput);
                  setStep("payee");
                }}
                className="btn-secondary inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={openConfirmStep}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium cursor-pointer"
              >
                <span>Review Transfer</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: TRANSACTION CONFIRMATION SHEET */}
        {step === "confirm" && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
              Transfer Confirmation
            </h3>

            <div className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm">
              <div className="flex justify-between gap-4 px-4 py-3">
                <span className="text-[var(--ink-muted)]">Recipient</span>
                <span className="font-semibold text-[var(--ink-primary)] text-right">
                  {selectedPayee?.name ?? "(Not selected)"}
                </span>
              </div>
              <div className="flex justify-between gap-4 px-4 py-3">
                <span className="text-[var(--ink-muted)]">Handle</span>
                <span className="font-mono text-xs text-[var(--ink-secondary)] text-right">
                  {selectedPayee?.handle ?? "—"}
                </span>
              </div>
              <div className="flex justify-between gap-4 px-4 py-3">
                <span className="text-[var(--ink-muted)]">Transfer amount</span>
                <span className="font-semibold tabular-nums text-[var(--ink-primary)]">
                  {formatPaise(state.amountPaise)}
                </span>
              </div>
              <div className="flex justify-between gap-4 px-4 py-3">
                <span className="text-[var(--ink-muted)]">Remaining simulated balance</span>
                <span className="font-semibold tabular-nums text-[var(--ink-primary)]">
                  {formatPaise(vars.startingBalancePaise - state.amountPaise)}
                </span>
              </div>
            </div>

            <p className="text-xs text-[var(--ink-muted)]">
              SIMULATION — NO REAL TRANSACTION. Practice transfers never request a real UPI PIN or
              move real money.
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
              <button
                type="button"
                onClick={() => setStep("amount")}
                className="btn-secondary inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Edit amount</span>
              </button>

              <button
                type="button"
                disabled={state.submitted || busy}
                onClick={() => onDispatch({ type: "CONFIRM_TRANSFER" })}
                className="btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>Confirm Practice Transfer</span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

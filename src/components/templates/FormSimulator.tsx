"use client";

import { useState } from "react";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Landmark,
  Loader2,
  Lock,
  Upload,
} from "lucide-react";
import { FormAction, FormScenarioManifest, FormState } from "@/domain/form-template";

type PortalStep = 0 | 1 | 2 | 3;

const PORTAL_STEPS: Array<{ id: PortalStep; label: string }> = [
  { id: 0, label: "Applicant Details" },
  { id: 1, label: "Documents" },
  { id: 2, label: "Centre Slot" },
  { id: 3, label: "Review & Submit" },
];

export function FormSimulator({
  scenario,
  state,
  busy,
  onDispatch,
}: {
  scenario: FormScenarioManifest;
  state: FormState;
  busy: boolean;
  onDispatch: (action: FormAction) => void;
}) {
  const vars = scenario.variables;
  const [step, setStep] = useState<PortalStep>(0);
  const [showRefSheet, setShowRefSheet] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, string>>(state.values);

  // Separate document-upload select fields from standard applicant fields for a true multi-step citizen portal
  const docFields = vars.fields.filter(
    (f) =>
      f.id.includes("doc") ||
      f.id.includes("proof") ||
      f.label.toLowerCase().includes("document") ||
      f.label.toLowerCase().includes("certificate")
  );
  const detailFields = vars.fields.filter((f) => !docFields.some((d) => d.id === f.id));

  const commitPendingDrafts = () => {
    for (const f of vars.fields) {
      const pending = drafts[f.id];
      if (pending !== undefined && pending !== (state.values[f.id] ?? "")) {
        onDispatch({ type: "SET_FIELD", fieldId: f.id, value: pending });
      }
    }
  };

  const goToStep = (next: PortalStep) => {
    commitPendingDrafts();
    setStep(next);
    if (next === 3 && !state.hasReviewedSummary && !state.submitted) {
      onDispatch({ type: "REVIEW_FORM_SUMMARY" });
    }
  };

  return (
    <section className="surface-panel overflow-hidden">
      {/* Citizen Portal Header */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-5 py-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
              <Landmark className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                {vars.portalName}
              </h2>
              <p className="truncate text-xs text-[var(--ink-muted)]">{vars.portalDisclaimer}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRefSheet((v) => !v)}
            className="btn-secondary px-3 py-1.5 text-xs font-medium min-h-[36px] cursor-pointer"
          >
            {showRefSheet ? "Hide sample ID sheet" : "View sample ID sheet"}
          </button>
        </div>

        {/* Multi-Step Progress Rail */}
        <nav aria-label="Portal steps" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {PORTAL_STEPS.map((s) => {
            const active = s.id === step;
            const completed = s.id < step || (s.id === 3 && state.hasReviewedSummary);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStep(s.id)}
                className={`flex items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    active
                      ? "bg-[var(--accent-primary)] text-white"
                      : completed
                        ? "bg-[var(--status-pass-soft)] text-[var(--status-pass)]"
                        : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
                  }`}
                >
                  {completed && !active ? <Check className="h-3 w-3" /> : s.id + 1}
                </span>
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-5 space-y-5">
        {/* Collapsible Applicant Reference Paper Sheet */}
        {showRefSheet && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-4 space-y-2.5">
            <span className="text-xs font-medium text-[var(--ink-muted)]">
              Your sample document sheet (fictional details to match)
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {vars.applicantReferenceCard.map((row) => (
                <div
                  key={row.label}
                  className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs"
                >
                  <span className="block text-[var(--ink-muted)]">{row.label}</span>
                  <span className="font-semibold text-[var(--ink-primary)]">{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 0: APPLICANT DETAILS */}
        {step === 0 && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
              Applicant Details
            </h3>
            {detailFields.map((field) => {
              const committedVal = state.values[field.id] ?? "";
              const displayVal = drafts[field.id] ?? committedVal;
              return (
                <div key={field.id} className="space-y-1.5">
                  <label
                    htmlFor={`field-${field.id}`}
                    className="block text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    {field.label}
                  </label>
                  {field.kind === "select" && field.options ? (
                    <select
                      id={`field-${field.id}`}
                      disabled={state.submitted || busy}
                      value={committedVal}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDrafts((prev) => ({ ...prev, [field.id]: val }));
                        onDispatch({ type: "SET_FIELD", fieldId: field.id, value: val });
                      }}
                      className="w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] min-h-[44px]"
                    >
                      <option value="">Select…</option>
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`field-${field.id}`}
                      type="text"
                      disabled={state.submitted || busy}
                      value={displayVal}
                      placeholder={field.placeholder ?? "Enter detail"}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [field.id]: e.target.value }))
                      }
                      onBlur={() => {
                        if (displayVal !== committedVal) {
                          onDispatch({ type: "SET_FIELD", fieldId: field.id, value: displayVal });
                        }
                      }}
                      className="w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] min-h-[44px]"
                    />
                  )}
                  {field.helperTip && (
                    <p className="text-xs text-[var(--ink-muted)]">{field.helperTip}</p>
                  )}
                </div>
              );
            })}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium cursor-pointer"
              >
                <span>Continue to Documents</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 1: SIMULATED DOCUMENT UPLOAD */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                Supporting Documents
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                Select a fictional sample file below — no personal documents are ever uploaded.
              </p>
            </div>

            {docFields.length > 0 ? (
              docFields.map((field) => {
                const selectedVal = state.values[field.id] ?? "";
                return (
                  <div key={field.id} className="space-y-2.5">
                    <p className="text-xs font-medium text-[var(--ink-secondary)]">
                      {field.label}
                    </p>
                    <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-canvas)] p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                        <Upload className="h-4 w-4 text-[var(--accent-primary)]" />
                        <span>Choose from sample practice files:</span>
                      </div>
                      <div className="space-y-2">
                        {(field.options ?? [field.expectedValue]).map((opt) => {
                          const active = selectedVal === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={state.submitted || busy}
                              onClick={() => {
                                setDrafts((prev) => ({ ...prev, [field.id]: opt }));
                                onDispatch({ type: "SET_FIELD", fieldId: field.id, value: opt });
                              }}
                              aria-pressed={active}
                              className={`flex w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                                active
                                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--ink-primary)] font-medium"
                                  : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                              }`}
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                <FileText className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                                <span className="truncate">{opt}</span>
                              </span>
                              <span className="text-xs text-[var(--ink-muted)] shrink-0">
                                {active ? "Attached" : "Attach PDF"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-4 text-sm text-[var(--ink-secondary)]">
                No extra document upload is required for this appointment. Continue to choose your
                verification slot.
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => goToStep(0)}
                className="btn-secondary inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium cursor-pointer"
              >
                <span>Continue to Slot</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: VERIFICATION / APPOINTMENT SLOT */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[var(--accent-primary)]" />
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                Select Appointment / Verification Slot
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {vars.slots.map((slot) => {
                const selected = state.selectedSlotId === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={state.submitted || busy}
                    onClick={() => onDispatch({ type: "SELECT_SLOT", slotId: slot.id })}
                    aria-pressed={selected}
                    className={`rounded-[var(--radius-md)] border p-3.5 text-left transition-colors cursor-pointer space-y-1.5 ${
                      selected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                        : slot.available
                          ? "border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]"
                          : "border-[var(--status-fail-border)] bg-[var(--status-fail-soft)]/70"
                    }`}
                  >
                    <p className="text-sm font-medium text-[var(--ink-primary)]">{slot.label}</p>
                    <p
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        slot.available ? "text-[var(--status-pass)]" : "text-[var(--status-fail)]"
                      }`}
                    >
                      {!slot.available && <Lock className="h-3 w-3" />}
                      <span>{slot.note ?? (slot.available ? "Available" : "Booked")}</span>
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="btn-secondary inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => goToStep(3)}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium cursor-pointer"
              >
                <span>Review Application</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: APPLICATION REVIEW & FINAL SUBMIT */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                Application Summary
              </h3>
              <button
                type="button"
                onClick={() => goToStep(0)}
                className="text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                Edit details
              </button>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm">
              {vars.fields.map((f) => (
                <div key={f.id} className="flex justify-between gap-4 px-4 py-3">
                  <span className="text-[var(--ink-muted)]">{f.label}</span>
                  <span className="font-medium text-[var(--ink-primary)] text-right">
                    {state.values[f.id] || "(Not entered)"}
                  </span>
                </div>
              ))}
              <div className="flex justify-between gap-4 px-4 py-3">
                <span className="text-[var(--ink-muted)]">Selected slot</span>
                <span className="font-medium text-[var(--ink-primary)] text-right">
                  {vars.slots.find((s) => s.id === state.selectedSlotId)?.label ?? "(Not selected)"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="btn-secondary inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Back</span>
              </button>

              <button
                type="button"
                disabled={state.submitted || busy}
                onClick={() => onDispatch({ type: "SUBMIT_FORM" })}
                className="btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>Submit Practice Application</span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import {
  Info,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  PhoneOff,
  Send,
  ShieldAlert,
  ShieldCheck,
  Video,
  VideoOff,
} from "lucide-react";
import {
  SafetyAction,
  SafetyScenarioManifest,
  SafetyState,
} from "@/domain/safety-template";

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function SafetySimulator({
  scenario,
  state,
  busy,
  onDispatch,
}: {
  scenario: SafetyScenarioManifest;
  state: SafetyState;
  busy: boolean;
  onDispatch: (action: SafetyAction) => void;
}) {
  const vars = scenario.variables;
  const firstMsgSenderId = vars.messages[0]?.senderId ?? vars.contacts[0]?.id;
  const [activeContactId, setActiveContactId] = useState<string>(firstMsgSenderId);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [callOverlayOpen, setCallOverlayOpen] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [callMuted, setCallMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);

  useEffect(() => {
    if (!callOverlayOpen) return;
    const timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [callOverlayOpen]);

  const activeContact =
    vars.contacts.find((c) => c.id === activeContactId) ?? vars.contacts[0];
  const threadMessages = vars.messages.filter((m) => m.senderId === activeContact.id);
  const isSenderInspected = state.inspectedContactIds.includes(activeContact.id);
  const isCalled = state.calledContactId === activeContact.id;
  const selectedOpt = vars.decisionOptions.find((o) => o.id === state.selectedOptionId);

  const handleOpenContactInfo = () => {
    setShowInfoDrawer((prev) => !prev);
    if (!isSenderInspected && !state.submitted) {
      onDispatch({ type: "INSPECT_SENDER", contactId: activeContact.id });
    }
  };

  return (
    <section className="surface-panel overflow-hidden">
      {/* Messenger Window Chrome */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-[var(--ink-primary)]">
            {vars.appTitle}
          </span>
        </div>
        <span className="text-xs text-[var(--ink-muted)]">Practice inbox · Fictional contacts</span>
      </div>

      {/* Two-Pane Messenger Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 min-h-[460px]">
        {/* Left Sidebar: Conversations / Contacts */}
        <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)]">
            <span className="text-xs font-medium text-[var(--ink-muted)]">Conversations</span>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {vars.contacts.map((contact) => {
              const active = contact.id === activeContact.id;
              const hasIncoming = vars.messages.some((m) => m.senderId === contact.id);
              return (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => {
                    setActiveContactId(contact.id);
                    setShowInfoDrawer(false);
                  }}
                  className={`flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--surface-card)] border-l-2 border-l-[var(--accent-primary)]"
                      : "hover:bg-[var(--surface-subtle)]/70"
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      contact.trusted
                        ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                        : "bg-[var(--surface-subtle)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {initials(contact.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="truncate text-sm font-medium text-[var(--ink-primary)]">
                        {contact.name}
                      </p>
                      {hasIncoming && !state.submitted && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                      )}
                    </div>
                    <p className="truncate text-xs text-[var(--ink-muted)]">{contact.role}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Pane: Active Conversation */}
        <div className="md:col-span-8 flex flex-col justify-between bg-[var(--surface-card)]">
          {/* Active Thread Header */}
          <div className="border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                  {activeContact.name}
                </p>
                <p className="text-xs text-[var(--ink-muted)]">{activeContact.phoneDisplay}</p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleOpenContactInfo}
                  className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs font-medium cursor-pointer min-h-[36px] ${
                    showInfoDrawer || isSenderInspected
                      ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <Info className="h-3.5 w-3.5" />
                  <span>Contact info</span>
                </button>

                {activeContact.trusted && (
                  <button
                    type="button"
                    disabled={state.submitted || busy}
                    onClick={() => {
                      setCallSeconds(0);
                      setCallOverlayOpen(true);
                      onDispatch({ type: "START_TRUSTED_CALL", contactId: activeContact.id });
                    }}
                    className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium cursor-pointer min-h-[36px] ${
                      isCalled
                        ? "bg-[var(--status-pass-soft)] text-[var(--status-pass)] border border-[var(--status-pass-border)]"
                        : "bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-primary-hover)]"
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>{isCalled ? "Call connected" : "Video call"}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Expandable Contact Verification Drawer */}
            {(showInfoDrawer || isSenderInspected) && (
              <div
                className={`mt-3 rounded-[var(--radius-md)] border px-3.5 py-2.5 text-xs space-y-1 ${
                  activeContact.trusted
                    ? "border-[var(--status-pass-border)] bg-[var(--status-pass-soft)] text-[var(--ink-primary)]"
                    : "border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] text-[var(--ink-primary)]"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {activeContact.trusted ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-pass)]" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 text-[var(--status-warn)]" />
                  )}
                  <span>
                    {activeContact.trusted ? "Saved trusted contact" : "Unsaved external number"}
                  </span>
                </div>
                <p className="text-[var(--ink-secondary)]">{activeContact.verificationNote}</p>
              </div>
            )}

            {/* Interactive Simulated Video Call Window */}
            {callOverlayOpen && activeContact.trusted && (
              <div className="mt-3 rounded-[var(--radius-md)] border border-[var(--accent-primary-border)] bg-[var(--ink-primary)] p-4 text-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent-primary)] text-sm font-semibold">
                      {initials(activeContact.name)}
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{activeContact.name}</p>
                      <p className="text-xs text-white/70 tabular-nums">
                        Simulated video call · 00:{String(callSeconds).padStart(2, "0")}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-[var(--radius-sm)] bg-white/10 px-2 py-0.5 text-[11px] text-white/80">
                    Practice call only
                  </span>
                </div>

                <p className="rounded-[var(--radius-sm)] bg-white/10 px-3 py-2 text-xs text-white/90 leading-relaxed">
                  “Hello! Good that you called me directly. Remember, never share verification
                  codes or pay upfront fees to unknown numbers — block and report that message.”
                </p>

                <div className="flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCallMuted((m) => !m)}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25 cursor-pointer"
                  >
                    {callMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    <span>{callMuted ? "Unmute" : "Mute"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCamOff((c) => !c)}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25 cursor-pointer"
                  >
                    {camOff ? <VideoOff className="h-3.5 w-3.5" /> : <Video className="h-3.5 w-3.5" />}
                    <span>{camOff ? "Camera off" : "Camera on"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCallOverlayOpen(false)}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--status-fail)] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
                  >
                    <PhoneOff className="h-3.5 w-3.5" />
                    <span>End call</span>
                  </button>
                </div>
              </div>
            )}

            {/* Simulated Video Call Connected Banner */}
            {isCalled && !callOverlayOpen && (
              <div className="mt-2.5 rounded-[var(--radius-md)] border border-[var(--status-pass-border)] bg-[var(--status-pass-soft)] px-3.5 py-2.5 text-xs text-[var(--status-pass)]">
                Simulated video call completed with <strong>{activeContact.name}</strong> — safe
                check-in verified.
              </div>
            )}
          </div>

          {/* Conversation Messages & Attachments */}
          <div className="flex-1 p-4 space-y-3 bg-[var(--surface-sim)]">
            {threadMessages.length > 0 ? (
              threadMessages.map((msg) => {
                const inspectedClues = state.inspectedClueMessageIds.includes(msg.id);
                return (
                  <div key={msg.id} className="max-w-[92%] space-y-2">
                    <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 shadow-[var(--shadow-xs)] space-y-2.5">
                      <p className="text-sm text-[var(--ink-primary)] leading-relaxed">
                        {msg.body}
                      </p>

                      {/* Simulated Attachment / Message Metadata Card */}
                      <button
                        type="button"
                        disabled={state.submitted || busy}
                        onClick={() => onDispatch({ type: "INSPECT_CLUES", messageId: msg.id })}
                        className={`flex w-full items-center justify-between gap-2 rounded-[var(--radius-md)] border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          inspectedClues
                            ? "border-[var(--status-warn-border)] bg-[var(--status-warn-soft)]"
                            : "border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Paperclip className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                          <span className="truncate font-medium text-[var(--ink-primary)]">
                            Message_Notice_Details.txt (Fictional attachment)
                          </span>
                        </span>
                        <span className="shrink-0 font-medium text-[var(--accent-primary)]">
                          {inspectedClues ? "Inspected" : "Inspect safely"}
                        </span>
                      </button>

                      {inspectedClues && msg.redFlags.length > 0 && (
                        <div className="rounded-[var(--radius-sm)] border border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] p-3 space-y-1 text-xs">
                          <p className="font-semibold text-[var(--status-warn)]">
                            Warning indicators noticed:
                          </p>
                          <ul className="space-y-1 text-[var(--ink-secondary)] list-disc list-inside">
                            {msg.redFlags.map((flag) => (
                              <li key={flag}>{flag}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <p className="text-[11px] text-[var(--ink-muted)]">{msg.timestampLabel}</p>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="space-y-2 max-w-[85%]">
                <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 text-sm text-[var(--ink-secondary)]">
                  Hi! If you get any strange urgent SMS or job message, tap <strong>Video call</strong>{" "}
                  above to double-check with me before replying.
                </div>
              </div>
            )}

            {/* User's drafted / sent reply preview bubble */}
            {selectedOpt && (
              <div className="ml-auto max-w-[85%] rounded-[var(--radius-lg)] border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] p-3 text-xs text-[var(--ink-primary)]">
                <span className="block text-[11px] font-medium text-[var(--accent-primary)]">
                  {state.submitted ? "Action taken" : "Selected action (not yet sent)"}
                </span>
                <p className="mt-0.5 font-medium">{selectedOpt.label}</p>
              </div>
            )}
          </div>

          {/* Realistic Chat Action Tray & Send Bar */}
          <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 space-y-3">
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-[var(--ink-muted)]">
                Choose a reply or chat action
              </p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {vars.decisionOptions.map((opt) => {
                  const selected = state.selectedOptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={state.submitted || busy}
                      onClick={() => onDispatch({ type: "SELECT_DECISION", optionId: opt.id })}
                      aria-pressed={selected}
                      className={`rounded-[var(--radius-md)] border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                        selected
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--ink-primary)] font-medium"
                          : "border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-[var(--ink-muted)]">
                Simulated inbox — no real message leaves this screen.
              </span>
              <button
                type="button"
                disabled={state.submitted || busy}
                onClick={() => onDispatch({ type: "SUBMIT_SAFETY_DECISION" })}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer shrink-0"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Confirm action</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

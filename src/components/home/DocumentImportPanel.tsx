"use client";

import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { LocaleCode } from "@/domain/locales";
import { AnyScenarioManifest } from "@/domain/unified-engine";

interface ExtractedPreview {
  filename: string;
  pagesProcessed: number;
  cached: boolean;
  extractedText: string;
  safetyReminder: string;
}

interface CompiledFromDoc {
  status: "ready" | "unsupported";
  sourceMode: string;
  scenario?: AnyScenarioManifest;
  fallbackNote?: string;
  reason?: string;
}

export function DocumentImportPanel({
  locale,
  difficulty,
  onStartScenario,
}: {
  locale: LocaleCode;
  difficulty: "beginner" | "intermediate";
  onStartScenario: (scenarioId: string) => void;
}) {
  const [extracting, setExtracting] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ExtractedPreview | null>(null);
  const [editedText, setEditedText] = useState("");
  const [customGoal, setCustomGoal] = useState("");
  const [compiled, setCompiled] = useState<CompiledFromDoc | null>(null);

  const handleFileUpload = async (file: File) => {
    setExtracting(true);
    setError(null);
    setPreview(null);
    setCompiled(null);

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("locale", locale);
      const res = await fetch("/api/lessons/import", {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as ExtractedPreview & { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not extract document with Sarvam Document AI.");
        return;
      }
      setPreview(json);
      setEditedText(json.extractedText);
    } catch {
      setError("Network error uploading document.");
    } finally {
      setExtracting(false);
    }
  };

  const handleSampleExtract = async (sampleId: string) => {
    setExtracting(true);
    setError(null);
    setPreview(null);
    setCompiled(null);

    try {
      const res = await fetch("/api/lessons/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "extract-sample",
          sampleId,
          locale,
        }),
      });
      const json = (await res.json()) as ExtractedPreview & { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not parse sample PDF via Sarvam Document AI.");
        return;
      }
      setPreview(json);
      setEditedText(json.extractedText);
    } catch {
      setError("Network error calling Sarvam Document AI.");
    } finally {
      setExtracting(false);
    }
  };

  const handleCompile = async () => {
    if (!editedText.trim()) return;
    setCompiling(true);
    setError(null);
    setCompiled(null);

    try {
      const res = await fetch("/api/lessons/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "compile",
          extractedText: editedText,
          userGoal: customGoal,
          locale,
          difficulty,
        }),
      });
      const json = (await res.json()) as CompiledFromDoc & { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not compile interactive simulation from document.");
        return;
      }
      setCompiled(json);
    } catch {
      setError("Network error compiling simulation.");
    } finally {
      setCompiling(false);
    }
  };

  return (
    <div className="space-y-4 text-left">
      <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-canvas)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-[var(--ink-primary)]">
              Upload a blank form, menu, bill, or guide (PDF, PNG, JPG)
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              Sarvam Document AI parses the layout and turns it into an interactive practice app —
              never upload real Aadhaar, PAN, or private bank statements.
            </p>
          </div>

          <label className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer shrink-0">
            <FileUp className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>{extracting ? "Parsing…" : "Choose file"}</span>
            <input
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              disabled={extracting}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileUpload(file);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        {/* One-click real sample PDFs for instant testing */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <span className="text-xs text-[var(--ink-muted)]">Or try with a real sample PDF:</span>
          <button
            type="button"
            disabled={extracting}
            onClick={() => handleSampleExtract("sample-scholarship-form")}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Scholarship Form PDF</span>
          </button>
          <button
            type="button"
            disabled={extracting}
            onClick={() => handleSampleExtract("sample-tiffin-menu")}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Tiffin Menu PDF</span>
          </button>
        </div>
      </div>

      {extracting && (
        <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          <span>Parsing document via Sarvam Document AI (`/doc-ai/v1/job/parse`)…</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] px-3.5 py-2.5 text-xs text-[var(--status-warn)]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Extracted Preview -> Review -> Compile */}
      {preview && (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-card)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--status-pass)]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Extracted via Sarvam Document AI ({preview.filename} · {preview.pagesProcessed} page
              {preview.pagesProcessed === 1 ? "" : "s"}
              {preview.cached ? " · cached" : ""})
            </span>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Review extracted fields (edit or strip anything before generating practice)
            </span>
            <textarea
              rows={5}
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3 text-xs font-mono text-[var(--ink-primary)] leading-relaxed"
            />
          </label>

          <input
            type="text"
            value={customGoal}
            onChange={(e) => setCustomGoal(e.target.value)}
            placeholder="Optional focus (e.g. Practice filling this scholarship form without mistakes)"
            className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--ink-primary)] min-h-[38px]"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--ink-muted)]">{preview.safetyReminder}</span>
            <button
              type="button"
              disabled={compiling}
              onClick={handleCompile}
              className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
            >
              {compiling ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Compiling interactive app…</span>
                </>
              ) : (
                <>
                  <span>Generate Interactive Practice</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Compiled Simulation Ready Card */}
      {compiled && compiled.status === "ready" && compiled.scenario && (
        <div className="rounded-[var(--radius-md)] border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--accent-primary)]">
              Document converted to interactive simulation
            </span>
            <span className="text-[var(--ink-muted)]">{compiled.sourceMode}</span>
          </div>
          <p className="text-sm font-semibold text-[var(--ink-primary)]">
            {compiled.scenario.title}
          </p>
          <p className="text-xs text-[var(--ink-secondary)]">
            {compiled.scenario.variables.taskPrompt}
          </p>
          {compiled.fallbackNote && (
            <p className="text-[11px] text-[var(--ink-muted)]">{compiled.fallbackNote}</p>
          )}
          <button
            type="button"
            onClick={() => onStartScenario(compiled.scenario!.scenarioId)}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
          >
            <span>Open interactive simulation</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

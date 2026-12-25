"use client";

import { Languages } from "lucide-react";
import { LOCALE_CATALOG, LocaleCode, SUPPORTED_LOCALES } from "@/domain/locales";

interface LanguagePickerProps {
  value: LocaleCode;
  onChange: (next: LocaleCode) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function LanguagePicker({
  value,
  onChange,
  disabled,
  compact,
}: LanguagePickerProps) {
  return (
    <label className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-sm font-medium text-[var(--ink-primary)] min-h-[38px] hover:border-[var(--border-strong)]">
      <Languages className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
      <span className="sr-only">Choose language</span>
      <select
        aria-label="Preferred language"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as LocaleCode)}
        className="bg-transparent text-sm font-medium text-[var(--ink-primary)] focus:outline-none cursor-pointer"
      >
        {SUPPORTED_LOCALES.map((code) => {
          const info = LOCALE_CATALOG[code];
          return (
            <option key={code} value={code}>
              {compact ? info.nativeName : `${info.nativeName} (${info.englishName})`}
            </option>
          );
        })}
      </select>
    </label>
  );
}

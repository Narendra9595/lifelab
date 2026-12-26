"use client";

import { TemplateId } from "@/domain/scenario-schema";

/**
 * Handcrafted minimalist architectural SVG visuals representing each real application family.
 * Uses only theme tokens — no loud clipart, no purple gradients, no emojis.
 */
export function CategoryVisual({ templateId }: { templateId: TemplateId }) {
  if (templateId === "banking-transfer-v1") {
    return (
      <svg
        viewBox="0 0 180 68"
        fill="none"
        aria-hidden="true"
        className="w-full h-[68px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
      >
        <rect x="12" y="12" width="88" height="44" rx="6" fill="#FFFFFF" stroke="#E3DFD7" />
        <rect x="20" y="20" width="32" height="5" rx="2.5" fill="#CBC6BB" />
        <rect x="20" y="31" width="54" height="8" rx="3" fill="#2D5A43" />
        <rect x="20" y="44" width="40" height="4" rx="2" fill="#E3DFD7" />
        <rect x="108" y="12" width="60" height="44" rx="6" fill="#EDF4F0" stroke="#C4DACD" />
        <circle cx="138" cy="29" r="8" fill="#2D5A43" />
        <path d="M134.5 29L137 31.5L142 26.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="120" y="43" width="36" height="4" rx="2" fill="#2D5A43" fillOpacity="0.45" />
      </svg>
    );
  }

  if (templateId === "messaging-safety-v1") {
    return (
      <svg
        viewBox="0 0 180 68"
        fill="none"
        aria-hidden="true"
        className="w-full h-[68px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
      >
        <rect x="12" y="10" width="42" height="48" rx="5" fill="#FFFFFF" stroke="#E3DFD7" />
        <circle cx="23" cy="23" r="5" fill="#EDF4F0" stroke="#2D5A43" strokeWidth="1.2" />
        <rect x="32" y="20" width="16" height="4" rx="2" fill="#CBC6BB" />
        <circle cx="23" cy="41" r="5" fill="#FCF1EF" stroke="#A9372C" strokeWidth="1.2" />
        <rect x="32" y="38" width="16" height="4" rx="2" fill="#E3DFD7" />
        <rect x="62" y="12" width="76" height="20" rx="6" fill="#FFFFFF" stroke="#E3DFD7" />
        <rect x="70" y="19" width="48" height="5" rx="2.5" fill="#CBC6BB" />
        <rect x="88" y="38" width="80" height="18" rx="6" fill="#EDF4F0" stroke="#C4DACD" />
        <rect x="96" y="45" width="54" height="4" rx="2" fill="#2D5A43" fillOpacity="0.65" />
      </svg>
    );
  }

  if (templateId === "appointment-booking-v1") {
    return (
      <svg
        viewBox="0 0 180 68"
        fill="none"
        aria-hidden="true"
        className="w-full h-[68px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
      >
        <rect x="12" y="10" width="156" height="12" rx="4" fill="#FFFFFF" stroke="#E3DFD7" />
        <circle cx="24" cy="16" r="3" fill="#2D5A43" />
        <rect x="31" y="14.5" width="24" height="3" rx="1.5" fill="#2D5A43" />
        <circle cx="72" cy="16" r="3" fill="#2D5A43" />
        <rect x="79" y="14.5" width="24" height="3" rx="1.5" fill="#CBC6BB" />
        <circle cx="120" cy="16" r="3" fill="#CBC6BB" />
        <rect x="12" y="28" width="74" height="30" rx="5" fill="#FFFFFF" stroke="#E3DFD7" />
        <rect x="20" y="36" width="52" height="5" rx="2" fill="#E3DFD7" />
        <rect x="20" y="46" width="38" height="5" rx="2" fill="#CBC6BB" />
        <rect x="94" y="28" width="74" height="30" rx="5" fill="#EDF4F0" stroke="#C4DACD" />
        <rect x="102" y="36" width="44" height="5" rx="2" fill="#2D5A43" fillOpacity="0.7" />
        <rect x="102" y="46" width="28" height="4" rx="2" fill="#2D5A43" fillOpacity="0.35" />
      </svg>
    );
  }

  // commerce-order-v1
  return (
    <svg
      viewBox="0 0 180 68"
      fill="none"
      aria-hidden="true"
      className="w-full h-[68px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
    >
      <rect x="12" y="11" width="96" height="20" rx="5" fill="#FFFFFF" stroke="#E3DFD7" />
      <rect x="20" y="18" width="42" height="5" rx="2" fill="#CBC6BB" />
      <rect x="82" y="15" width="18" height="12" rx="4" fill="#EDF4F0" stroke="#C4DACD" />
      <rect x="12" y="37" width="96" height="20" rx="5" fill="#FFFFFF" stroke="#E3DFD7" />
      <rect x="20" y="44" width="34" height="5" rx="2" fill="#CBC6BB" />
      <rect x="82" y="41" width="18" height="12" rx="4" fill="#2D5A43" />
      <rect x="116" y="11" width="52" height="46" rx="5" fill="#FFFFFF" stroke="#E3DFD7" />
      <rect x="124" y="19" width="34" height="4" rx="2" fill="#E3DFD7" />
      <rect x="124" y="28" width="26" height="4" rx="2" fill="#E3DFD7" />
      <line x1="124" y1="38" x2="160" y2="38" stroke="#E3DFD7" />
      <rect x="124" y="44" width="36" height="6" rx="2" fill="#2D5A43" />
    </svg>
  );
}

import { NextResponse } from "next/server";
import { getSourcesByIds } from "@/domain/sources";
import { TEMPLATE_REGISTRY } from "@/domain/template-registry";
import { getRuntimeModeStatus } from "@/integrations/sarvam/client";
import { listCuratedScenarios } from "@/server/store";

export async function GET() {
  const curated = listCuratedScenarios().map((entry) => ({
    manifest: entry.compiled.manifest,
    steps: entry.compiled.steps,
    sources: getSourcesByIds(entry.compiled.manifest.sourceIds),
    expectedTotalPaise:
      entry.templateId === "commerce-order-v1"
        ? entry.compiled.expected.expectedTotalPaise
        : undefined,
  }));

  return NextResponse.json({
    scenarios: curated,
    templates: TEMPLATE_REGISTRY,
    runtime: getRuntimeModeStatus(),
  });
}

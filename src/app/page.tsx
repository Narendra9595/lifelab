import { CuratedCardItem, HomeClient } from "@/components/home/HomeClient";
import { getSourcesByIds } from "@/domain/sources";
import { TEMPLATE_REGISTRY } from "@/domain/template-registry";
import { getRuntimeModeStatus } from "@/integrations/sarvam/client";
import { listCuratedScenarios } from "@/server/store";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const curatedScenarios: CuratedCardItem[] = listCuratedScenarios().map((entry) => ({
    manifest: entry.compiled.manifest,
    steps: entry.compiled.steps,
    sources: getSourcesByIds(entry.compiled.manifest.sourceIds),
    expectedTotalPaise:
      entry.templateId === "commerce-order-v1"
        ? entry.compiled.expected.expectedTotalPaise
        : undefined,
  }));
  const runtime = getRuntimeModeStatus();

  return (
    <HomeClient
      curatedScenarios={curatedScenarios}
      templates={TEMPLATE_REGISTRY}
      runtime={runtime}
    />
  );
}

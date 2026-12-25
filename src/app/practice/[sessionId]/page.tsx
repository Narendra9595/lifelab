import { PracticeClient } from "@/components/practice/PracticeClient";

export const dynamic = "force-dynamic";

export default async function PracticePage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return <PracticeClient sessionId={sessionId} />;
}

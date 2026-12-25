import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AnyActionSchema } from "@/domain/unified-engine";
import { readGuestToken } from "@/server/session-auth";
import { dispatchSessionEvent, summarizeAttempts } from "@/server/store";

const EventRequestSchema = z.object({
  eventId: z.string().min(4).max(64),
  action: AnyActionSchema,
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const token = await readGuestToken();
  if (!token) {
    return NextResponse.json({ error: "Session cookie missing." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = EventRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid event action payload.", details: parsed.error.issues },
      { status: 400 }
    );
  }

  const result = dispatchSessionEvent({
    sessionId: id,
    ownerToken: token,
    eventId: parsed.data.eventId,
    action: parsed.data.action,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    deduplicated: result.deduplicated,
    activeAttempt: result.attempt,
    attempts: summarizeAttempts(result.session),
  });
}

import { verifyWebhookSignature } from "@examples/api";

interface CallWebhookPayload {
  event?: string;
  data?: {
    call?: {
      id?: string;
      conversationId?: string;
      media?: string;
      status?: string;
      endReason?: string | null;
      billedParticipantMinutes?: number;
    };
  };
}

/**
 * Signed BusyHour webhook receiver for `call.started` and `call.ended`.
 * Useful for server-side PushKit / VoIP push on iOS or billing analytics.
 */
export async function POST(request: Request) {
  const secret = process.env.BUSYHOUR_WEBHOOK_SECRET;
  const rawBody = await request.text();

  if (secret) {
    const signature = request.headers.get("x-busyhour-signature") ?? "";
    const valid = await verifyWebhookSignature({
      secret,
      rawBody,
      signature,
    });
    if (!valid) {
      return Response.json(
        { error: { code: "INVALID_SIGNATURE", message: "Bad signature." } },
        { status: 401 }
      );
    }
  }

  const payload = JSON.parse(rawBody) as CallWebhookPayload;
  if (payload.event === "call.started" || payload.event === "call.ended") {
    console.info("[busyhour-calls webhook]", payload.event, payload.data?.call);
  }

  return Response.json({ ok: true });
}

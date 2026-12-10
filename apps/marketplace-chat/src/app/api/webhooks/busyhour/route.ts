import { verifyWebhookSignature } from "@examples/api";

interface LoggedWebhookEvent {
  id: string;
  receivedAt: string;
  verified: boolean;
  eventType: string;
  payload: unknown;
}

const recentEvents: LoggedWebhookEvent[] = [];

export function GET() {
  return Response.json({ data: recentEvents });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-busyhour-signature") ?? "";
  const secret = process.env.BUSYHOUR_WEBHOOK_SECRET ?? "";

  const verified = secret
    ? await verifyWebhookSignature({ secret, signature, rawBody })
    : false;

  if (secret && !verified) {
    return Response.json(
      { error: { code: "INVALID_SIGNATURE", message: "Bad signature" } },
      { status: 401 }
    );
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return Response.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON" } },
      { status: 400 }
    );
  }

  const event: LoggedWebhookEvent = {
    id: crypto.randomUUID(),
    receivedAt: new Date().toISOString(),
    verified,
    eventType:
      typeof parsed.eventType === "string" ? parsed.eventType : "unknown",
    payload: parsed,
  };

  recentEvents.unshift(event);
  if (recentEvents.length > 20) {
    recentEvents.pop();
  }

  return Response.json({ ok: true, verified });
}

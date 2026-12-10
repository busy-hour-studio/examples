import { busyhourServer, errorResponse, requireCaller } from "@/lib/server";
import { NotificationAudience } from "@examples/api";

interface OrderNotifyBody {
  orderId?: string;
  status?: string;
  recipientUserId?: string;
  conversationId?: string;
}

/**
 * Simulates an order-lifecycle webhook/backend trigger:
 * 1. Sends an inbox + FCM push notification to the counterparty.
 * 2. Returns the notification ack (client can also post an idempotent status message).
 */
export async function POST(request: Request) {
  try {
    const caller = await requireCaller(request);
    const body = (await request.json().catch(() => ({}))) as OrderNotifyBody;
    const orderId = body.orderId?.trim() ?? "ORD-1042";
    const status = body.status?.trim() ?? "Shipped";
    const recipientIds = body.recipientUserId
      ? [body.recipientUserId]
      : [caller.id];

    const sent = await busyhourServer().sendNotification({
      audience: NotificationAudience.USERS,
      userIds: recipientIds,
      title: `Order ${orderId}: ${status}`,
      body: `Update from ${caller.displayName ?? caller.externalId}`,
      data: {
        orderId,
        status,
        conversationId: body.conversationId ?? null,
        deepLink: `/orders/${orderId}`,
      },
      push: true,
    });

    return Response.json({ data: sent }, { status: 202 });
  } catch (error) {
    return errorResponse(error);
  }
}

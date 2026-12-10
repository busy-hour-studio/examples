import { busyhourServer, errorResponse, requireCaller } from "@/lib/server";
import { NotificationAudience } from "@examples/api";

interface EmitEventBody {
  verb?: string;
  title?: string;
  body?: string;
  mentionUserId?: string;
}

/**
 * Simulates a backend-driven SaaS event (`invoice.paid`, `task.assigned`,
 * `deploy.succeeded`) that notifies the workspace or an assigned teammate.
 */
export async function POST(request: Request) {
  try {
    const caller = await requireCaller(request);
    const body = (await request.json().catch(() => ({}))) as EmitEventBody;
    const verb = body.verb?.trim() ?? "task.assigned";
    const title = body.title?.trim() ?? `Event: ${verb}`;
    const summary =
      body.body?.trim() ??
      `${caller.displayName ?? caller.externalId} triggered ${verb}`;

    const notification = body.mentionUserId
      ? await busyhourServer().sendNotification({
          audience: NotificationAudience.USERS,
          userIds: [body.mentionUserId],
          title,
          body: summary,
          data: { verb, actorId: caller.id },
        })
      : await busyhourServer().sendNotification({
          audience: NotificationAudience.PROJECT,
          title,
          body: summary,
          data: { verb, actorId: caller.id },
        });

    return Response.json({ data: notification }, { status: 202 });
  } catch (error) {
    return errorResponse(error);
  }
}

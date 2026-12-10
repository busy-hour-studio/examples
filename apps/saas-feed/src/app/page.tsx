"use client";

import {
  type Activity,
  type Comment,
  createUserClient,
  DEFAULT_BASE_URL,
  type Notification,
  ReactionTarget,
  type Session,
} from "@examples/api";
import { useCallback, useEffect, useMemo, useState } from "react";

const SAAS_VERBS = [
  "invoice.paid",
  "task.assigned",
  "deploy.succeeded",
] as const;

const DEMO_MEMBERS = ["Ada (PM)", "Budi (Eng)", "Citra (Ops)"] as const;

export default function SaasFeedPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [verbFilter, setVerbFilter] = useState<string | undefined>(undefined);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [commentsByActivity, setCommentsByActivity] = useState<
    Record<string, Comment[]>
  >({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>(
    {}
  );
  const [replyParentByActivity, setReplyParentByActivity] = useState<
    Record<string, string | undefined>
  >({});
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [bellOpen, setBellOpen] = useState(false);

  const apiBase = process.env.NEXT_PUBLIC_BUSYHOUR_API_URL ?? DEFAULT_BASE_URL;

  const client = useMemo(
    () =>
      session
        ? createUserClient({ token: session.token, baseUrl: apiBase })
        : null,
    [session, apiBase]
  );

  const signIn = async (name: string) => {
    const res = await fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return;
    const next = (await res.json()) as Session;
    setSession(next);
  };

  const refreshFeed = useCallback(async () => {
    if (!client) return;
    const [feedPage, notifPage, unread] = await Promise.all([
      client.feeds.list({
        verb: verbFilter ? [verbFilter] : undefined,
        limit: 20,
      }),
      client.notifications.list({ limit: 15 }),
      client.notifications.unreadCount(),
    ]);
    setActivities(feedPage.data);
    setNotifications(notifPage.data);
    setUnreadCount(unread);
  }, [client, verbFilter]);

  useEffect(() => {
    void refreshFeed();
  }, [refreshFeed]);

  const emitSaasEvent = async (verb: string) => {
    if (!client || !session) return;
    const sampleBody =
      verb === "invoice.paid"
        ? "Invoice #INV-2026-091 settled (Rp 1.500.000)."
        : verb === "task.assigned"
          ? "Assigned @Budi to: Audit webhook retries."
          : "Production build v2.14.0 deployed cleanly.";

    await client.feeds.create({
      verb,
      body: sampleBody,
      attributes: {
        source: "saas-backend",
        actor: session.user.displayName ?? session.user.externalId,
      },
    });

    await fetch("/api/events", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        verb,
        title: verb,
        body: sampleBody,
      }),
    });

    await refreshFeed();
  };

  const loadComments = async (activityId: string) => {
    if (!client) return;
    const page = await client.feeds.comments(activityId, { limit: 20 });
    setCommentsByActivity((prev) => ({ ...prev, [activityId]: page.data }));
  };

  const submitComment = async (activityId: string) => {
    if (!client) return;
    const body = commentDrafts[activityId]?.trim();
    if (!body) return;
    const parentId = replyParentByActivity[activityId];
    setCommentDrafts((prev) => ({ ...prev, [activityId]: "" }));
    setReplyParentByActivity((prev) => ({ ...prev, [activityId]: undefined }));
    await client.feeds.comment(activityId, { body, parentId });
    await loadComments(activityId);
  };

  const toggleReact = async (activityId: string) => {
    if (!client) return;
    await client.feeds.react(ReactionTarget.ACTIVITY, activityId, "ack");
    await refreshFeed();
  };

  const markAllRead = async () => {
    if (!client) return;
    await client.notifications.markAllRead();
    await refreshFeed();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-semibold">
            SaaS Team Activity Feed + Inbox
          </h1>
          <p className="text-xs text-slate-500">
            Backend-driven events, depth-1 comment threads, reactions &
            notification bell.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {DEMO_MEMBERS.map((member) => (
            <button
              key={member}
              type="button"
              onClick={() => void signIn(member)}
              className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
            >
              {member}
            </button>
          ))}
          {session && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setBellOpen((prev) => !prev);
                }}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
              >
                Inbox ({unreadCount})
              </button>
              {bellOpen && (
                <div className="absolute right-0 z-10 mt-2 w-80 rounded-xl border bg-white p-3 shadow-lg">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold">Notifications</span>
                    <button
                      type="button"
                      onClick={() => void markAllRead()}
                      className="text-xs text-teal-600 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-64 space-y-1.5 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!client || n.readAt) return;
                            void client.notifications
                              .markRead(n.id)
                              .then(refreshFeed);
                          }}
                          className={`w-full rounded border p-2 text-left text-xs ${
                            n.readAt ? "bg-white opacity-70" : "bg-teal-50/50"
                          }`}
                        >
                          <p className="font-medium">{n.title ?? "Event"}</p>
                          <p className="text-slate-600">{n.body}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {!session ? (
        <div className="rounded-xl border bg-white p-6 text-sm text-slate-600">
          Choose a teammate persona above to inspect the workspace feed and
          inbox.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4">
            <div className="flex flex-wrap gap-2">
              {SAAS_VERBS.map((verb) => (
                <button
                  key={verb}
                  type="button"
                  onClick={() => void emitSaasEvent(verb)}
                  className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
                >
                  Emit {verb}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setVerbFilter(undefined);
                }}
                className={`rounded px-2.5 py-1 ${
                  verbFilter === undefined
                    ? "bg-slate-900 text-white"
                    : "border hover:bg-slate-50"
                }`}
              >
                All
              </button>
              {SAAS_VERBS.map((verb) => (
                <button
                  key={verb}
                  type="button"
                  onClick={() => {
                    setVerbFilter(verb);
                  }}
                  className={`rounded px-2.5 py-1 ${
                    verbFilter === verb
                      ? "bg-slate-900 text-white"
                      : "border hover:bg-slate-50"
                  }`}
                >
                  {verb}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {activities.map((activity) => {
              const comments = commentsByActivity[activity.id];
              const ackCount = activity.reactionCounts.ack ?? 0;
              return (
                <article
                  key={activity.id}
                  className="space-y-3 rounded-xl border bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {activity.verb}
                      </span>
                      <p className="mt-1.5 text-sm">{activity.body}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        by{" "}
                        {activity.user?.displayName ??
                          activity.user?.externalId ??
                          "system"}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleReact(activity.id)}
                        className="rounded border px-2.5 py-1 text-xs hover:bg-slate-50"
                      >
                        Ack ({ackCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => void loadComments(activity.id)}
                        className="rounded border px-2.5 py-1 text-xs hover:bg-slate-50"
                      >
                        Comments
                      </button>
                    </div>
                  </div>

                  {comments && (
                    <div className="space-y-2 border-t pt-3">
                      {comments.map((comment) => (
                        <div
                          key={comment.id}
                          className={`rounded-lg border p-2.5 text-xs ${
                            comment.parentId ? "ml-6 bg-slate-50" : "bg-white"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium">
                              {comment.user?.displayName ??
                                comment.user?.externalId ??
                                "User"}
                            </span>
                            {!comment.parentId && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyParentByActivity((prev) => ({
                                    ...prev,
                                    [activity.id]: comment.id,
                                  }));
                                }}
                                className="text-teal-600 hover:underline"
                              >
                                Reply ({comment.replyCount})
                              </button>
                            )}
                          </div>
                          <p className="mt-1 text-slate-700">{comment.body}</p>
                        </div>
                      ))}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void submitComment(activity.id);
                        }}
                        className="flex gap-2 pt-1"
                      >
                        <input
                          value={commentDrafts[activity.id] ?? ""}
                          onChange={(e) => {
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [activity.id]: e.target.value,
                            }));
                          }}
                          placeholder={
                            replyParentByActivity[activity.id]
                              ? "Write a depth-1 reply..."
                              : "Comment or @mention a teammate..."
                          }
                          className="flex-1 rounded border px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
                        >
                          Post
                        </button>
                      </form>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

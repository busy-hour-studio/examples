"use client";

import {
  connectConversation,
  ConversationEventName,
  type ConversationListItem,
  createUserClient,
  DEFAULT_BASE_URL,
  type Message,
  type Session,
} from "@examples/api";
import { useCallback, useEffect, useMemo, useState } from "react";

interface WebhookLogItem {
  id: string;
  receivedAt: string;
  verified: boolean;
  eventType: string;
}

const DEMO_PERSONAS = ["Buyer Nadia", "Seller Toko Kopi"] as const;

export default function MarketplaceChatPage() {
  const [name, setName] = useState<string>(DEMO_PERSONAS[0]);
  const [session, setSession] = useState<Session | null>(null);
  const [conversations, setConversations] = useState<ConversationListItem[]>(
    []
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [orderId, setOrderId] = useState("ORD-1042");
  const [itemTitle, setItemTitle] = useState("Single-Origin Arabica 1kg");
  const [counterpartyName, setCounterpartyName] = useState<string>(
    DEMO_PERSONAS[1]
  );
  const [draft, setDraft] = useState("");
  const [webhookLogs, setWebhookLogs] = useState<WebhookLogItem[]>([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const apiBase = process.env.NEXT_PUBLIC_BUSYHOUR_API_URL ?? DEFAULT_BASE_URL;

  const client = useMemo(
    () =>
      session
        ? createUserClient({ token: session.token, baseUrl: apiBase })
        : null,
    [session, apiBase]
  );

  const activeItem = useMemo(
    () => conversations.find((c) => c.conversation.id === activeId) ?? null,
    [conversations, activeId]
  );

  const signIn = async (targetName: string) => {
    setStatusNote(null);
    const res = await fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: targetName }),
    });
    if (!res.ok) {
      setStatusNote("Sign-in failed — check .env.local");
      return;
    }
    const next = (await res.json()) as Session;
    setSession(next);
    setActiveId(null);
    setMessages([]);
  };

  const refreshConversations = useCallback(async () => {
    if (!client) return;
    const page = await client.chat.list({ limit: 20 });
    setConversations(page.data);
    setActiveId((prev) => prev ?? page.data[0]?.conversation.id ?? null);
  }, [client]);

  useEffect(() => {
    void refreshConversations();
  }, [refreshConversations]);

  useEffect(() => {
    if (!client || !activeId) return;
    let active = true;

    void client.chat.messages(activeId, { limit: 30 }).then((page) => {
      if (!active) return;
      const ordered = [...page.data].reverse();
      setMessages(ordered);
      const latestSeq = ordered.at(-1)?.sequence;
      if (latestSeq) {
        void client.chat.markRead(activeId, latestSeq);
      }
    });

    const ws = connectConversation({
      token: session?.token ?? "",
      conversationId: activeId,
      baseUrl: apiBase,
      onEvent: (event) => {
        if (event.event === ConversationEventName.MESSAGE_CREATED) {
          const msg = event.payload.message;
          setMessages((prev) =>
            prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
          );
          void client.chat.markRead(activeId, msg.sequence);
        }
      },
    });

    return () => {
      active = false;
      ws.close();
    };
  }, [client, activeId, session?.token, apiBase]);

  const createOrderRoom = async () => {
    if (!client) return;
    setStatusNote(null);
    const peerRes = await fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: counterpartyName }),
    });
    const peer = (await peerRes.json()) as Session;

    const created = await client.chat.create({
      name: `${orderId} · ${itemTitle}`,
      memberUserIds: [peer.user.id],
      attributes: {
        orderId,
        itemTitle,
        totalIdr: 185000,
        status: "paid",
      },
    });
    await client.chat.send(created.conversation.id, {
      body: `Order ${orderId} created for ${itemTitle}.`,
      externalId: `order-${orderId}-created`,
    });
    await refreshConversations();
    setActiveId(created.conversation.id);
  };

  const sendChat = async () => {
    if (!client || !activeId || !draft.trim()) return;
    const text = draft.trim();
    setDraft("");
    await client.chat.send(activeId, { body: text });
    await refreshConversations();
  };

  const triggerOrderPush = async (nextStatus: string) => {
    if (!session || !activeId) return;
    await fetch("/api/orders/notify", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        orderId,
        status: nextStatus,
        conversationId: activeId,
      }),
    });
    if (client) {
      await client.chat.send(activeId, {
        body: `Order ${orderId} status updated to: ${nextStatus}`,
        externalId: `order-${orderId}-${nextStatus.toLowerCase()}`,
      });
    }
    setStatusNote(`Sent push + idempotent update (${nextStatus})`);
  };

  const refreshWebhookLogs = async () => {
    const res = await fetch("/api/webhooks/busyhour");
    const json = (await res.json()) as { data: WebhookLogItem[] };
    setWebhookLogs(json.data);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-semibold">
            Marketplace Buyer–Seller Chat
          </h1>
          <p className="text-xs text-slate-500">
            Order-scoped conversations, idempotent status updates, ✓✓ read
            receipts, FCM push & signed webhooks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {DEMO_PERSONAS.map((persona) => (
            <button
              key={persona}
              type="button"
              onClick={() => {
                setName(persona);
                void signIn(persona);
              }}
              className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
            >
              Sign in: {persona}
            </button>
          ))}
          {session && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              Signed in as {session.user.displayName ?? session.user.externalId}
            </span>
          )}
        </div>
      </header>

      {statusNote && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
          {statusNote}
        </div>
      )}

      {!session ? (
        <div className="rounded-xl border bg-white p-6 text-sm text-slate-600">
          Pick a persona above (or enter a name) to start an order chat as{" "}
          <strong>{name}</strong>.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr_280px]">
          <aside className="space-y-4 rounded-xl border bg-white p-4">
            <h2 className="text-sm font-semibold">Order rooms</h2>
            <div className="space-y-2 border-b pb-3 text-xs">
              <input
                value={orderId}
                onChange={(e) => {
                  setOrderId(e.target.value);
                }}
                placeholder="Order ID"
                className="w-full rounded border px-2.5 py-1.5"
              />
              <input
                value={itemTitle}
                onChange={(e) => {
                  setItemTitle(e.target.value);
                }}
                placeholder="Item title"
                className="w-full rounded border px-2.5 py-1.5"
              />
              <input
                value={counterpartyName}
                onChange={(e) => {
                  setCounterpartyName(e.target.value);
                }}
                placeholder="Counterparty name"
                className="w-full rounded border px-2.5 py-1.5"
              />
              <button
                type="button"
                onClick={() => void createOrderRoom()}
                className="w-full rounded bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800"
              >
                Open order chat
              </button>
            </div>
            <div className="space-y-1.5">
              {conversations.map((item) => (
                <button
                  key={item.conversation.id}
                  type="button"
                  onClick={() => {
                    setActiveId(item.conversation.id);
                  }}
                  className={`w-full rounded-lg border p-2.5 text-left text-xs ${
                    item.conversation.id === activeId
                      ? "border-teal-500 bg-teal-50/50"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between font-medium">
                    <span className="truncate">
                      {item.conversation.name ?? item.conversation.id}
                    </span>
                    {item.unreadCount > 0 && (
                      <span className="rounded-full bg-teal-600 px-1.5 py-0.5 text-[10px] text-white">
                        {item.unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-slate-500">
                    {item.conversation.lastMessage?.body ?? "No messages yet"}
                  </p>
                </button>
              ))}
            </div>
          </aside>

          <section className="flex h-[540px] flex-col rounded-xl border bg-white">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold">
                  {activeItem?.conversation.name ?? "Select an order room"}
                </h2>
                {activeItem && (
                  <p className="text-xs text-slate-500">
                    Order{" "}
                    {typeof activeItem.conversation.attributes.orderId ===
                    "string"
                      ? activeItem.conversation.attributes.orderId
                      : "—"}{" "}
                    · seq {activeItem.conversation.latestSequence}
                  </p>
                )}
              </div>
              {activeItem && (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void triggerOrderPush("Shipped")}
                    className="rounded border px-2.5 py-1 text-xs hover:bg-slate-50"
                  >
                    Mark Shipped + Push
                  </button>
                  <button
                    type="button"
                    onClick={() => void triggerOrderPush("Delivered")}
                    className="rounded border px-2.5 py-1 text-xs hover:bg-slate-50"
                  >
                    Mark Delivered
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {messages.map((msg) => {
                const mine = msg.senderId === session.user.id;
                const read =
                  (activeItem?.lastReadSequence ?? 0) >= msg.sequence;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      mine ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[80%] rounded-lg px-3 py-2 text-xs ${
                        mine
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-900"
                      }`}
                    >
                      <p>{msg.body}</p>
                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-70">
                        <span>#{msg.sequence}</span>
                        {mine && <span>{read ? "✓✓" : "✓"}</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendChat();
              }}
              className="flex gap-2 border-t p-3"
            >
              <input
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                }}
                placeholder="Message buyer or seller..."
                className="flex-1 rounded-md border px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-md bg-teal-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
              >
                Send
              </button>
            </form>
          </section>

          <aside className="space-y-3 rounded-xl border bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Webhook sync log</h2>
              <button
                type="button"
                onClick={() => void refreshWebhookLogs()}
                className="rounded border px-2 py-1 text-xs hover:bg-slate-50"
              >
                Refresh
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Point a BusyHour webhook to <code>/api/webhooks/busyhour</code> to
              inspect verified <code>X-BusyHour-Signature</code> events.
            </p>
            <div className="space-y-2">
              {webhookLogs.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No webhook deliveries received yet.
                </p>
              ) : (
                webhookLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded border bg-slate-50 p-2 text-xs"
                  >
                    <div className="flex items-center justify-between font-medium">
                      <span>{log.eventType}</span>
                      <span
                        className={
                          log.verified ? "text-emerald-600" : "text-amber-600"
                        }
                      >
                        {log.verified ? "verified" : "unverified"}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      {log.receivedAt}
                    </p>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

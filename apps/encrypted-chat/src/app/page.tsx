"use client";

import {
  connectConversation,
  ConversationEncryptionMode,
  ConversationEventName,
  type ConversationListItem,
  createUserClient,
  DEFAULT_BASE_URL,
  type Message,
  type Session,
} from "@examples/api";
import { useCallback, useEffect, useMemo, useState } from "react";

const DEMO_ROLES = ["Client Maya", "Advisor Dr. Reza"] as const;

export default function EncryptedChatPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [conversations, setConversations] = useState<ConversationListItem[]>(
    []
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [roomTitle, setRoomTitle] = useState("Portfolio Review · Q4");
  const [peerName, setPeerName] = useState<string>(DEMO_ROLES[1]);
  const [draft, setDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Message[] | null>(null);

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

  const signIn = async (name: string) => {
    const res = await fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return;
    const next = (await res.json()) as Session;
    setSession(next);
    setActiveId(null);
    setMessages([]);
    setSearchResults(null);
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
      setMessages([...page.data].reverse());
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
        }
      },
    });

    return () => {
      active = false;
      ws.close();
    };
  }, [client, activeId, session?.token, apiBase]);

  const createEncryptedRoom = async () => {
    if (!client) return;
    const peerRes = await fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: peerName }),
    });
    const peer = (await peerRes.json()) as Session;

    const created = await client.chat.create({
      name: roomTitle,
      memberUserIds: [peer.user.id],
      encryptionMode: ConversationEncryptionMode.ENCRYPTED_SEARCHABLE,
      attributes: { topic: "consultation", compliance: "sealed" },
    });
    await refreshConversations();
    setActiveId(created.conversation.id);
    setSearchResults(null);
  };

  const sendEncryptedMessage = async () => {
    if (!client || !activeId || !draft.trim()) return;
    const body = draft.trim();
    setDraft("");
    await client.chat.send(activeId, { body });
    await refreshConversations();
  };

  const runTokenSearch = async () => {
    if (!client || !activeId) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const page = await client.chat.messages(activeId, { query: q, limit: 20 });
    setSearchResults(page.data);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-semibold">
            Encrypted Consultation / Fintech Chat
          </h1>
          <p className="text-xs text-slate-500">
            <code>encryptionMode: &quot;encrypted_searchable&quot;</code> —
            AES-256-GCM sealed storage + HMAC-SHA256 keyed-token search.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {DEMO_ROLES.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => void signIn(role)}
              className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
            >
              Sign in: {role}
            </button>
          ))}
          {session && (
            <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-700">
              {session.user.displayName ?? session.user.externalId}
            </span>
          )}
        </div>
      </header>

      {!session ? (
        <div className="rounded-xl border bg-white p-6 text-sm text-slate-600">
          Pick Client or Advisor above to open an{" "}
          <code>encrypted_searchable</code> consultation room.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[260px_1fr_280px]">
          <aside className="space-y-4 rounded-xl border bg-white p-4">
            <h2 className="text-sm font-semibold">Encrypted rooms</h2>
            <div className="space-y-2 border-b pb-3 text-xs">
              <input
                value={roomTitle}
                onChange={(e) => {
                  setRoomTitle(e.target.value);
                }}
                placeholder="Consultation room"
                className="w-full rounded border px-2.5 py-1.5"
              />
              <input
                value={peerName}
                onChange={(e) => {
                  setPeerName(e.target.value);
                }}
                placeholder="Counterparty name"
                className="w-full rounded border px-2.5 py-1.5"
              />
              <button
                type="button"
                onClick={() => void createEncryptedRoom()}
                className="w-full rounded bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800"
              >
                New encrypted room
              </button>
            </div>
            <div className="space-y-1.5">
              {conversations.map((item) => (
                <button
                  key={item.conversation.id}
                  type="button"
                  onClick={() => {
                    setActiveId(item.conversation.id);
                    setSearchResults(null);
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
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">
                      {item.conversation.encryptionMode ?? "none"}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </aside>

          <section className="flex h-[540px] flex-col rounded-xl border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold">
                  {activeItem?.conversation.name ?? "Select a room"}
                </h2>
                <p className="text-xs text-slate-500">
                  Mode:{" "}
                  <code>{activeItem?.conversation.encryptionMode ?? "—"}</code>
                </p>
              </div>
              {activeItem && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runTokenSearch();
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                    }}
                    placeholder="Search encrypted messages..."
                    className="rounded border px-2.5 py-1 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded border px-2.5 py-1 text-xs hover:bg-slate-50"
                  >
                    Search
                  </button>
                  {searchResults !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSearchResults(null);
                      }}
                      className="rounded border px-2 py-1 text-xs text-slate-500"
                    >
                      Clear
                    </button>
                  )}
                </form>
              )}
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {(searchResults ?? messages).map((msg) => {
                const mine = msg.senderId === session.user.id;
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
                      <p className="mt-1 text-[10px] opacity-70">
                        seq #{msg.sequence} · sealed at rest
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendEncryptedMessage();
              }}
              className="flex gap-2 border-t p-3"
            >
              <input
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                }}
                placeholder="Send a sealed message (e.g. Wire IBAN or portfolio note)..."
                className="flex-1 rounded-md border px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-md bg-teal-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
              >
                Send sealed
              </button>
            </form>
          </section>

          <aside className="space-y-3 rounded-xl border bg-white p-4 text-xs">
            <h2 className="text-sm font-semibold">How sealed search works</h2>
            <p className="text-slate-600">
              Messages in <code>encrypted_searchable</code> rooms are sealed
              with AES-256-GCM before hitting Postgres (<code>body</code> is
              stored empty, <code>bodySealed</code> holds ciphertext).
            </p>
            <p className="text-slate-600">
              Normalized words are HMAC-SHA256 hashed into opaque{" "}
              <code>bigint[]</code> tokens so{" "}
              <code>GET /v1/conversations/:id/messages?query=...</code> matches
              exact words without storing plaintext or a <code>tsvector</code>.
            </p>
            <p className="text-slate-600">
              Rotating the project keyring in the BusyHour console re-seals
              ciphertext and re-indexes tokens in the background.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

"use client";

import { createSfuPeer, type SfuPeerHandle } from "@/lib/webrtc";
import {
  BusyHourError,
  type Call,
  CallEventName,
  type CallMedia,
  type CallParticipant,
  connectCall,
  connectConversation,
  ConversationEventName,
  type ConversationListItem,
  createUserClient,
  type Session,
  type User,
} from "@examples/api";
import {
  type SubmitEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const baseUrl = process.env.NEXT_PUBLIC_BUSYHOUR_API_URL;

function VideoElement({
  stream,
  muted = false,
}: {
  stream: MediaStream;
  muted?: boolean;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
    }
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} />;
}

function AudioElement({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
    }
  }, [stream]);
  return <audio ref={ref} autoPlay />;
}

export default function CallsPage() {
  const [nameInput, setNameInput] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [conversations, setConversations] = useState<ConversationListItem[]>(
    []
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [peerName, setPeerName] = useState("");
  const [activeCall, setActiveCall] = useState<Call | null>(null);
  const [participants, setParticipants] = useState<CallParticipant[]>([]);
  const [inCall, setInCall] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<
    Record<string, MediaStream>
  >({});
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);

  const peerRef = useRef<SfuPeerHandle | null>(null);
  const callSocketRef = useRef<WebSocket | null>(null);

  const client = useMemo(
    () =>
      session ? createUserClient({ token: session.token, baseUrl }) : null,
    [session]
  );

  const pushLog = useCallback((message: string) => {
    const time = new Date().toLocaleTimeString();
    setLogs((prev) => [`[${time}] ${message}`, ...prev].slice(0, 30));
  }, []);

  const cleanupMedia = useCallback(() => {
    peerRef.current?.close();
    peerRef.current = null;
    callSocketRef.current?.close();
    callSocketRef.current = null;
    setLocalStream(null);
    setRemoteStreams({});
    setInCall(false);
    setMuted(false);
    setCameraOn(true);
  }, []);

  const refreshConversations = useCallback(async () => {
    if (!client) return;
    const page = await client.chat.list({ limit: 25 });
    setConversations(page.data);
    if (!selectedId && page.data[0]) {
      setSelectedId(page.data[0].conversation.id);
    }
  }, [client, selectedId]);

  useEffect(() => {
    if (!client) return;
    void refreshConversations();
  }, [client, refreshConversations]);

  // Listen to the selected conversation's WebSocket for incoming `call.started`.
  useEffect(() => {
    if (!client || !session || !selectedId) return;

    let cancelled = false;
    void client.calls.active(selectedId).then((res) => {
      if (cancelled) return;
      if (res) {
        setActiveCall(res.call);
        setParticipants(res.participants);
      } else {
        setActiveCall(null);
        setParticipants([]);
      }
    });

    const socket = connectConversation({
      token: session.token,
      conversationId: selectedId,
      baseUrl,
      onEvent: (event) => {
        if (event.event === ConversationEventName.CALL_STARTED) {
          setActiveCall(event.data.call);
          pushLog(
            `Incoming ${event.data.call.media} call (${event.data.call.id})`
          );
        }
      },
    });

    return () => {
      cancelled = true;
      socket.close();
    };
  }, [client, session, selectedId, pushLog]);

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, [cleanupMedia]);

  async function handleSignIn(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: nameInput }),
      });
      const body = (await res.json()) as Session & {
        error?: { message: string };
      };
      if (!res.ok) {
        throw new Error(body.error?.message ?? "Sign in failed.");
      }
      setSession(body);
      pushLog(`Signed in as ${body.user.displayName ?? body.user.externalId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    }
  }

  async function handleCreateRoom(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !peerName.trim()) return;
    setError(null);
    try {
      const res = await fetch("/api/peers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: peerName }),
      });
      const body = (await res.json()) as {
        user?: User;
        error?: { message: string };
      };
      if (!res.ok || !body.user) {
        throw new Error(body.error?.message ?? "Could not find peer.");
      }
      const created = await client.chat.create({
        name: `${session?.user.displayName ?? "Me"} & ${body.user.displayName ?? peerName}`,
        memberUserIds: [body.user.id],
      });
      setPeerName("");
      await refreshConversations();
      setSelectedId(created.conversation.id);
      pushLog(`Created conversation ${created.conversation.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create room failed.");
    }
  }

  const connectCallSession = useCallback(
    async (call: Call, initialParticipants: CallParticipant[]) => {
      if (!client || !session) return;
      cleanupMedia();

      const peer = await createSfuPeer({
        client,
        callId: call.id,
        userId: session.user.id,
        media: call.media,
        onRemoteStream: (sessionKey, stream) => {
          setRemoteStreams((prev) => ({ ...prev, [sessionKey]: stream }));
        },
        onLog: pushLog,
      });

      peerRef.current = peer;
      setLocalStream(peer.localStream);
      setInCall(true);

      for (const participant of initialParticipants) {
        await peer.pullParticipantTracks(participant);
      }

      const socket = connectCall({
        token: session.token,
        callId: call.id,
        baseUrl,
        onEvent: (event) => {
          if (event.event === CallEventName.PARTICIPANT_JOINED) {
            setActiveCall(event.call);
            pushLog(`Participant joined: ${event.userId}`);
            void client.calls.active(event.call.conversationId).then((res) => {
              if (!res) return;
              setParticipants(res.participants);
              for (const p of res.participants) {
                void peer.pullParticipantTracks(p);
              }
            });
          } else if (event.event === CallEventName.PARTICIPANT_LEFT) {
            setActiveCall(event.call);
            pushLog(`Participant left: ${event.userId}`);
            setParticipants((prev) =>
              prev.map((p) =>
                p.userId === event.userId
                  ? { ...p, leftAt: new Date().toISOString() }
                  : p
              )
            );
          } else {
            pushLog(`Call ended (${event.reason})`);
            setActiveCall((prev) =>
              prev ? { ...prev, status: "ended" } : null
            );
            cleanupMedia();
          }
        },
      });
      callSocketRef.current = socket;

      const latest = await client.calls.active(call.conversationId);
      if (latest) {
        setActiveCall(latest.call);
        setParticipants(latest.participants);
        for (const p of latest.participants) {
          void peer.pullParticipantTracks(p);
        }
      }
    },
    [client, session, cleanupMedia, pushLog]
  );

  async function handleStartCall(media: CallMedia) {
    if (!client || !selectedId) return;
    setError(null);
    try {
      const started = await client.calls.start(selectedId, { media });
      setActiveCall(started.call);
      setParticipants(started.participants);
      pushLog(
        `Started ${media} call (${started.call.id}, sfu=${started.sfuSessionId?.slice(0, 8) ?? "none"})`
      );
      await connectCallSession(started.call, started.participants);
    } catch (err) {
      setError(
        err instanceof BusyHourError
          ? `${err.code}: ${err.message}`
          : err instanceof Error
            ? err.message
            : "Could not start call."
      );
    }
  }

  async function handleJoinCall() {
    if (!client || !activeCall) return;
    setError(null);
    try {
      const joined = await client.calls.join(activeCall.id);
      setActiveCall(joined.call);
      setParticipants(joined.participants);
      pushLog(
        `Joined call (${joined.call.id}, sfu=${joined.sfuSessionId?.slice(0, 8) ?? "none"})`
      );
      await connectCallSession(joined.call, joined.participants);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join call.");
    }
  }

  async function handleDeclineCall() {
    if (!client || !activeCall) return;
    setError(null);
    try {
      const res = await client.calls.decline(activeCall.id);
      setActiveCall(res.call);
      setParticipants(res.participants);
      pushLog(`Declined call (${res.call.id})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not decline call.");
    }
  }

  async function handleLeaveCall() {
    if (!client || !activeCall) return;
    try {
      const res = await client.calls.leave(activeCall.id);
      setActiveCall(res.call);
      setParticipants(res.participants);
      pushLog(`Left call (${res.call.id})`);
    } finally {
      cleanupMedia();
    }
  }

  async function handleEndCall() {
    if (!client || !activeCall) return;
    try {
      const res = await client.calls.end(activeCall.id);
      setActiveCall(res.call);
      setParticipants(res.participants);
      pushLog(`Ended call (${res.call.id})`);
    } finally {
      cleanupMedia();
    }
  }

  function toggleMute() {
    const next = !muted;
    peerRef.current?.setMuted(next);
    setMuted(next);
  }

  function toggleCamera() {
    const next = !cameraOn;
    void peerRef.current?.setCameraEnabled(next);
    setCameraOn(next);
  }

  if (!session) {
    return (
      <main className="mx-auto max-w-md p-6">
        <div className="rounded-xl border bg-white p-6 space-y-4">
          <div>
            <h1 className="text-xl font-semibold">Voice & Video Calls</h1>
            <p className="text-sm text-slate-600 mt-1">
              Sign in with a display name. Open a second tab with another name
              to test calling.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              void handleSignIn(e);
            }}
            className="space-y-3"
          >
            <input
              className="input"
              placeholder="Your name (e.g. Alice)"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
              }}
            />
            <button type="submit" className="btn btn-primary w-full">
              Continue
            </button>
          </form>
          {error && <p className="text-sm text-rose-700">{error}</p>}
        </div>
      </main>
    );
  }

  const hasLiveCall = activeCall !== null && activeCall.status !== "ended";
  const isIncomingRinging =
    hasLiveCall && !inCall && activeCall.initiatorUserId !== session.user.id;
  const isDisconnectedOwnCall =
    hasLiveCall && !inCall && activeCall.initiatorUserId === session.user.id;

  return (
    <main className="mx-auto max-w-6xl p-6 space-y-4">
      <header className="flex items-center justify-between rounded-xl border bg-white p-4">
        <div>
          <h1 className="text-lg font-semibold">
            BusyHour Voice & Video Calls
          </h1>
          <p className="text-xs text-slate-500">
            Signed in as{" "}
            <span className="font-medium text-slate-900">
              {session.user.displayName ?? session.user.externalId}
            </span>{" "}
            ({session.user.id})
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            cleanupMedia();
            setSession(null);
            setConversations([]);
            setSelectedId(null);
            setActiveCall(null);
          }}
        >
          Switch user
        </button>
      </header>

      {error && (
        <div className="rounded-lg border bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <aside className="rounded-xl border bg-white p-4 space-y-4">
          <form
            onSubmit={(e) => {
              void handleCreateRoom(e);
            }}
            className="space-y-2"
          >
            <label className="text-xs font-semibold text-slate-600">
              Call someone new
            </label>
            <div className="flex gap-2">
              <input
                className="input"
                placeholder="Peer name (e.g. Bob)"
                value={peerName}
                onChange={(e) => {
                  setPeerName(e.target.value);
                }}
              />
              <button type="submit" className="btn btn-primary">
                Add
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">
                Conversations
              </span>
              <button
                type="button"
                className="text-xs text-teal-700"
                onClick={() => void refreshConversations()}
              >
                Refresh
              </button>
            </div>
            <div className="space-y-2">
              {conversations.map(({ conversation }) => (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(conversation.id);
                  }}
                  className={`w-full rounded-lg border p-3 text-left text-sm ${
                    selectedId === conversation.id
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-slate-50 text-slate-900"
                  }`}
                >
                  <div className="font-medium">
                    {conversation.name ?? "Direct conversation"}
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    {conversation.id.slice(0, 8)}...
                  </div>
                </button>
              ))}
              {conversations.length === 0 && (
                <p className="text-xs text-slate-500">
                  No conversations yet. Add a peer above.
                </p>
              )}
            </div>
          </div>
        </aside>

        <section className="space-y-4">
          <div className="rounded-xl border bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Call Stage</h2>
                <p className="text-xs text-slate-500">
                  {selectedId
                    ? `Conversation ${selectedId}`
                    : "Select a conversation"}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!selectedId || inCall || hasLiveCall}
                  onClick={() => void handleStartCall("audio")}
                >
                  Audio Call
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!selectedId || inCall || hasLiveCall}
                  onClick={() => void handleStartCall("video")}
                >
                  Video Call
                </button>
              </div>
            </div>

            {isIncomingRinging && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-amber-50 p-3">
                <div className="text-sm text-amber-800">
                  Incoming{" "}
                  <span className="font-semibold">{activeCall.media}</span> call
                  ({activeCall.status})
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleJoinCall()}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => void handleDeclineCall()}
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            {isDisconnectedOwnCall && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-amber-50 p-3">
                <div className="text-sm text-amber-800">
                  Active{" "}
                  <span className="font-semibold">{activeCall.media}</span> call
                  in progress ({activeCall.status})
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleJoinCall()}
                  >
                    Reconnect
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => void handleEndCall()}
                  >
                    End Call
                  </button>
                </div>
              </div>
            )}

            {activeCall && (
              <div className="rounded-lg border bg-slate-50 p-3 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Status:{" "}
                    <strong className="font-semibold">
                      {activeCall.status}
                    </strong>{" "}
                    · Media: <strong>{activeCall.media}</strong>
                    {activeCall.endReason
                      ? ` · Reason: ${activeCall.endReason}`
                      : ""}
                  </span>
                  <span className="font-mono text-slate-500">
                    Billed min: {activeCall.billedParticipantMinutes}
                  </span>
                </div>
                {activeCall.deadlineAt && (
                  <div className="text-slate-500">
                    Prepaid deadline:{" "}
                    {new Date(activeCall.deadlineAt).toLocaleTimeString()}
                  </div>
                )}
              </div>
            )}

            {(localStream !== null ||
              Object.keys(remoteStreams).length > 0) && (
              <div className="video-stage">
                {localStream && (
                  <div className="video-tile">
                    <VideoElement stream={localStream} muted />
                    <span className="video-label">
                      You ({muted ? "muted" : "live"})
                    </span>
                  </div>
                )}
                {Object.entries(remoteStreams).map(([id, stream]) =>
                  stream.getVideoTracks().length > 0 ? (
                    <div key={id} className="video-tile">
                      <VideoElement stream={stream} />
                      <span className="video-label">
                        Remote ({id.slice(0, 6)})
                      </span>
                    </div>
                  ) : (
                    <AudioElement key={id} stream={stream} />
                  )
                )}
              </div>
            )}

            {inCall && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={toggleMute}
                >
                  {muted ? "Unmute" : "Mute"}
                </button>
                {activeCall?.media === "video" && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={toggleCamera}
                  >
                    {cameraOn ? "Camera Off" : "Camera On"}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleLeaveCall()}
                >
                  Leave
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void handleEndCall()}
                >
                  End for All
                </button>
              </div>
            )}

            {participants.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-600">
                  Participants ({participants.length})
                </div>
                <div className="space-y-1">
                  {participants.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-md border px-2 py-1 text-xs"
                    >
                      <span className="font-mono">{p.userId}</span>
                      <span className="text-slate-500">
                        {p.leftAt ? "left" : "connected"} ·{" "}
                        {p.sfuSessionId ? "SFU ready" : "no SFU"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border bg-white p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-600">
              Signaling & SFU Log
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1 font-mono text-xs text-slate-600">
              {logs.map((entry, idx) => (
                <div key={`${idx}-${entry}`}>{entry}</div>
              ))}
              {logs.length === 0 && (
                <div className="text-slate-500">Waiting for activity...</div>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

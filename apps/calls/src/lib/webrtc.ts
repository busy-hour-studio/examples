import type {
  CallMedia,
  CallParticipant,
  SfuTrackObject,
  UserClient,
} from "@examples/api";

export interface SfuPeerHandle {
  pc: RTCPeerConnection;
  localStream: MediaStream;
  pullParticipantTracks: (participant: CallParticipant) => Promise<void>;
  setMuted: (muted: boolean) => void;
  setCameraEnabled: (enabled: boolean) => Promise<void>;
  close: () => void;
}

export interface CreateSfuPeerOptions {
  client: UserClient;
  callId: string;
  userId: string;
  media: CallMedia;
  onRemoteStream: (sessionId: string, stream: MediaStream) => void;
  onLog: (message: string) => void;
}

const MAX_SUBSCRIBE_ATTEMPTS = 12;
const SUBSCRIBE_RETRY_MS = 1000;
const VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 640 },
  height: { ideal: 360 },
  frameRate: { max: 24 },
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Establish a WebRTC connection to BusyHour's Cloudflare Realtime SFU for one
 * call participant: fetches TURN credentials, publishes local tracks, and pulls
 * remote participants' tracks with automatic retry + SDP renegotiation.
 */
export async function createSfuPeer(
  options: CreateSfuPeerOptions
): Promise<SfuPeerHandle> {
  const { client, callId, userId, media, onRemoteStream, onLog } = options;

  const localStream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: media === "video" ? VIDEO_CONSTRAINTS : false,
  });

  const { iceServers } = await client.calls
    .turnCredentials(callId)
    .catch(() => ({
      iceServers: [{ urls: ["stun:stun.cloudflare.com:3478"] }],
    }));

  const pc = new RTCPeerConnection({ iceServers });
  const pulledSessions = new Set<string>();
  let closed = false;
  const isClosed = (): boolean => closed;
  let queue: Promise<void> = Promise.resolve();

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = queue.then(task, task);
    queue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  pc.onconnectionstatechange = () => {
    onLog(`WebRTC connectionState: ${pc.connectionState}`);
  };

  pc.ontrack = (event) => {
    const stream = event.streams[0] ?? new MediaStream([event.track]);
    const sessionKey = stream.id || event.track.id;
    onLog(`Remote track received (${event.track.kind})`);
    onRemoteStream(sessionKey, stream);
  };

  // Publish local tracks with sendonly transceivers (bitrate capped server-side via SDP).
  const localTracks: SfuTrackObject[] = [];
  let videoTransceiver: RTCRtpTransceiver | null = null;
  for (const track of localStream.getTracks()) {
    const transceiver = pc.addTransceiver(track, { direction: "sendonly" });
    if (track.kind === "video") {
      videoTransceiver = transceiver;
    }
    localTracks.push({
      location: "local",
      mid: transceiver.mid ?? undefined,
      trackName: `${userId}-${track.kind}`,
    });
  }

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  if (offer.sdp) {
    const published = await client.calls.addTracks(callId, {
      tracks: localTracks.map((t, index) => ({
        ...t,
        mid: pc.getTransceivers()[index]?.mid ?? t.mid,
      })),
      sessionDescription: { type: "offer", sdp: offer.sdp },
    });

    if (published.sessionDescription) {
      await pc.setRemoteDescription(published.sessionDescription);
      const trackSummary = published.tracks
        .map((t) => `${t.trackName}:${t.errorCode ?? "ok"}`)
        .join(", ");
      onLog(`Published local tracks (${trackSummary})`);
    }
  }

  async function pullParticipantTracks(participant: CallParticipant) {
    if (
      closed ||
      participant.userId === userId ||
      !participant.sfuSessionId ||
      participant.leftAt !== null ||
      pulledSessions.has(participant.sfuSessionId)
    ) {
      return;
    }

    const remoteSessionId = participant.sfuSessionId;
    pulledSessions.add(remoteSessionId);
    const kinds = media === "video" ? ["audio", "video"] : ["audio"];
    const remoteTracks: SfuTrackObject[] = kinds.map((kind) => ({
      location: "remote",
      sessionId: remoteSessionId,
      trackName: `${participant.userId}-${kind}`,
    }));

    for (let attempt = 1; attempt <= MAX_SUBSCRIBE_ATTEMPTS; attempt++) {
      if (isClosed()) {
        pulledSessions.delete(remoteSessionId);
        return;
      }

      try {
        const res = await client.calls.addTracks(callId, {
          tracks: remoteTracks,
        });

        const failedTracks = res.tracks.filter((t) => t.errorCode);
        if (failedTracks.length > 0 || !res.requiresImmediateRenegotiation) {
          const detail =
            failedTracks
              .map((t) => `${t.trackName}=${t.errorCode}`)
              .join(", ") || "no renegotiation";
          onLog(
            `Waiting for ${participant.userId} (sfu=${remoteSessionId.slice(0, 8)}) tracks (attempt ${attempt}/${MAX_SUBSCRIBE_ATTEMPTS}): ${detail}`
          );
          if (attempt < MAX_SUBSCRIBE_ATTEMPTS) {
            await sleep(SUBSCRIBE_RETRY_MS);
            continue;
          }
          pulledSessions.delete(remoteSessionId);
          return;
        }

        if (res.sessionDescription) {
          const remoteDesc = res.sessionDescription;
          await enqueue(async () => {
            if (isClosed()) return;
            await pc.setRemoteDescription(remoteDesc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (answer.sdp) {
              await client.calls.renegotiate(callId, {
                sessionDescription: { type: "answer", sdp: answer.sdp },
              });
            }
          });
          onLog(`Subscribed to ${participant.userId} tracks`);
          return;
        }
      } catch (error) {
        if (attempt < MAX_SUBSCRIBE_ATTEMPTS) {
          await sleep(SUBSCRIBE_RETRY_MS);
          continue;
        }
        pulledSessions.delete(remoteSessionId);
        const msg = error instanceof Error ? error.message : String(error);
        onLog(`Subscribe failed for ${participant.userId}: ${msg}`);
        return;
      }
    }
  }

  return {
    pc,
    localStream,
    pullParticipantTracks,
    setMuted: (muted: boolean) => {
      for (const track of localStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    },
    setCameraEnabled: async (enabled: boolean) => {
      if (!enabled) {
        for (const track of localStream.getVideoTracks()) {
          track.stop();
          localStream.removeTrack(track);
        }
        await videoTransceiver?.sender.replaceTrack(null);
        return;
      }

      const camStream = await navigator.mediaDevices.getUserMedia({
        video: VIDEO_CONSTRAINTS,
      });
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) return;
      localStream.addTrack(newTrack);
      await videoTransceiver?.sender.replaceTrack(newTrack);
    },
    close: () => {
      closed = true;
      for (const track of localStream.getTracks()) {
        track.stop();
      }
      pc.close();
    },
  };
}

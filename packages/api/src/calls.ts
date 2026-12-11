import { type ApiCall, unwrap } from "./http";
import {
  type CallMedia,
  type CallSessionData,
  type CallStateData,
  HttpMethod,
  type SfuRenegotiateResult,
  type SfuSessionDescription,
  type SfuTrackObject,
  type SfuTracksResult,
  type TurnCredentialsResult,
} from "./types";

/** Voice & video calls (PAYG), backed by the Cloudflare Realtime SFU. */
export function callsApi(call: ApiCall) {
  return {
    /** Start a call in a conversation. Broadcasts `call.started` to the
     *  conversation's WebSocket and webhooks. */
    start: (
      conversationId: string,
      input: { media: CallMedia; sessionDescription?: SfuSessionDescription }
    ) =>
      unwrap(
        call<{ data: CallSessionData }>(
          `/v1/conversations/${conversationId}/calls`,
          { method: HttpMethod.POST, body: input }
        )
      ),

    /** Return the current ringing/active call in a conversation, or `null`. */
    active: (conversationId: string) =>
      unwrap(
        call<{ data: CallStateData | null }>(
          `/v1/conversations/${conversationId}/calls/active`
        )
      ),

    /** Join an active/ringing call and open an SFU participant session. */
    join: (
      callId: string,
      input: { sessionDescription?: SfuSessionDescription } = {}
    ) =>
      unwrap(
        call<{ data: CallSessionData }>(`/v1/calls/${callId}/join`, {
          method: HttpMethod.POST,
          body: input,
        })
      ),

    /** Leave an ongoing call. Ends the call automatically if the last
     *  participant leaves. */
    leave: (callId: string) =>
      unwrap(
        call<{ data: CallStateData }>(`/v1/calls/${callId}/leave`, {
          method: HttpMethod.POST,
        })
      ),

    /** Decline a ringing call as a non-initiator participant. */
    decline: (callId: string) =>
      unwrap(
        call<{ data: CallStateData }>(`/v1/calls/${callId}/decline`, {
          method: HttpMethod.POST,
        })
      ),

    /** End a call for everyone. */
    end: (callId: string) =>
      unwrap(
        call<{ data: CallStateData }>(`/v1/calls/${callId}/end`, {
          method: HttpMethod.POST,
        })
      ),

    /** Publish local tracks or subscribe to remote tracks on the SFU. */
    addTracks: (
      callId: string,
      input: {
        tracks: SfuTrackObject[];
        sessionDescription?: SfuSessionDescription;
        autoDiscover?: boolean;
      }
    ) =>
      unwrap(
        call<{ data: SfuTracksResult }>(`/v1/calls/${callId}/sfu/tracks`, {
          method: HttpMethod.POST,
          body: input,
        })
      ),

    /** Complete an SFU SDP renegotiation (e.g. after pulling remote tracks). */
    renegotiate: (
      callId: string,
      input: { sessionDescription: SfuSessionDescription }
    ) =>
      unwrap(
        call<{ data: SfuRenegotiateResult }>(
          `/v1/calls/${callId}/sfu/renegotiate`,
          { method: HttpMethod.PUT, body: input }
        )
      ),

    /** Close published or subscribed SFU tracks by mid. */
    closeTracks: (
      callId: string,
      input: {
        tracks: { mid: string }[];
        sessionDescription?: SfuSessionDescription;
        force?: boolean;
      }
    ) =>
      unwrap(
        call<{ data: SfuTracksResult }>(
          `/v1/calls/${callId}/sfu/tracks/close`,
          { method: HttpMethod.PUT, body: input }
        )
      ),

    /** Request short-lived TURN ICE servers for WebRTC NAT traversal. */
    turnCredentials: (callId: string, input: { ttlSeconds?: number } = {}) =>
      unwrap(
        call<{ data: TurnCredentialsResult }>(`/v1/calls/${callId}/turn`, {
          method: HttpMethod.POST,
          body: input,
        })
      ),
  };
}

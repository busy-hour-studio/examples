# Voice & Video Calls (PAYG SFU)

Runnable Next.js app built on `@examples/api` demonstrating BusyHour voice and video calls over WebRTC + Cloudflare Realtime SFU:

- **Start / Join / Decline / Leave / End calls** scoped to a conversation (`POST /v1/conversations/:id/calls`, `/v1/calls/:id/*`)
- **TURN ICE credentials** (`POST /v1/calls/:id/turn`) and **SFU track relay & renegotiation** (`POST /v1/calls/:id/sfu/tracks`, `PUT /v1/calls/:id/sfu/renegotiate`)
- **Dual WebSocket signaling**: conversation socket (`/v1/conversations/:id/ws`) for incoming `call.started` alerts, and call room socket (`/v1/calls/:id/ws`) with `ping`/`pong` heartbeats for `call.participant_joined`, `call.participant_left`, and `call.ended`
- **Signed webhook handler** (`/api/webhooks`) verifying `call.started` and `call.ended` events

## Prerequisites

Your BusyHour project must be on a **PAYG** plan with `messaging` and `calls` enabled, plus Cloudflare Realtime SFU credentials configured on the backend.

## Setup

```sh
cp .env.example .env.local
# Fill BUSYHOUR_API_KEY and BUSYHOUR_PROJECT_ID
bun dev
```

Open [http://localhost:3014](http://localhost:3014) in two browser tabs (e.g. `Alice` and `Bob`) to place a live audio or video call.

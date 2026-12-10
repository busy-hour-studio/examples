# BusyHour × Expo (React Native)

Runnable Expo Router mobile app built on `@examples/api` demonstrating **Chat**,
**Activity Feed**, and **Notification Inbox** on iOS and Android (Expo Go).

A mobile app must never embed your `BUSYHOUR_API_KEY`, so this app reuses the
Hono backend from [`apps/react-hono`](../react-hono) (`EXPO_PUBLIC_BACKEND_URL`)
for `/api/session`, `/api/users`, and `/api/notify`, stores the session token
in `expo-secure-store`, and calls the BusyHour REST + WebSocket API directly via
`@examples/api`.

## Setup

1. Start the Hono backend from `apps/react-hono`:

   ```sh
   cd ../react-hono
   cp .env.example .env   # fill BUSYHOUR_API_KEY and BUSYHOUR_PROJECT_ID
   bun run start          # serves http://localhost:3001
   ```

2. Configure and start the Expo app:

   ```sh
   cp .env.example .env
   bun run start
   ```

   Scan the QR code in **Expo Go** (set `EXPO_PUBLIC_BACKEND_URL` to your
   machine's LAN IP when testing on a physical device, or `http://10.0.2.2:3001`
   on Android emulator).

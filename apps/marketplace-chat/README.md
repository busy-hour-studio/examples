# Marketplace Buyer–Seller Chat + Order Notifications

Runnable Next.js solution template built on `@examples/api` demonstrating:

- **Order-scoped conversations** (`attributes: { orderId, itemTitle, totalIdr, status }`)
- **Idempotent system/order messages** (`externalId: "order-<orderId>-<status>"`)
- **Live WebSocket messaging + `✓✓` read receipts** (`connectConversation` + `chat.markRead`)
- **Push + inbox order notifications** (`POST /api/orders/notify` → `sendNotification({ push: true })`)
- **Signed webhook verification** (`POST /api/webhooks/busyhour` verifying `X-BusyHour-Signature`)

## Setup

```sh
cp .env.example .env.local
# Fill BUSYHOUR_API_KEY and BUSYHOUR_PROJECT_ID (enable messaging, notifications, webhooks)
bun dev
```

Open [http://localhost:3011](http://localhost:3011).

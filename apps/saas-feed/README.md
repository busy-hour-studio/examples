# SaaS Team Activity Feed + In-App Inbox

Runnable Next.js solution template built on `@examples/api` demonstrating:

- **Backend-driven non-social events** (`invoice.paid`, `task.assigned`, `deploy.succeeded`) with idempotent `externalId`s
- **Depth-1 threaded comments** (`feeds.createComment` with `parentId`)
- **Reactions** (`feeds.react`)
- **In-app notification bell** (`notificationsApi.unreadCount`, `list`, `markRead`, `markAllRead`)

## Setup

```sh
cp .env.example .env.local
# Fill BUSYHOUR_API_KEY and BUSYHOUR_PROJECT_ID (enable activities, comments, reactions, notifications)
bun dev
```

Open [http://localhost:3012](http://localhost:3012).

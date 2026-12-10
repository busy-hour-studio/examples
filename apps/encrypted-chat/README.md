# Encrypted Consultation / Fintech Chat

Runnable Next.js solution template built on `@examples/api` demonstrating:

- **Searchable encrypted rooms** (`encryptionMode: "encrypted_searchable"`)
- **Sealed storage at rest** (AES-256-GCM per-project keyring, no plaintext stored)
- **Keyed-token server-side search** (`GET /v1/conversations/:id/messages?query=...`)

## Setup

```sh
cp .env.example .env.local
# Fill BUSYHOUR_API_KEY and BUSYHOUR_PROJECT_ID (enable messaging + encrypted_searchable)
bun dev
```

Open [http://localhost:3013](http://localhost:3013).

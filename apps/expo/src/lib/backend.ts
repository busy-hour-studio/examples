import type { NotificationSend, Session } from "@examples/api";

const DEFAULT_BACKEND_URL = "http://localhost:3001";

function backendBaseUrl(): string {
  return process.env.EXPO_PUBLIC_BACKEND_URL ?? DEFAULT_BACKEND_URL;
}

async function postJson<T>(
  path: string,
  body: Record<string, unknown>,
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${backendBaseUrl()}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(text || `Backend request failed (${res.status})`);
  }

  return (await res.json()) as T;
}

export function createDemoSession(name: string): Promise<Session> {
  return postJson<Session>("/api/session", { name });
}

export function upsertDemoUser(
  token: string,
  name: string
): Promise<{ id: string; displayName: string | null }> {
  return postJson<{ id: string; displayName: string | null }>(
    "/api/users",
    { name },
    token
  );
}

export function sendDemoNotification(
  token: string,
  input: { userId?: string; title?: string; body?: string }
): Promise<NotificationSend> {
  return postJson<NotificationSend>("/api/notify", input, token);
}

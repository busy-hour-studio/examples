import "server-only";
import {
  BusyHourError,
  createServerClient,
  createUserClient,
} from "@examples/api";
import type { User } from "@examples/api";

export const AppErrorCode = {
  UNAUTHORIZED: "UNAUTHORIZED",
  INVALID_REQUEST: "INVALID_REQUEST",
  INTERNAL: "INTERNAL",
} as const;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Copy .env.example to .env.local.`);
  }
  return value;
}

const baseUrl = process.env.BUSYHOUR_API_URL;

export function busyhourServer() {
  return createServerClient({
    apiKey: requireEnv("BUSYHOUR_API_KEY"),
    projectId: requireEnv("BUSYHOUR_PROJECT_ID"),
    baseUrl,
  });
}

export async function requireCaller(request: Request): Promise<User> {
  const token = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");
  if (!token) {
    throw new BusyHourError(401, AppErrorCode.UNAUTHORIZED, "Sign in first.");
  }
  return createUserClient({ token, baseUrl }).users.me();
}

export function externalIdFor(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function readName(request: Request): Promise<string> {
  const body = (await request.json().catch(() => ({}))) as { name?: unknown };
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || !externalIdFor(name)) {
    throw new BusyHourError(
      400,
      AppErrorCode.INVALID_REQUEST,
      "Enter a name with at least one letter or digit."
    );
  }
  return name;
}

export function errorResponse(error: unknown): Response {
  if (error instanceof BusyHourError) {
    return Response.json(
      { error: { code: error.code, message: error.message } },
      { status: error.status }
    );
  }
  const message = error instanceof Error ? error.message : "Unexpected error";
  return Response.json(
    { error: { code: AppErrorCode.INTERNAL, message } },
    { status: 500 }
  );
}

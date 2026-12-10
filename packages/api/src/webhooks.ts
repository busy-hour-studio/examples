export interface VerifyWebhookSignatureInput {
  /** The endpoint's signing secret (`whsec_...`). */
  secret: string;
  /** Value of the `X-BusyHour-Signature` header (`t=<ts>,v1=<hex>` or `<hex>`). */
  signature: string;
  /** Exact raw request body string before JSON parsing. */
  rawBody: string;
}

const encoder = new TextEncoder();

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifies an incoming BusyHour webhook `X-BusyHour-Signature` header using
 * Web Crypto HMAC-SHA256. Supports both `t=<ts>,v1=<hex>` and bare `<hex>`.
 */
export async function verifyWebhookSignature(
  input: VerifyWebhookSignatureInput
): Promise<boolean> {
  const parts = input.signature.split(",").map((part) => part.trim());
  const timestamp = parts
    .find((part) => part.startsWith("t="))
    ?.slice(2)
    .trim();
  const v1 = parts
    .find((part) => part.startsWith("v1="))
    ?.slice(3)
    .trim();
  const expectedHex = v1 ?? input.signature.trim();
  const signedPayload = timestamp
    ? `${timestamp}.${input.rawBody}`
    : input.rawBody;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(input.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(signedPayload)
  );
  const actualHex = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  return timingSafeEqualHex(actualHex, expectedHex.toLowerCase());
}

import "server-only";

const encoder = new TextEncoder();

async function hmacSha256(
  key: BufferSource,
  data: string
): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(data));
}

async function sha256Hex(data: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(data));
  return toHex(digest);
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface PresignConfig {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl: string;
}

export function readPresignConfig(): PresignConfig | null {
  const endpoint = process.env.S3_ENDPOINT?.replace(/\/+$/, "");
  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  const publicUrl = process.env.S3_PUBLIC_URL?.replace(/\/+$/, "");
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey || !publicUrl) {
    return null;
  }
  return {
    endpoint,
    bucket,
    region: process.env.S3_REGION ?? "auto",
    accessKeyId,
    secretAccessKey,
    publicUrl,
  };
}

/**
 * Create an AWS SigV4 presigned PUT URL using Web Crypto (zero external deps).
 * Works with Cloudflare R2, AWS S3, MinIO, and other S3-compatible stores.
 */
export async function presignPutObject(
  config: PresignConfig,
  input: { key: string; contentType: string; expiresSeconds?: number }
): Promise<{ uploadUrl: string; publicUrl: string }> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const expires = input.expiresSeconds ?? 300;

  const url = new URL(`${config.endpoint}/${config.bucket}/${input.key}`);
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;

  const query = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expires),
    "X-Amz-SignedHeaders": "content-type;host",
  });
  query.sort();

  const canonicalHeaders = `content-type:${input.contentType}\nhost:${url.host}\n`;
  const canonicalRequest = [
    "PUT",
    url.pathname,
    query.toString(),
    canonicalHeaders,
    "content-type;host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = await hmacSha256(
    encoder.encode(`AWS4${config.secretAccessKey}`),
    dateStamp
  );
  const kRegion = await hmacSha256(kDate, config.region);
  const kService = await hmacSha256(kRegion, "s3");
  const kSigning = await hmacSha256(kService, "aws4_request");
  const signature = toHex(await hmacSha256(kSigning, stringToSign));

  query.set("X-Amz-Signature", signature);
  url.search = query.toString();

  return {
    uploadUrl: url.toString(),
    publicUrl: `${config.publicUrl}/${input.key}`,
  };
}

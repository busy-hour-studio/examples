import { AppErrorCode } from "@/lib/constants";
import { presignPutObject, readPresignConfig } from "@/lib/presign";
import { errorResponse, requireCaller } from "@/lib/server";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);
const MAX_BYTES = 10 * 1024 * 1024;

interface PresignBody {
  filename?: unknown;
  contentType?: unknown;
  sizeBytes?: unknown;
}

/**
 * Sign a short-lived R2/S3 PUT URL so the browser can upload attachments
 * directly without routing binary bytes through BusyHour.
 */
export async function POST(request: Request) {
  try {
    const caller = await requireCaller(request);
    const config = readPresignConfig();
    if (!config) {
      return Response.json(
        {
          error: {
            code: AppErrorCode.INTERNAL,
            message:
              "S3 / R2 upload environment variables are not configured on the server.",
          },
        },
        { status: 503 }
      );
    }

    const body = (await request.json()) as PresignBody;
    const filename =
      typeof body.filename === "string" && body.filename.trim()
        ? body.filename.trim()
        : "file";
    const contentType =
      typeof body.contentType === "string" ? body.contentType : "";
    const sizeBytes =
      typeof body.sizeBytes === "number" ? body.sizeBytes : Number.NaN;

    if (!ALLOWED_TYPES.has(contentType)) {
      return Response.json(
        {
          error: {
            code: AppErrorCode.INVALID_REQUEST,
            message: `Unsupported file type: ${contentType || "unknown"}`,
          },
        },
        { status: 400 }
      );
    }
    if (
      !Number.isFinite(sizeBytes) ||
      sizeBytes <= 0 ||
      sizeBytes > MAX_BYTES
    ) {
      return Response.json(
        {
          error: {
            code: AppErrorCode.INVALID_REQUEST,
            message: "File must be between 1 byte and 10 MB.",
          },
        },
        { status: 400 }
      );
    }

    const ext = filename.includes(".") ? filename.split(".").pop() : "bin";
    const key = `uploads/${caller.id}/${crypto.randomUUID()}.${ext}`;
    const signed = await presignPutObject(config, { key, contentType });

    return Response.json({
      key,
      uploadUrl: signed.uploadUrl,
      publicUrl: signed.publicUrl,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

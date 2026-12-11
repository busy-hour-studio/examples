import {
  busyhourServer,
  errorResponse,
  externalIdFor,
  readName,
} from "@/lib/server";

export async function POST(request: Request) {
  try {
    const name = await readName(request);
    const session = await busyhourServer().createSession({
      externalId: externalIdFor(name),
      displayName: name,
    });
    return Response.json(session);
  } catch (error) {
    return errorResponse(error);
  }
}

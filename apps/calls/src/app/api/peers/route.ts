import {
  busyhourServer,
  errorResponse,
  externalIdFor,
  readName,
} from "@/lib/server";

/** Upsert a peer user by display name so a caller can start a DM/call before
 *  the peer opens their tab. */
export async function POST(request: Request) {
  try {
    const name = await readName(request);
    const user = await busyhourServer().upsertUser({
      externalId: externalIdFor(name),
      displayName: name,
    });
    return Response.json({ user });
  } catch (error) {
    return errorResponse(error);
  }
}

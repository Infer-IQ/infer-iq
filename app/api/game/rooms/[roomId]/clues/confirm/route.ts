import { NextResponse } from "next/server";

import { developmentGameService } from "@/src/game/server/development-store.ts";
import {
  gameErrorResponse,
  isDevelopmentEnvironment,
  readJsonObject,
  readOptionalString,
  readRequiredString,
} from "@/src/game/server/http.ts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface ConfirmClueRouteContext {
  params: Promise<{ roomId: string }>;
}

export async function POST(request: Request, context: ConfirmClueRouteContext) {
  try {
    const { roomId } = await context.params;
    const body = await readJsonObject(request);
    const actorPlayerId = readRequiredString(body, "actorPlayerId");
    const snapshot = await developmentGameService.confirmPlayerClue(
      roomId,
      actorPlayerId,
      readRequiredString(body, "clueId"),
      {
        viewerPlayerId: isDevelopmentEnvironment()
          ? readOptionalString(body, "viewerPlayerId") ?? actorPlayerId
          : actorPlayerId,
        includeDebug: isDevelopmentEnvironment(),
      },
    );

    return NextResponse.json(snapshot);
  } catch (error) {
    return gameErrorResponse(error);
  }
}

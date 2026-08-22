import { NextResponse } from "next/server";

import { developmentGameService } from "@/src/game/server/development-store.ts";
import {
  assertDevelopmentEnvironment,
  gameErrorResponse,
  readJsonObject,
  readOptionalString,
  readRequiredBoolean,
} from "@/src/game/server/http.ts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface ReadyRouteContext {
  params: Promise<{ roomId: string; playerId: string }>;
}

export async function POST(request: Request, context: ReadyRouteContext) {
  try {
    assertDevelopmentEnvironment();
    const { roomId, playerId } = await context.params;
    const body = await readJsonObject(request);
    const snapshot = await developmentGameService.setPlayerReady(
      roomId,
      playerId,
      readRequiredBoolean(body, "ready"),
      {
        viewerPlayerId: readOptionalString(body, "viewerPlayerId"),
        includeDebug: true,
      },
    );

    return NextResponse.json(snapshot);
  } catch (error) {
    return gameErrorResponse(error);
  }
}

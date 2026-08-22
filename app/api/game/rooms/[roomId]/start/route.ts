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

interface StartRouteContext {
  params: Promise<{ roomId: string }>;
}

export async function POST(request: Request, context: StartRouteContext) {
  try {
    const { roomId } = await context.params;
    const body = await readJsonObject(request);
    const isDevelopment = isDevelopmentEnvironment();
    const snapshot = await developmentGameService.startRoomMatch(
      roomId,
      readRequiredString(body, "actorPlayerId"),
      {
        viewerPlayerId: isDevelopment
          ? readOptionalString(body, "viewerPlayerId")
          : undefined,
        includeDebug: isDevelopment,
      },
    );

    return NextResponse.json(snapshot, { status: 201 });
  } catch (error) {
    return gameErrorResponse(error);
  }
}

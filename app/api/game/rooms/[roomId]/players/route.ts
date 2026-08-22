import { NextResponse } from "next/server";

import { developmentGameService } from "@/src/game/server/development-store.ts";
import {
  assertDevelopmentEnvironment,
  gameErrorResponse,
  readJsonObject,
  readOptionalString,
  readRequiredString,
} from "@/src/game/server/http.ts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface PlayersRouteContext {
  params: Promise<{ roomId: string }>;
}

export async function POST(request: Request, context: PlayersRouteContext) {
  try {
    assertDevelopmentEnvironment();
    const { roomId } = await context.params;
    const body = await readJsonObject(request);
    const snapshot = await developmentGameService.addPlayer(
      roomId,
      readRequiredString(body, "displayName"),
      {
        viewerPlayerId: readOptionalString(body, "viewerPlayerId"),
        includeDebug: true,
      },
    );

    return NextResponse.json(snapshot, { status: 201 });
  } catch (error) {
    return gameErrorResponse(error);
  }
}

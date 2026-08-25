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

interface ResolveClueRouteContext {
  params: Promise<{ roomId: string }>;
}

export async function POST(request: Request, context: ResolveClueRouteContext) {
  try {
    assertDevelopmentEnvironment();
    const { roomId } = await context.params;
    const body = await readJsonObject(request);
    const snapshot = await developmentGameService.resolveCurrentClueRound(
      roomId,
      readRequiredString(body, "actorPlayerId"),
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

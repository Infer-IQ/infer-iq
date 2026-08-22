import { type NextRequest, NextResponse } from "next/server";

import { developmentGameService } from "@/src/game/server/development-store.ts";
import {
  gameErrorResponse,
  isDevelopmentEnvironment,
} from "@/src/game/server/http.ts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface RoomRouteContext {
  params: Promise<{ roomId: string }>;
}

export async function GET(request: NextRequest, context: RoomRouteContext) {
  try {
    const { roomId } = await context.params;
    const isDevelopment = isDevelopmentEnvironment();
    const requestedViewer = request.nextUrl.searchParams.get("viewerPlayerId") ?? undefined;
    const snapshot = await developmentGameService.getRoomSnapshot(roomId, {
      viewerPlayerId: isDevelopment ? requestedViewer : undefined,
      includeDebug: isDevelopment,
    });

    return NextResponse.json(snapshot);
  } catch (error) {
    return gameErrorResponse(error);
  }
}

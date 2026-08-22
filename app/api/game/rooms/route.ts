import { NextResponse } from "next/server";

import { developmentGameService } from "@/src/game/server/development-store.ts";
import {
  gameErrorResponse,
  isDevelopmentEnvironment,
  readJsonObject,
  readRequiredString,
} from "@/src/game/server/http.ts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await readJsonObject(request);
    const hostDisplayName = readRequiredString(body, "hostDisplayName");
    const snapshot = await developmentGameService.createPrototypeRoom(
      hostDisplayName,
      { includeDebug: isDevelopmentEnvironment() },
    );

    return NextResponse.json(snapshot, { status: 201 });
  } catch (error) {
    return gameErrorResponse(error);
  }
}

import { NextResponse } from "next/server";

import type { GameApiError } from "../api/contracts.ts";
import { GameDomainError } from "../domain/errors.ts";

export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  let value: unknown;

  try {
    value = await request.json();
  } catch {
    throw new GameDomainError("INVALID_INPUT", "The request body must be valid JSON.");
  }

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new GameDomainError("INVALID_INPUT", "The request body must be an object.");
  }

  return value as Record<string, unknown>;
}

export function readRequiredString(
  body: Record<string, unknown>,
  key: string,
): string {
  const value = body[key];

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new GameDomainError("INVALID_INPUT", `${key} must be a non-empty string.`);
  }

  return value.trim();
}

export function readOptionalString(
  body: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = body[key];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

export function readRequiredBoolean(
  body: Record<string, unknown>,
  key: string,
): boolean {
  const value = body[key];

  if (typeof value !== "boolean") {
    throw new GameDomainError("INVALID_INPUT", `${key} must be a boolean.`);
  }

  return value;
}

export function isDevelopmentEnvironment(): boolean {
  return process.env.NODE_ENV === "development";
}

export function assertDevelopmentEnvironment(): void {
  if (!isDevelopmentEnvironment()) {
    throw new GameDomainError(
      "DEVELOPMENT_ONLY",
      "This simulation action is only available in development.",
    );
  }
}

const ERROR_STATUS: Readonly<Record<string, number>> = {
  DEVELOPMENT_ONLY: 404,
  MATCH_NOT_FOUND: 404,
  ROOM_NOT_FOUND: 404,
  NOT_HOST: 403,
  ROOM_ALREADY_EXISTS: 409,
  ROOM_FULL: 409,
  ROOM_NOT_IN_LOBBY: 409,
  ROOM_NOT_READY: 409,
  MATCH_ALREADY_AT_RESULTS: 409,
  CLUE_ALREADY_LOCKED: 409,
  CLUE_ROUND_NOT_ACTIVE: 409,
  CLUE_ROUND_NOT_REVEALED: 409,
  CLUE_SELECTION_CLOSED: 409,
};

export function gameErrorResponse(error: unknown): NextResponse<GameApiError> {
  if (error instanceof GameDomainError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message } },
      { status: ERROR_STATUS[error.code] ?? 400 },
    );
  }

  console.error("Unexpected game API error", error);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "The game room could not complete that action.",
      },
    },
    { status: 500 },
  );
}

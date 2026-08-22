import { isRoomReadyToStart } from "../domain/room.ts";
import type { Room } from "../domain/types.ts";
import styles from "./game-room.module.css";

interface LobbyViewProps {
  room: Room;
  isDevelopment: boolean;
  busyAction: string | null;
  onAddPlayer: () => void;
  onStartMatch: () => void;
  onToggleReady: (playerId: string, ready: boolean) => void;
}

export function LobbyView({
  room,
  isDevelopment,
  busyAction,
  onAddPlayer,
  onStartMatch,
  onToggleReady,
}: LobbyViewProps) {
  const seats = Array.from({ length: room.maxPlayers }, (_, index) => index + 1);
  const canStart = isRoomReadyToStart(room);

  return (
    <section className={styles.roomPanel} aria-labelledby="room-title">
      <div className={styles.roomHeading}>
        <div>
          <p className={styles.eyebrow}>Room / Lobby</p>
          <h1 id="room-title">Football <span>— Clubs</span></h1>
        </div>
        <span className={styles.statusBadge}>Waiting for players</span>
      </div>

      <div className={styles.lobbyLayout}>
        <section className={styles.playersPanel} aria-labelledby="players-title">
          <div className={styles.sectionTopline}>
            <h2 id="players-title">Players</h2>
            <span>{room.players.length} / {room.maxPlayers}</span>
          </div>

          <ol className={styles.seatList}>
            {seats.map((seat) => {
              const player = room.players.find((candidate) => candidate.seat === seat);
              const isReady = player?.status === "ready";

              return (
                <li className={styles.seat} key={seat}>
                  <span className={styles.seatNumber}>0{seat}</span>
                  {player ? (
                    <>
                      <div className={styles.playerIdentity}>
                        <strong>{player.displayName}</strong>
                        <span>{player.isHost ? "Host" : `Seat ${seat}`}</span>
                      </div>
                      <span className={isReady ? styles.readyState : styles.waitingState}>
                        {isReady ? "Ready" : "Not ready"}
                      </span>
                      {isDevelopment ? (
                        <button
                          className={styles.smallButton}
                          disabled={busyAction !== null}
                          onClick={() => onToggleReady(player.id, !isReady)}
                          type="button"
                        >
                          {isReady ? "Set not ready" : "Set ready"}
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <div className={styles.emptySeat}>
                      <strong>Open seat</strong>
                      <span>Waiting</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          {isDevelopment && room.players.length < room.maxPlayers ? (
            <button
              className={styles.secondaryButton}
              disabled={busyAction !== null}
              onClick={onAddPlayer}
              type="button"
            >
              {busyAction === "add-player" ? "Adding…" : "Add simulated player"}
            </button>
          ) : null}
        </section>

        <aside className={styles.startPanel}>
          <p className={styles.eyebrow}>Host controls</p>
          <h2>Start when the room is certain.</h2>
          <p>
            Three occupied seats. Three ready players. Unique cards are assigned
            only after the host starts the match.
          </p>
          <button
            className={styles.primaryButton}
            disabled={!canStart || busyAction !== null}
            onClick={onStartMatch}
            type="button"
          >
            {busyAction === "start-match" ? "Starting Match…" : "Start Match"}
          </button>
          <span className={styles.startRequirement} aria-live="polite">
            {canStart
              ? "Room ready"
              : `${room.maxPlayers - room.players.length} open seat${room.maxPlayers - room.players.length === 1 ? "" : "s"} · ${room.players.filter((player) => player.status !== "ready").length} player${room.players.filter((player) => player.status !== "ready").length === 1 ? "" : "s"} not ready`}
          </span>
        </aside>
      </div>
    </section>
  );
}

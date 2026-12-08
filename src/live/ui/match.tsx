"use client";
import { ArchiveNotes } from "./archive-notes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useRoom } from "./api";
import {
  CONFIDENCES,
  ROUND_NAMES,
  creditText,
  type Action,
  type Candidate,
  type Pool,
  type MatchView,
  type RoomView,
} from "../types";
import { useRoomNavigationPhase } from "@/src/navigation/app-shell";
import { SeatName } from "./agent-identity";
import { Clock } from "./clock";
type Submit = (a: Action) => Promise<boolean>;
function Identity({
  card,
  hidden = false,
}: {
  card?: NonNullable<MatchView["own"]>["identity"];
  hidden?: boolean;
}) {
  const visible = !hidden && card;
  const initials = visible
    ? visible.name
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => word[0])
        .filter((_, i, list) => i === 0 || i === list.length - 1)
        .join("")
    : "";
  return (
    <div
      className={"playing-card " + (hidden ? "concealed" : card?.pool || "")}
    >
      <span>{hidden ? "INFER-IQ" : "PRIVATE IDENTITY"}</span>
      <i aria-hidden="true" className="cipher-mark">
        {visible && <b className="card-initials">{initials}</b>}
      </i>
      <div>
        <small>
          {hidden
            ? "Sealed until reveal"
            : card?.pool === "clubs"
              ? "Football club"
              : "Football player"}
        </small>
        <strong>{hidden ? "Hidden card" : card?.name}</strong>
        {visible && (
          <small className="card-year">
            {visible.pool === "clubs" ? "Founded" : "Born"} {visible.year}
          </small>
        )}
      </div>
    </div>
  );
}
function CandidatePool({
  cards,
  eligible,
  selected,
  onSelect,
}: {
  cards: Candidate[];
  eligible?: Candidate[];
  selected?: string;
  onSelect?: (id: string) => void;
}) {
  return (
    <details className="candidate-pool">
      <summary>
        Candidate pool <small>{cards.length} possible identities</small>
      </summary>
      {onSelect && (
        <p>
          Choose a name to fill your prediction. You can change it until you
          lock.
        </p>
      )}
      <ul>
        {cards.map((c) => (
          <li key={c.id}>
            {onSelect ? (
              <button
                type="button"
                aria-pressed={selected === c.id}
                disabled={!eligible?.some((choice) => choice.id === c.id)}
                onClick={() => onSelect(c.id)}
              >
                {c.name}
              </button>
            ) : (
              c.name
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
function ClueChoice({
  match,
  act,
  busy,
  now,
}: {
  match: MatchView;
  act: Submit;
  busy: boolean;
  now: number;
}) {
  const [selected, setSelected] = useState("");
  const own = match.own!;
  if (!own.options.length) return null;
  const reveal = match.history.some((c) => c.round === match.round);
  return (
    <section className="paper">
      <p className="kicker">Your public clue</p>
      <h2>
        {reveal
          ? "Clues revealed"
          : own.confirmed
            ? "Clue confirmed"
            : "Choose what to reveal"}
      </h2>
      {reveal ? (
        <p>
          {
            match.history.find(
              (c) => c.round === match.round && c.target === own.id,
            )?.text
          }
        </p>
      ) : own.confirmed ? (
        <p>Waiting for the simultaneous reveal.</p>
      ) : (
        <>
          <p>
            Selection closes in{" "}
            <Clock
              end={match.start + (match.round - 1) * 60000 + 15000}
              now={now}
            />
          </p>
          <div className="clue-options">
            {own.options.map((c, i) => (
              <button
                key={c.id}
                aria-pressed={selected === c.id}
                onClick={() => setSelected(c.id)}
              >
                <small>{String.fromCharCode(65 + i)}</small>
                {c.text}
              </button>
            ))}
          </div>
          <button
            className="primary"
            disabled={!selected || busy}
            onClick={() => act({ type: "clue", clue: selected })}
          >
            Confirm clue
          </button>
        </>
      )}
    </section>
  );
}
function PredictionForm({
  m,
  target,
  act,
  busy,
}: {
  m: MatchView;
  target: string;
  act: Submit;
  busy: boolean;
}) {
  const own = m.own!,
    old = own.predictions.find((p) => p.target === target);
  const [card, setCard] = useState(old?.card || ""),
    [confidence, setConfidence] = useState(old?.confidence ?? 50),
    [confirm, setConfirm] = useState(false);
  const name = (id: string) => m.cards.find((c) => c.id === id)?.name;
  const eligible = m.cards.filter(
    (c) =>
      c.id !== own.card &&
      !own.predictions.some((p) => p.target !== target && p.card === c.id),
  );
  function select(id: string) {
    setCard(id);
    setConfirm(false);
  }
  if (old?.locked)
    return (
      <div className="inset">
        <p className="kicker">Prediction locked · Round {old.round}</p>
        <h3>
          {name(old.card)} · {old.confidence}%
        </h3>
        <CandidatePool cards={m.cards} />
      </div>
    );
  return (
    <div className="inset">
      <p className="kicker">Your private prediction</p>
      <CandidatePool
        cards={m.cards}
        eligible={eligible}
        selected={card}
        onSelect={select}
      />
      <label>
        Predicted identity
        <select value={card} onChange={(e) => select(e.target.value)}>
          <option value="">Select a candidate</option>
          {eligible.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Confidence</legend>
        <div className="segments">
          {CONFIDENCES.map((c) => (
            <button
              aria-pressed={confidence === c}
              onClick={() => {
                setConfidence(c);
                setConfirm(false);
              }}
              key={c}
            >
              {c}%
            </button>
          ))}
        </div>
      </fieldset>
      <p>
        {(6 - m.round) * 100 + confidence * 10} points if correct · −
        {confidence * 5} if incorrect
      </p>
      {confirm ? (
        <div className="confirm">
          <p>
            Lock <b>{name(card)}</b> at <b>{confidence}%</b> for this opponent?
            This is final.
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              act({ type: "lock", target, card, confidence, confirm: true })
            }
          >
            Confirm lock
          </button>
          <button className="linebtn" onClick={() => setConfirm(false)}>
            Keep editing
          </button>
        </div>
      ) : (
        <div className="actions">
          <button
            className="linebtn"
            disabled={
              busy ||
              !card ||
              (old?.card === card && old?.confidence === confidence)
            }
            onClick={() => act({ type: "predict", target, card, confidence })}
          >
            {old?.card === card && old?.confidence === confidence
              ? "Saved"
              : "Save read"}
          </button>
          <button
            className="primary"
            disabled={busy || !card}
            onClick={() => setConfirm(true)}
          >
            Lock prediction
          </button>
        </div>
      )}
    </div>
  );
}
function Lifeline({
  m,
  pool,
  target,
  act,
  busy,
}: {
  m: MatchView;
  pool: Pool;
  target: string;
  act: Submit;
  busy: boolean;
}) {
  const [kind, setKind] = useState("investigate"),
    [question, setQ] = useState("decade"),
    [scan, setScan] = useState<string[]>(["", "", ""]),
    [clue, setClue] = useState("");
  const intel = m.own!.intel;
  if (intel)
    return intel.target === target ? (
      <p className="inset">
        <b>Private lifeline</b>
        <br />
        {intel.answer}
      </p>
    ) : null;
  if (m.round !== 3) return null;
  const clues = m.history.filter((c) => c.target === target);
  return (
    <div className="inset">
      <p className="kicker">One private lifeline</p>
      <label>
        Tool
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="investigate">Private investigation</option>
          <option value="scan">Elimination scan</option>
          <option value="dive">Clue deep dive</option>
        </select>
      </label>
      {kind === "investigate" ? (
        <label>
          Question
          <select value={question} onChange={(e) => setQ(e.target.value)}>
            <option value="decade">Which decade?</option>
            <option value="year">Which exact year?</option>
            <option value="association">
              {pool === "players" ? "Which citizenship?" : "Which country?"}
            </option>
          </select>
        </label>
      ) : kind === "dive" ? (
        <label>
          Public clue
          <select value={clue} onChange={(e) => setClue(e.target.value)}>
            <option value="">Select a clue</option>
            {clues.map((c) => (
              <option key={c.round} value={c.id}>
                {c.text}
              </option>
            ))}
          </select>
        </label>
      ) : (
        scan.map((v, i) => (
          <label key={i}>
            Candidate {i + 1}
            <select
              value={v}
              onChange={(e) =>
                setScan((xs) =>
                  xs.map((x, j) => (i === j ? e.target.value : x)),
                )
              }
            >
              <option value="">Select an identity</option>
              {m.cards
                .filter((c) => c.id === v || !scan.includes(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
        ))
      )}
      <button
        className="linebtn"
        disabled={
          busy ||
          (kind === "scan" && scan.some((v) => !v)) ||
          (kind === "dive" && !clue)
        }
        onClick={() =>
          act({ type: "lifeline", kind, question, cards: scan, clue, target })
        }
      >
        Use lifeline
      </button>
    </div>
  );
}
export function Dossier({
  r,
  act,
  busy = false,
}: {
  r: RoomView;
  act?: Submit;
  busy?: boolean;
}) {
  const m = r.match!,
    [chosen, setChosen] = useState("");
  const target =
    r.seats.find((p) => p.id === chosen) ??
    r.seats.find((p) => p.id !== r.viewer) ??
    r.seats[0];
  const clues = m.history.filter((c) => c.target === target.id);
  return (
    <section className="paper">
      <p className="kicker">Public dossier</p>
      <div className="player-tabs" aria-label="Inspect participant">
        {r.seats.map((s) => (
          <button
            key={s.id}
            aria-pressed={target.id === s.id}
            onClick={() => setChosen(s.id)}
          >
            <SeatName seat={s} />
            {s.id === r.viewer ? " · You" : ""}
          </button>
        ))}
      </div>
      <h2>
        <SeatName seat={target} />
      </h2>
      {clues.length ? (
        <ol className="clues">
          {clues.map((c) => (
            <li key={c.round}>
              <small>R{c.round}</small>
              {c.text}
            </li>
          ))}
        </ol>
      ) : (
        <p>Waiting for the first public reveal.</p>
      )}
      {act && m.own && m.phase === "playing" && target.id !== r.viewer ? (
        <div key={target.id}>
          <PredictionForm m={m} target={target.id} act={act} busy={busy} />
          <Lifeline
            m={m}
            pool={r.pool}
            target={target.id}
            act={act}
            busy={busy}
          />
        </div>
      ) : (
        <CandidatePool cards={m.cards} />
      )}
    </section>
  );
}
export function Results({ r }: { r: RoomView }) {
  const m = r.match!,
    result = m.result!,
    winner = r.seats.find((p) => p.id === result.winner);
  return (
    <section className="paper">
      <p className="kicker">Final standings</p>
      <h2>
        {winner ? (
          <>
            <SeatName seat={winner} /> wins
          </>
        ) : (
          "No eligible winner"
        )}
      </h2>
      {r.mode === "practice" && (
        <p>
          {winner
            ? creditText(r.size * 475) + " Practice IQ Credits awarded."
            : "All reserved entries returned."}
        </p>
      )}
      <ol className="standings">
        {result.standings.map((s) => (
          <li key={s.id}>
            <b>{s.place}</b>
            <div>
              <strong>
                <SeatName seat={r.seats.find((p) => p.id === s.id)} />
              </strong>
              <small>
                {m.cards.find((c) => c.id === result.assignments[s.id])?.name} ·{" "}
                {s.eligible ? s.correct + " correct" : "Ineligible"}
              </small>
            </div>
            <strong>{s.score} pts</strong>
          </li>
        ))}
      </ol>
      <ArchiveNotes room={r} />
      {m.own && (
        <details>
          <summary>Your prediction history</summary>
          {m.own.revisions.map((p, i) => (
            <p key={i}>
              R{p.round} · {r.seats.find((s) => s.id === p.target)?.name} ·{" "}
              {m.cards.find((c) => c.id === p.card)?.name} · {p.confidence}% ·{" "}
              {p.locked ? "Locked" : "Saved"}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
export function HumanRoom({ code }: { code: string }) {
  const { room: r, error, busy, act } = useRoom(code),
    router = useRouter(),
    [name, setName] = useState(""),
    [leaving, setLeaving] = useState(false),
    [copied, setCopied] = useState(false),
    [manualInvite, setManualInvite] = useState(""),
    [markets, setMarkets] = useState(false);
  const m = r?.match,
    playing = !!(
      r?.viewer &&
      m &&
      m.phase === "playing" &&
      !r.seats.find((p) => p.id === r.viewer)?.forfeited
    );
  useRoomNavigationPhase(
    code,
    playing
      ? (("round_" + m!.round) as "round_1")
      : r?.status === "results"
        ? "results"
        : "lobby",
    !!r || !!error,
  );
  if (!r)
    return (
      <main className="studio">
        <p role="status">{error || "Opening room…"}</p>
        <Link href="/play">Practice lobby</Link>
      </main>
    );
  const seat = r.seats.find((p) => p.id === r.viewer),
    host = seat?.id === r.host;
  const leave = async () => {
    if (await act({ type: "leave" })) router.push("/play");
  };
  return (
    <main className={"studio " + (playing ? "active-table" : "")}>
      <div className="match-heading">
        <div>
          <p className="kicker">Football {r.pool} · Practice</p>
          <h1>
            {r.status === "lobby"
              ? "The waiting room"
              : !m
                ? "Practice room"
                : m.result
                  ? "Match results"
                  : m.phase === "opening"
                    ? "Market opening"
                    : m.phase === "verifying"
                      ? "Verifying close"
                      : ROUND_NAMES[m.round - 1]}
          </h1>
        </div>
        {playing && (
          <div className="round-clock">
            <small>Round {m!.round} / 5</small>
            <Clock end={m!.roundEnd} now={r.now} />
          </div>
        )}
      </div>
      {error && (
        <p className="feedback" role="alert">
          {error}
        </p>
      )}
      {busy && (
        <span role="status" className="fine">
          Sending…
        </span>
      )}
      {!seat ? (
        <section className="paper">
          <h2>Room {code}</h2>
          <p>
            {r.seats.length} of {r.size} seats filled.
          </p>
          {r.status === "lobby" && r.seats.length < r.size ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act({ type: "join", name: name || "Guest" });
              }}
            >
              <label>
                Your name
                <input
                  maxLength={30}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy}>
                Join room
              </button>
            </form>
          ) : (
            <Link href="/play">Start a new match</Link>
          )}
        </section>
      ) : r.status === "lobby" ? (
        <div className="entry-grid">
          <section className="paper">
            <p className="kicker">Room {code}</p>
            <h2>Players</h2>
            <ul className="roster">
              {r.seats.map((p) => (
                <li key={p.id}>
                  <b>
                    <SeatName seat={p} />
                    {p.id === seat.id ? " · You" : ""}
                  </b>
                  <span>
                    {p.agent ? "Practice agent · " : ""}
                    {p.ready ? "Ready" : "Waiting"}
                  </span>
                </li>
              ))}
            </ul>
            <button
              className="linebtn"
              disabled={busy}
              onClick={() => act({ type: "ready", ready: !seat.ready })}
            >
              {seat.ready ? "Mark not ready" : "Ready up"}
            </button>
            {host && (
              <div className="actions">
                {r.seats.length < r.size && (
                  <button
                    className="linebtn"
                    disabled={busy}
                    onClick={() => act({ type: "bot" })}
                  >
                    Add practice agent
                  </button>
                )}
                <button
                  className="primary"
                  disabled={
                    busy ||
                    r.seats.length !== r.size ||
                    r.seats.some((p) => !p.ready)
                  }
                  onClick={() => act({ type: "start", markets })}
                >
                  Start match
                </button>
              </div>
            )}
            {host &&
              r.size >= 3 &&
              r.seats.length === r.size &&
              r.seats.every((s) => !s.agent) && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={markets}
                    onChange={(e) => setMarkets(e.target.checked)}
                  />
                  Request a devnet winner market
                </label>
              )}
          </section>
          <section className="paper">
            <h2>Invite a friend</h2>
            <p>
              Open the invitation on another device connected to this server.
            </p>
            <code className="invite-code">{code}</code>
            <button
              className="linebtn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.href);
                  setCopied(true);
                  setManualInvite("");
                } catch {
                  setCopied(false);
                  setManualInvite(location.href);
                }
              }}
            >
              {copied ? "Link copied" : "Copy invitation link"}
            </button>
            {manualInvite && (
              <label>
                Invitation link
                <input
                  readOnly
                  value={manualInvite}
                  onFocus={(e) => e.currentTarget.select()}
                />
              </label>
            )}
            <p className="fine">
              {r.size * 5} identities · {r.size * 5} IQ pool
            </p>
          </section>
        </div>
      ) : !m ? (
        <section className="paper">
          <p role="status">{r.marketStatus || "Preparing the match…"}</p>
          {host && r.status === "preparing" && (
            <button
              className="linebtn"
              disabled={busy}
              onClick={() => act({ type: "cancel-preparation" })}
            >
              Cancel pending request
            </button>
          )}
        </section>
      ) : m.result ? (
        <>
          <Results r={r} />
          {host &&
            (!m.result.mapping.length ||
              ["CLAIMABLE", "CANCELLED"].includes(r.marketStatus ?? "")) && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => act({ type: "rematch" })}
              >
                Rematch
              </button>
            )}{" "}
          <Link href="/play">New practice room</Link>
        </>
      ) : !playing ? (
        <section className="paper">
          <h2>
            {seat.forfeited
              ? "You forfeited this match"
              : m.phase === "verifying"
                ? "Checking the onchain deadline"
                : "Waiting for Round 1"}
          </h2>
          <Link href="/play">Back to Play</Link>
        </section>
      ) : (
        <div className="match-grid">
          <div>
            {m.own && (
              <ClueChoice
                key={m.id + "/" + m.round}
                match={m}
                act={act}
                busy={busy}
                now={r.now}
              />
            )}
            <Dossier r={r} act={act} busy={busy} />
          </div>
          <aside>
            {m.own && <Identity card={m.own.identity} />}
            <details className="paper">
              <summary>Opponent cards</summary>
              <Identity hidden />
            </details>
          </aside>
        </div>
      )}
      {seat && r.status !== "results" && (
        <div className="leave">
          {leaving ? (
            <>
              <p>
                {playing
                  ? "Leaving now forfeits this match."
                  : "Leave this room?"}
              </p>
              <button className="linebtn" disabled={busy} onClick={leave}>
                Confirm leave
              </button>
              <button className="linebtn" onClick={() => setLeaving(false)}>
                Stay
              </button>
            </>
          ) : (
            <button className="linebtn" onClick={() => setLeaving(true)}>
              Leave game
            </button>
          )}
        </div>
      )}
    </main>
  );
}

import type { RoomView } from "../types";

export function ArchiveNotes({ room }: { room: RoomView }) {
  const match = room.match;
  if (!match?.result || !match.archiveNotes?.length) return null;
  return (
    <section aria-label="Post-match football notes">
      <p className="kicker">After the reveal</p>
      <h3>Inside the revealed cards</h3>
      <p>
        This archive omits earlier-edition calendar clues. These football notes
        were added after the match.
      </p>
      <ul>
        {match.archiveNotes.map(({ target, card, text }) => (
          <li key={target}>
            <strong>
              {room.seats.find((s) => s.id === target)?.name} ·{" "}
              {match.cards.find((c) => c.id === card)?.name}
            </strong>
            {" — "}
            {text}.
          </li>
        ))}
      </ul>
    </section>
  );
}

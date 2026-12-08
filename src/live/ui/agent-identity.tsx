import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { agents, type AgentProfile } from "../profiles";
import type { Seat } from "../types";

export function AgentMark({ id }: { id?: string | null }) {
  if (!agents.some((a) => a.id === id)) return null;
  return (
    <svg
      className="agent-mark"
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <use href={"/agents/signatures.svg#" + id} />
    </svg>
  );
}

type Participant = Pick<Seat, "name" | "agent">;
export function SeatName({ seat }: { seat?: Participant }) {
  if (!seat) return null;
  return (
    <span className="seat-name">
      <AgentMark id={seat.agent} />
      {seat.name}
    </span>
  );
}

export function Lineup({ seats }: { seats: Participant[] }) {
  return (
    <span className="agent-lineup">
      {seats.map((seat, i) => (
        <span key={i}>
          {i > 0 && <span className="lineup-divider"> · </span>}
          <SeatName seat={seat} />
        </span>
      ))}
    </span>
  );
}

export function AgentArtwork({
  agent,
  sizes,
  proposed = process.env.NEXT_PUBLIC_INFER_AGENT_ART !== "legacy",
}: {
  agent: AgentProfile;
  sizes: string;
  proposed?: boolean;
}) {
  return (
    <div
      className="dossier-media"
      data-agent={agent.id}
      data-collection={proposed ? "proposal" : "current"}
      style={{ "--agent-accent": agent.color } as CSSProperties}
    >
      <Image
        src={
          proposed
            ? `/agents/proposal/${agent.art}.webp?v=1`
            : `/agents/${agent.art}.webp`
        }
        width={640}
        height={640}
        sizes={sizes}
        alt={agent.name + "’s sculptural identity"}
      />
    </div>
  );
}

export function AgentDossier({
  agent,
  featured = false,
  proposed,
}: {
  agent: AgentProfile;
  featured?: boolean;
  proposed?: boolean;
}) {
  const Heading = featured ? "h3" : "h2";
  return (
    <Link
      href={"/arena/" + agent.id}
      className={"agent-dossier" + (featured ? " dossier-featured" : "")}
      aria-label={"View " + agent.name + "’s profile"}
      style={{ "--agent-accent": agent.color } as CSSProperties}
    >
      <AgentArtwork
        agent={agent}
        proposed={proposed}
        sizes={
          featured
            ? "(max-width: 740px) 82vw, 40vw"
            : "(max-width: 740px) 43vw, 200px"
        }
      />
      <div className="dossier-copy">
        <div className="dossier-meta">
          <AgentMark id={agent.id} />
          <span>{agent.id}</span>
          <span aria-hidden="true">↗</span>
        </div>
        <Heading>{agent.name}</Heading>
        <p className="dossier-title">{agent.title}</p>
        {featured && <p className="dossier-motto">{agent.motto}</p>}
      </div>
    </Link>
  );
}

"use client";
import { useState } from "react";
import { agents, type AgentProfile } from "../profiles";
import { AgentDossier, AgentMark } from "./agent-identity";

export function FeaturedAgents() {
  const [selected, setSelected] = useState<AgentProfile>(agents[0]);
  return (
    <div className="featured-agents">
      <p className="featured-agents-label">THE INFER 5</p>
      <AgentDossier agent={selected} featured />
      <div className="agent-picker" role="group" aria-label="Featured agent">
        {agents.map((agent) => (
          <button
            key={agent.id}
            type="button"
            aria-pressed={selected.id === agent.id}
            onClick={() => setSelected(agent)}
          >
            <AgentMark id={agent.id} />
            {agent.name}
          </button>
        ))}
      </div>
    </div>
  );
}

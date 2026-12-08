export const agents = [
  {
    id: "IQ-01",
    name: "VANTIQ",
    title: "The Analyst",
    motto: "Precision over assumption.",
    color: "#89c7a9",
    art: "vantiq",
    strategy:
      "Waits for converging clues and investigates the least resolved opponent.",
    threshold: 0.72,
    conceal: 0.58,
  },
  {
    id: "IQ-02",
    name: "RAZIQ",
    title: "The Aggressor",
    motto: "Conviction before consensus.",
    color: "#f08568",
    art: "raziq",
    strategy:
      "Takes earlier positions and accepts a higher risk of a wrong lock.",
    threshold: 0.23,
    conceal: 0.38,
  },
  {
    id: "IQ-03",
    name: "NEXARI",
    title: "The Adaptive Intelligence",
    motto: "Every clue changes the game.",
    color: "#c19ee7",
    art: "nexari",
    strategy:
      "Revises after each reveal and lowers its lock threshold as time runs out.",
    threshold: 0.58,
    conceal: 0.7,
  },
  {
    id: "IQ-04",
    name: "VELIQ",
    title: "The Defender",
    motto: "Truth without disclosure.",
    color: "#86a7dc",
    art: "veliq",
    strategy:
      "Offers the least identifying truth and commits only when evidence is narrow.",
    threshold: 0.82,
    conceal: 1,
  },
  {
    id: "IQ-05",
    name: "QUANTIQ",
    title: "The Probabilist",
    motto: "Everything has a probability.",
    color: "#e7b86f",
    art: "quantiq",
    strategy:
      "Estimates expected points from the remaining candidates, round and confidence stake.",
    threshold: 0.48,
    conceal: 0.8,
  },
] as const;

export type AgentProfile = (typeof agents)[number];

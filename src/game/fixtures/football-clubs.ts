import type { GameCard } from "../domain/types.ts";

/**
 * PROTOTYPE TEST CONTENT ONLY.
 * This fixture intentionally contains no clue data and can be replaced by a
 * repository-backed card source without changing the match engine.
 */
export const FOOTBALL_CLUB_CARDS = [
  {
    id: "fc_barcelona",
    category: "football",
    pool: "clubs",
    name: "Barcelona",
  },
  {
    id: "fc_real_madrid",
    category: "football",
    pool: "clubs",
    name: "Real Madrid",
  },
  {
    id: "fc_arsenal",
    category: "football",
    pool: "clubs",
    name: "Arsenal",
  },
  {
    id: "fc_liverpool",
    category: "football",
    pool: "clubs",
    name: "Liverpool",
  },
  {
    id: "fc_manchester_city",
    category: "football",
    pool: "clubs",
    name: "Manchester City",
  },
  {
    id: "fc_bayern_munich",
    category: "football",
    pool: "clubs",
    name: "Bayern Munich",
  },
  {
    id: "fc_paris_saint_germain",
    category: "football",
    pool: "clubs",
    name: "Paris Saint-Germain",
  },
  {
    id: "fc_inter_milan",
    category: "football",
    pool: "clubs",
    name: "Inter Milan",
  },
] as const satisfies readonly GameCard[];

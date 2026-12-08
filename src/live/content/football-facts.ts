import type { Card } from "../types.ts";

// The edition, sources and inclusion rules are recorded in docs/FOOTBALL_CLUES.md.
// Positive and negative honours use complete rolls through November 2026.
const honours = [
  [
    "European Cup",
    "Lifted the European Cup or Champions League",
    "Was still chasing a first European Cup after 2025/26",
    "Q8682 Q1543 Q1130849 Q15789 Q7156 Q81888 Q631 Q18656 Q9616 Q1422 Q131499 Q483020 Q128446 Q41420 Q51974 Q132885 Q18711 Q11938 Q50602",
  ],
  [
    "UEFA Cup",
    "Won the UEFA Cup or Europa League",
    "Had no UEFA Cup or Europa League title through 2025/26",
    "Q10329 Q631 Q1130849 Q1422 Q8701 Q18741 Q8682 Q128446 Q9616 Q81888 Q18711 Q18656 Q11938 Q104761 Q2641 Q15789 Q32494 Q10333",
  ],
  [
    "finals",
    "Played a European Cup final that went to penalties",
    "",
    "Q1130849 Q2739 Q7156 Q11938 Q131499 Q132885 Q1422 Q81888 Q15789 Q10333 Q1543 Q18656 Q9616 Q8682 Q8701 Q483020 Q9617",
  ],
  [
    "knockouts",
    "Made the last 16 during Porto’s 2003/04 Champions League run",
    "",
    "Q4512 Q9616 Q128446 Q18656 Q10315 Q704 Q9617 Q15789 Q8682 Q1543 Q1422 Q180305",
  ],
  [
    "knockouts",
    "Reached the Champions League’s final eight in Lisbon in 2020",
    "",
    "Q15789 Q483020 Q704 Q7156 Q8701 Q50602",
  ],
  [
    "finals",
    "Reached three straight European Cup finals",
    "",
    "Q8682 Q81888 Q131499 Q15789 Q1543 Q1422",
  ],
  [
    "European campaigns",
    "Reached the last 16 in the inaugural league-phase Europa League",
    "",
    "Q18741 Q18656 Q8687 Q2609 Q704 Q81888 Q10315 Q2739",
  ],
  [
    "European campaigns",
    "Reached the last 16 in Sevilla’s 2014/15 Europa League title defence",
    "",
    "Q5794 Q81888 Q631 Q10329 Q2641 Q2052 Q2739",
  ],
] as const;
const milestones = [
  [
    "European appearances",
    "Played at least 100 Champions League matches",
    "Q11571 Q11584 Q615 Q43729 Q49704 Q17507 Q68060 Q45613 Q208104 Q17158 Q45901 Q483137 Q83456 Q43926 Q10520 Q41533",
  ],
  [
    "individual honours",
    "Won the men’s Ballon d’Or",
    "Q1835 Q531814 Q11571 Q615",
  ],
  [
    "goalscoring",
    "Finished a Premier League season as top scorer",
    "Q45901 Q45626 Q48892 Q11571 Q2339",
  ],
  [
    "World Cup",
    "Played in the Netherlands–Spain rematch at Brazil 2014",
    "Q2339 Q11584 Q17507 Q49704 Q208104 Q42731 Q43729",
  ],
  [
    "European Championship",
    "Appeared in the Spain–Italy EURO final in Kyiv",
    "Q11584 Q17507 Q208104 Q49704 Q43729 Q42731 Q68060 Q43926",
  ],
  ["captaincy", "Captained a side in the EURO 2012 final", "Q11584 Q68060"],
] as const;
const seniorLeagues: Record<string, string[]> = {
  "the Premier League": [
    "Arsenal F.C.",
    "Chelsea F.C.",
    "Everton F.C.",
    "Liverpool F.C.",
    "Manchester City F.C.",
    "Manchester United F.C.",
    "West Ham United F.C.",
  ],
  "La Liga": [
    "Atlético Madrid",
    "FC Barcelona",
    "Real Madrid Club de Fútbol",
    "Real Sociedad",
    "Villarreal CF",
  ],
  "Serie A": [
    "AC Milan",
    "Inter Milan",
    "Juventus FC",
    "Parma Calcio 1913",
    "SS Lazio",
  ],
  "Ligue 1": [
    "AS Cannes",
    "AS Monaco FC",
    "Olympique de Marseille",
    "Olympique Lyonnais",
    "Paris Saint-Germain FC",
    "Stade Rennais F.C.",
  ],
  "the Bundesliga": ["Bayer 04 Leverkusen", "FC Bayern Munich", "Hamburger SV"],
  "Major League Soccer": [
    "CF Montréal",
    "Chicago Fire FC",
    "D.C. United",
    "Inter Miami CF",
    "LA Galaxy",
    "New York City FC",
    "Orlando City SC",
    "Red Bull New York",
    "Seattle Sounders FC",
  ],
  "the Eredivisie": [
    "AFC Ajax",
    "Feyenoord Rotterdam",
    "PSV Eindhoven",
    "SC Heerenveen",
  ],
};
const nationalSides: Record<string, string> = {
  "France men's national association football team": "France",
  "Netherlands national association football team": "the Netherlands",
  "Sweden men's national football team": "Sweden",
  "Ivory Coast men's national football team": "Ivory Coast",
  "England men's national association football team": "England",
  "Czechia men's national football team": "Czechia",
  "Germany men's national association football team": "Germany",
  "Ghana men's national football team": "Ghana",
  "Spain men's national football team": "Spain",
  "Argentina national football team": "Argentina",
  "Portugal men's national football team": "Portugal",
  "Brazil men's national football team": "Brazil",
  "Italy men's national association football team": "Italy",
};
const seniorClubs = new Set(Object.values(seniorLeagues).flat());

export function footballFacts(card: Card) {
  const facts: Record<string, string[]> = {};
  const add = (field: string, clue: string) => (facts[field] ??= []).push(clue);
  if (card.pool === "clubs") {
    for (const [field, yes, no, ids] of honours) {
      const clue = ids.split(" ").includes(card.id) ? yes : no;
      if (clue) add(field, clue);
    }
    const europeanTitles = honours
      .slice(0, 2)
      .filter(([, , , ids]) => ids.split(" ").includes(card.id)).length;
    if (europeanTitles === 2)
      add("European honours", "Has won both the European Cup and the UEFA Cup");
    if (!europeanTitles)
      add(
        "European honours",
        "Held neither the European Cup nor the UEFA Cup through 2025/26",
      );
    const { country, league, ground, city } = card.facts;
    for (const name of league)
      add("domestic football", "Has competed in " + name);
    if (country.includes("Italy"))
      add("domestic football", "Has competed in Serie A");
    for (const name of ground) {
      if (!["Lezama Facilities", "Ibaigane Palace"].includes(name))
        add("ground", "Has used " + name);
    }
    if (["Q1543", "Q631", "Q2739", "Q2609"].includes(card.id))
      add(
        "ground history",
        "Shared a Serie A ground with a city rival in Milan or Rome",
      );
    if ((city ?? []).some((name) => ["Manchester", "Liverpool"].includes(name)))
      add("region", "Plays in the north-west of England");
    if (["Q9617", "Q9616", "Q18741"].includes(card.id))
      add("region", "Plays in London");
    if (["Q8687", "Q10315"].includes(card.id))
      add("region", "Plays in the Basque Country");
    if (country.includes("Spain") || country.includes("Portugal"))
      add("region", "Plays on the Iberian Peninsula");
    return facts;
  }

  const teams = card.facts.team || [];
  const leagues = Object.entries(seniorLeagues).filter(([, clubs]) =>
    clubs.some((club) => teams.includes(club)),
  );
  for (const [league] of leagues) add("league career", "Played in " + league);
  if (
    leagues.some(([name]) => name === "the Premier League") &&
    leagues.some(([name]) => name === "La Liga")
  )
    add("career path", "Played top-flight football in both England and Spain");
  if (
    leagues.some(([name]) => name === "Major League Soccer") ||
    teams.includes("Club Atlético River Plate")
  )
    add("career path", "Played club football on both sides of the Atlantic");
  for (const team of teams.filter((team) => seniorClubs.has(team)))
    add("club career", "Played for " + team);
  const sides = teams.map((team) => nationalSides[team]).filter(Boolean);
  for (const side of sides)
    add(
      "international career",
      "Played senior international football for " + side,
    );
  for (const [field, clue, ids] of milestones)
    if (ids.split(" ").includes(card.id)) add(field, clue);
  const roles = card.facts.position ?? [];
  if (roles.includes("goalkeeper")) add("role", "Played in goal");
  if (roles.some((p) => p === "defender" || p === "centre-back"))
    add("role", "Played in central defence");
  if (roles.some((p) => p.includes("midfielder")) || card.id === "Q531814")
    add("role", "Played in midfield");
  if (roles.includes("forward")) add("role", "Played up front");
  if (["Q10560", "Q113156", "Q11571", "Q10520"].includes(card.id))
    add("role", "Played in a wide attacking or midfield role");
  return facts;
}

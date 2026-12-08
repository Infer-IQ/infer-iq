import { writeFile, mkdir } from "node:fs/promises";

// Snapshot only structured, CC0 statements. Do not import Wikimedia images or article prose.
const titles = {
  players: [
    "Thierry Henry",
    "Dennis Bergkamp",
    "Patrick Vieira",
    "Robert Pires",
    "Freddie Ljungberg",
    "Robin van Persie",
    "Didier Drogba",
    "Frank Lampard",
    "John Terry",
    "Petr Čech",
    "Michael Ballack",
    "Michael Essien",
    "Steven Gerrard",
    "Xabi Alonso",
    "Fernando Torres",
    "Luis Suárez",
    "Javier Mascherano",
    "Cristiano Ronaldo",
    "Wayne Rooney",
    "Paul Scholes",
    "Rio Ferdinand",
    "David Beckham",
    "Ruud van Nistelrooy",
    "Lionel Messi",
    "Andrés Iniesta",
    "Xavi (footballer)",
    "Carles Puyol",
    "Sergio Busquets",
    "Gerard Piqué",
    "Zinedine Zidane",
    "Raúl (footballer)",
    "Iker Casillas",
    "Kaká",
    "Andrea Pirlo",
    "Gianluigi Buffon",
    "Alessandro Nesta",
  ],
  clubs: [
    "Arsenal F.C.",
    "Liverpool F.C.",
    "Chelsea F.C.",
    "Manchester United F.C.",
    "Manchester City F.C.",
    "Tottenham Hotspur F.C.",
    "Everton F.C.",
    "Aston Villa F.C.",
    "FC Barcelona",
    "Real Madrid CF",
    "Atlético Madrid",
    "Valencia CF",
    "Sevilla FC",
    "Athletic Bilbao",
    "Real Sociedad",
    "AC Milan",
    "Inter Milan",
    "Juventus FC",
    "AS Roma",
    "SS Lazio",
    "SSC Napoli",
    "ACF Fiorentina",
    "FC Bayern Munich",
    "Borussia Dortmund",
    "Bayer 04 Leverkusen",
    "VfB Stuttgart",
    "Hamburger SV",
    "FC Schalke 04",
    "Olympique Lyonnais",
    "Olympique de Marseille",
    "AS Monaco FC",
    "Paris Saint-Germain FC",
    "FC Porto",
    "S.L. Benfica",
    "AFC Ajax",
    "PSV Eindhoven",
  ],
};
const load = async (params) => {
  const url = new URL("https://www.wikidata.org/w/api.php");
  url.search = new URLSearchParams({
    action: "wbgetentities",
    format: "json",
    languages: "en",
    ...params,
  });
  const r = await fetch(url, {
    headers: {
      "User-Agent": "InferIQFootballResearch/1.0 (https://playinferiq.com)",
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw Error("Wikidata HTTP " + r.status);
  const data = await r.json();
  if (!data.entities) throw Error(data.error?.info || "Missing entities");
  return Object.values(data.entities);
};
const picked = (entity, property) =>
  (entity.claims[property] || [])
    .filter((x) => x.rank !== "deprecated")
    .map((x) => x.mainsnak.datavalue?.value)
    .filter(Boolean);
const all = [];
const references = new Set();
for (const [pool, names] of Object.entries(titles)) {
  for (let i = 0; i < names.length; i += 6) {
    for (const entity of await load({
      sites: "enwiki",
      titles: names.slice(i, i + 6).join("|"),
      redirects: "yes",
      props: "labels|info|claims",
    })) {
      if (!entity.claims) continue;
      const isPlayer = pool === "players";
      const date = picked(entity, isPlayer ? "P569" : "P571").find(
        (x) => x.precision >= 9,
      )?.time;
      if (!date) continue;
      const fields = isPlayer
        ? { citizenship: "P27", position: "P413", team: "P54" }
        : { country: "P17", ground: "P115", league: "P118", city: "P159" };
      const facts = {};
      for (const [key, prop] of Object.entries(fields)) {
        const values = picked(entity, prop)
          .map((x) => x.id)
          .filter(Boolean);
        facts[key] = [...new Set(values)];
        for (const id of facts[key]) references.add(id);
      }
      all.push({
        pool,
        id: entity.id,
        name: entity.labels.en.value,
        revision: entity.lastrevid,
        date: date.slice(1, 11),
        precision: picked(entity, isPlayer ? "P569" : "P571")[0]?.precision,
        ...facts,
      });
    }
  }
}
const ids = [...references],
  labels = new Map();
for (let i = 0; i < ids.length; i += 45) {
  for (const item of await load({
    ids: ids.slice(i, i + 45).join("|"),
    props: "labels",
  }))
    labels.set(item.id, item.labels?.en?.value);
}
const clean = (list) =>
  [
    ...new Set(
      (list || [])
        .map((id) => labels.get(id))
        .filter((x) => x && !/^Q\d+$/.test(x)),
    ),
  ].sort();
const cards = all.map(
  ({ pool, id, name, date, revision, precision, ...rest }) => ({
    id,
    name,
    pool,
    source:
      "https://www.wikidata.org/wiki/Special:EntityData/" +
      id +
      ".json?revision=" +
      revision,
    year: Number(date.slice(0, 4)),
    month: precision >= 10 ? Number(date.slice(5, 7)) : 0,
    facts: Object.fromEntries(
      Object.entries(rest).map(([key, list]) => [key, clean(list)]),
    ),
  }),
);
for (const pool of Object.keys(titles))
  if (cards.filter((c) => c.pool === pool).length < 25)
    throw Error("Insufficient " + pool);
await mkdir("src/live/content", { recursive: true });
await writeFile(
  "src/live/content/football.json",
  JSON.stringify(cards, null, 2) + "\n",
);
console.log(
  Object.fromEntries(
    Object.keys(titles).map((pool) => [
      pool,
      cards.filter((c) => c.pool === pool).length,
    ]),
  ),
);

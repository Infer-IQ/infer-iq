import type { FootballClubCard } from "../domain/types.ts";

/**
 * CURATED PROTOTYPE CONTENT — FORMAL PRODUCTION VERIFICATION REQUIRED.
 *
 * Milestone 2 deliberately uses conservative, stable historical facts only.
 * The structured fields are the sole source of truth used by the clue engine;
 * no runtime AI or free-form fact generation is involved.
 */
export const FOOTBALL_CLUB_CARDS = [
  {
    id: "fc_arsenal",
    category: "football",
    pool: "clubs",
    name: "Arsenal",
    facts: {
      country: "England", league: "Premier League", city: "London", foundedYear: 1886,
      traditionalColors: ["red", "white"], traditionalHomePattern: "contrast_sleeves",
      stadiumCapacity: 60_704,
      geography: { nationalCapital: true, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 0, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: false, continentalTrebleWinner: false,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: true, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_liverpool",
    category: "football", pool: "clubs", name: "Liverpool",
    facts: {
      country: "England", league: "Premier League", city: "Liverpool", foundedYear: 1892,
      traditionalColors: ["red"], traditionalHomePattern: "solid", stadiumCapacity: 61_276,
      geography: { nationalCapital: false, coastalOrMajorPort: true },
      honors: {
        europeanCupTitles: 6, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: true, continentalTrebleWinner: false,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: true,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_manchester_city",
    category: "football", pool: "clubs", name: "Manchester City",
    facts: {
      country: "England", league: "Premier League", city: "Manchester", foundedYear: 1880,
      traditionalColors: ["blue", "white"], traditionalHomePattern: "solid",
      stadiumCapacity: 53_400,
      geography: { nationalCapital: false, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 1, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: false, continentalTrebleWinner: true,
        allEuropeanCupTitlesInChampionsLeagueEra: true,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_barcelona",
    category: "football", pool: "clubs", name: "Barcelona",
    facts: {
      country: "Spain", league: "La Liga", city: "Barcelona", foundedYear: 1899,
      traditionalColors: ["blue", "red"], traditionalHomePattern: "striped",
      stadiumCapacity: 99_354,
      geography: { nationalCapital: false, coastalOrMajorPort: true },
      honors: {
        europeanCupTitles: 5, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: false, continentalTrebleWinner: true,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: true,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_real_madrid",
    category: "football", pool: "clubs", name: "Real Madrid",
    facts: {
      country: "Spain", league: "La Liga", city: "Madrid", foundedYear: 1902,
      traditionalColors: ["white"], traditionalHomePattern: "solid", stadiumCapacity: 83_186,
      geography: { nationalCapital: true, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 15, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: true, continentalTrebleWinner: false,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: true,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_atletico_madrid",
    category: "football", pool: "clubs", name: "Atlético Madrid",
    facts: {
      country: "Spain", league: "La Liga", city: "Madrid", foundedYear: 1903,
      traditionalColors: ["red", "white", "blue"], traditionalHomePattern: "striped",
      stadiumCapacity: 70_460,
      geography: { nationalCapital: true, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 0, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: true, continentalTrebleWinner: false,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: true,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_inter_milan",
    category: "football", pool: "clubs", name: "Inter Milan",
    facts: {
      country: "Italy", league: "Serie A", city: "Milan", foundedYear: 1908,
      traditionalColors: ["blue", "black"], traditionalHomePattern: "striped",
      stadiumCapacity: 75_817,
      geography: { nationalCapital: false, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 3, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: true, continentalTrebleWinner: true,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: true,
        sharesStadiumWithAnotherClub: true,
      },
    },
  },
  {
    id: "fc_ac_milan",
    category: "football", pool: "clubs", name: "AC Milan",
    facts: {
      country: "Italy", league: "Serie A", city: "Milan", foundedYear: 1899,
      traditionalColors: ["red", "black"], traditionalHomePattern: "striped",
      stadiumCapacity: 75_817,
      geography: { nationalCapital: false, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 7, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: false, continentalTrebleWinner: false,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: true,
        sharesStadiumWithAnotherClub: true,
      },
    },
  },
  {
    id: "fc_juventus",
    category: "football", pool: "clubs", name: "Juventus",
    facts: {
      country: "Italy", league: "Serie A", city: "Turin", foundedYear: 1897,
      traditionalColors: ["black", "white"], traditionalHomePattern: "striped",
      stadiumCapacity: 41_507,
      geography: { nationalCapital: false, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 2, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: true, continentalTrebleWinner: false,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_bayern_munich",
    category: "football", pool: "clubs", name: "Bayern Munich",
    facts: {
      country: "Germany", league: "Bundesliga", city: "Munich", foundedYear: 1900,
      traditionalColors: ["red", "white"], traditionalHomePattern: "solid",
      stadiumCapacity: 75_024,
      geography: { nationalCapital: false, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 6, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: true, continentalTrebleWinner: true,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_borussia_dortmund",
    category: "football", pool: "clubs", name: "Borussia Dortmund",
    facts: {
      country: "Germany", league: "Bundesliga", city: "Dortmund", foundedYear: 1909,
      traditionalColors: ["yellow", "black"], traditionalHomePattern: "mixed",
      stadiumCapacity: 81_365,
      geography: { nationalCapital: false, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 1, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: false, continentalTrebleWinner: false,
        allEuropeanCupTitlesInChampionsLeagueEra: true,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_bayer_leverkusen",
    category: "football", pool: "clubs", name: "Bayer Leverkusen",
    facts: {
      country: "Germany", league: "Bundesliga", city: "Leverkusen", foundedYear: 1904,
      traditionalColors: ["red", "black"], traditionalHomePattern: "mixed",
      stadiumCapacity: 30_210,
      geography: { nationalCapital: false, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 0, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: true, continentalTrebleWinner: false,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: true, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_psg",
    category: "football", pool: "clubs", name: "Paris Saint-Germain",
    facts: {
      country: "France", league: "Ligue 1", city: "Paris", foundedYear: 1970,
      traditionalColors: ["blue", "red", "white"], traditionalHomePattern: "central_stripe",
      stadiumCapacity: 47_929,
      geography: { nationalCapital: true, coastalOrMajorPort: false },
      honors: {
        europeanCupTitles: 2, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: false, continentalTrebleWinner: true,
        allEuropeanCupTitlesInChampionsLeagueEra: true,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: false,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_marseille",
    category: "football", pool: "clubs", name: "Marseille",
    facts: {
      country: "France", league: "Ligue 1", city: "Marseille", foundedYear: 1899,
      traditionalColors: ["white", "blue"], traditionalHomePattern: "solid",
      stadiumCapacity: 67_394,
      geography: { nationalCapital: false, coastalOrMajorPort: true },
      honors: {
        europeanCupTitles: 1, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: false, continentalTrebleWinner: false,
        allEuropeanCupTitlesInChampionsLeagueEra: true,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: true,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
  {
    id: "fc_monaco",
    category: "football", pool: "clubs", name: "Monaco",
    facts: {
      country: "France", league: "Ligue 1", city: "Monaco", foundedYear: 1924,
      traditionalColors: ["red", "white"], traditionalHomePattern: "diagonal",
      stadiumCapacity: 18_523,
      geography: { nationalCapital: false, coastalOrMajorPort: true },
      honors: {
        europeanCupTitles: 0, reachedEuropeanCupFinal: true,
        uefaCupOrEuropaWinner: false, continentalTrebleWinner: false,
        allEuropeanCupTitlesInChampionsLeagueEra: false,
      },
      identity: {
        workerOrCompanyOrigins: false, commonNameMatchesHomePlace: true,
        sharesCityWithAnotherClub: false,
        sharesStadiumWithAnotherClub: false,
      },
    },
  },
] as const satisfies readonly FootballClubCard[];

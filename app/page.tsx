"use client";

import Image from "next/image";
import Link from "next/link";
import { FeaturedAgents } from "@/src/live/ui/featured-agents";
import { SeatName } from "@/src/live/ui/agent-identity";
import { agents } from "@/src/live/profiles";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

type CategoryId = "mix" | "football" | "music" | "movies";
type WorldCategoryId = Exclude<CategoryId, "mix">;

type Category = {
  id: CategoryId;
  label: string;
  index: string;
  descriptor: string;
  clues: string[];
  confidence: string;
  confidenceNote: string;
  pool: string[];
  signal: string;
};

type HeroCategory = {
  id: WorldCategoryId;
  label: string;
  index: string;
  art: string;
  clues: string[];
  prediction: string;
  confidence: string;
};

type Phase = {
  number: string;
  title: string;
  description: string;
  visualLabel: string;
  visualDetail: string;
};

const footballClues = ["Reached three straight European Cup finals", "Won the UEFA Cup or Europa League", "Has competed in Serie A"];
const musicClues = ["Features on Wizkid’s “Essence”", "Co-wrote “Lift Me Up”", "Won a Grammy for “Wait for U”"];
const movieClues = ["Adapted from Margot Lee Shetterly’s book", "Follows NASA’s Mercury program", "Oscar-nominated adapted screenplay"];
const archiveRound = [
  { agent: "IQ-01", clue: "Lifted the European Cup or Champions League" },
  { agent: "IQ-04", clue: "Won the UEFA Cup or Europa League" },
  { agent: "IQ-03", clue: "Made the last 16 during Porto’s 2003/04 Champions League run" },
].map(({ agent, clue }) => ({ agent: agents.find((a) => a.id === agent)!, clue }));

const categories: Category[] = [
  {
    id: "mix",
    label: "Culture Mix",
    index: "00",
    descriptor: "A shared signal, still unresolved.",
    clues: [footballClues[0], musicClues[0], movieClues[0]],
    confidence: "??? — 50%",
    confidenceNote: "Evidence gathering",
    pool: ["Football", "Music", "Movies"],
    signal: "Three worlds / one mystery",
  },
  {
    id: "football",
    label: "Football",
    index: "01",
    descriptor: "The archive narrows around the game.",
    clues: footballClues,
    confidence: "??? — 50%",
    confidenceNote: "Pattern forming",
    pool: ["Football Clubs", "Football Players"],
    signal: "Archive / silver / formation",
  },
  {
    id: "music",
    label: "Music",
    index: "02",
    descriptor: "A rhythm appears through the distortion.",
    clues: musicClues,
    confidence: "??? — 75%",
    confidenceNote: "Signal sharpened",
    pool: ["Artists", "Albums", "Songs"],
    signal: "Pulse / frequency / stage light",
  },
  {
    id: "movies",
    label: "Movies",
    index: "03",
    descriptor: "The frame has almost given it away.",
    clues: movieClues,
    confidence: "LOCKED",
    confidenceNote: "Decision committed",
    pool: ["Films", "Actors", "Characters"],
    signal: "Frame / grain / final cut",
  },
];

const heroCategories: HeroCategory[] = [
  {
    id: "music",
    label: "Music",
    index: "02",
    art: "/hero/music-card.webp",
    clues: musicClues,
    prediction: "???",
    confidence: "75% SURE",
  },
  {
    id: "football",
    label: "Football",
    index: "01",
    art: "/hero/football-card.webp",
    clues: footballClues,
    prediction: "???",
    confidence: "50% SURE",
  },
  {
    id: "movies",
    label: "Movies",
    index: "03",
    art: "/hero/movies-card.webp",
    clues: movieClues,
    prediction: "???",
    confidence: "75% SURE",
  },
];

const phases: Phase[] = [
  {
    number: "01",
    title: "First Reveal",
    description: "Choose one truthful clue. Control what the room learns about you.",
    visualLabel: "SELECT ONE",
    visualDetail: "A truth, deliberately chosen",
  },
  {
    number: "02",
    title: "Second Reveal",
    description: "The field narrows. Your confidence starts to matter.",
    visualLabel: "THE FIELD NARROWS",
    visualDetail: "More information, more pressure",
  },
  {
    number: "03",
    title: "Deduction",
    description: "Investigate privately. Eliminate possibilities. Look deeper.",
    visualLabel: "ONE TOOL",
    visualDetail: "Private evidence changes the read",
  },
  {
    number: "04",
    title: "Final Reveal",
    description: "The strongest public clues arrive. Decide whether you know enough.",
    visualLabel: "FINAL SIGNAL",
    visualDetail: "The picture comes into focus",
  },
  {
    number: "05",
    title: "Lock In",
    description: "Commit your remaining predictions. No more changes.",
    visualLabel: "COMMITTED",
    visualDetail: "Certainty becomes a decision",
  },
];

const worldCategories = categories.filter(
  (category): category is Category & { id: WorldCategoryId } => category.id !== "mix",
);

function ArrowIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      viewBox="0 0 18 18"
    >
      <path d="M3 9h11M10 4l5 5-5 5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function Mark() {
  return (
    <svg aria-hidden="true" fill="none" viewBox="0 0 30 30">
      <path d="M15 2.5 26.1 8.9v12.2L15 27.5 3.9 21.1V8.9L15 2.5Z" stroke="currentColor" strokeWidth="1.3" />
      <path d="M15 8.4v13.2M9.3 11.7l11.4 6.6M20.7 11.7 9.3 18.3" stroke="currentColor" strokeWidth="1" />
      <circle cx="15" cy="15" r="2.3" fill="currentColor" />
    </svg>
  );
}

function HeroWorld({ activeId }: { activeId: WorldCategoryId | null }) {
  return (
    <div className="hero-world" aria-hidden="true">
      <div className="hero-world__base" />
      <div className="hero-world__lightwash" />
      {heroCategories.map((category) => (
        <div
          className={`hero-world__layer hero-world__layer--${category.id}`}
          data-state={activeId === category.id ? "active" : activeId === null ? "mix" : "hidden"}
          key={category.id}
        >
          <span />
          <span />
          <span />
          <span />
        </div>
      ))}
      <div className="hero-world__vignette" />
      <div className="hero-world__grain" />
    </div>
  );
}

function CardBackMotif({ id }: { id: WorldCategoryId }) {
  return (
    <div className={`card-motif card-motif--${id}`} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}

function HeroGameplay({ activeId }: { activeId: WorldCategoryId | null }) {
  return (
    <div className="hero-gameplay">
      {heroCategories.map((category) => {
        const isActive = activeId === category.id;

        return (
          <div
            aria-hidden={!isActive}
            className="hero-gameplay__panel"
            data-state={isActive ? "active" : "hidden"}
            id={`hero-gameplay-${category.id}`}
            key={category.id}
          >
            <div className="hero-clues">
              <span className="hero-clues__label">Clue signal / {category.index}</span>
              <ul>
                {category.clues.map((clue) => (
                  <li key={clue}><i />{clue}</li>
                ))}
              </ul>
            </div>
            <div className="hero-prediction">
              <span>Prediction</span>
              <strong>{category.prediction}</strong>
              <em>· {category.confidence}</em>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function fluidOffset(value: number) {
  if (value === 0) {
    return "0px";
  }

  const absolute = Math.abs(value);
  const minimum = Math.round(absolute * 0.42);
  const fluid = (absolute / 14.4).toFixed(2);
  const responsiveValue = `clamp(${minimum}px, ${fluid}vw, ${absolute}px)`;

  return value < 0 ? `calc(0px - ${responsiveValue})` : responsiveValue;
}

function HeroExperience() {
  const [selectedId, setSelectedId] = useState<WorldCategoryId | null>(null);
  const [previewId, setPreviewId] = useState<WorldCategoryId | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverCandidateRef = useRef<WorldCategoryId | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeId = previewId ?? selectedId;
  const activeCard = heroCategories.find((category) => category.id === activeId) ?? null;

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  const clearHoverTimer = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const previewCardWithIntent = (
    id: WorldCategoryId,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    if (event.pointerType !== "mouse" || hoverCandidateRef.current === id) {
      return;
    }

    hoverCandidateRef.current = id;
    clearHoverTimer();
    hoverTimerRef.current = setTimeout(() => {
      setPreviewId(id);
      hoverTimerRef.current = null;
    }, 150);
  };

  const clearPreview = () => {
    clearHoverTimer();
    hoverCandidateRef.current = null;
    setPreviewId(null);
  };

  const selectCard = (id: WorldCategoryId) => {
    clearPreview();
    setSelectedId((current) => current === id ? null : id);
  };

  const handleCardKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex = index;

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectCard(heroCategories[index].id);
      return;
    }

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % heroCategories.length;
    }

    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + heroCategories.length) % heroCategories.length;
    }

    if (event.key === "Home") {
      nextIndex = 0;
    }

    if (event.key === "End") {
      nextIndex = heroCategories.length - 1;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      clearPreview();
      setSelectedId(null);
      return;
    }

    if (nextIndex === index) {
      return;
    }

    event.preventDefault();
    const nextCard = heroCategories[nextIndex];
    setPreviewId(nextCard.id);
    cardRefs.current[nextIndex]?.focus();
  };

  const getCardStyle = (index: number) => {
    const center = index - (heroCategories.length - 1) / 2;
    const x = center * 168;
    const y = Math.abs(center) * 24;
    const rotate = center * 9;
    const scale = center === 0 ? 1.04 : 0.965;
    const zIndex = center === 0 ? 12 : 10;

    return {
      "--deck-x": fluidOffset(x),
      "--deck-y": `${y}px`,
      "--deck-rotate": `${rotate}deg`,
      "--deck-card-scale": scale,
      "--deck-z": zIndex,
    } as CSSProperties;
  };

  return (
    <section className={`hero hero--${activeId ?? "mix"}`} id="play" aria-labelledby="hero-title">
      <div className="hero-shell">
        <HeroWorld activeId={activeId} />

        <div className="hero-stage">
          <div className="hero-deck-meta" aria-hidden="true">
            <span>Infer-IQ / Category deck</span>
            <span>{activeCard?.index ?? "00"} / 03</span>
          </div>

          <div
            aria-label="Choose a category card"
            className="hero-deck"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                clearPreview();
              }
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") {
                clearPreview();
              }
            }}
            role="group"
          >
            {heroCategories.map((category, index) => {
              const isActive = activeId === category.id;
              const isSelected = selectedId === category.id;

              return (
                <div
                  className="hero-card-slot"
                  data-state={isActive ? "active" : activeId ? "receded" : "stacked"}
                  key={category.id}
                  style={getCardStyle(index)}
                >
                  <button
                    aria-describedby={isActive ? `hero-gameplay-${category.id}` : undefined}
                    aria-label={`${category.label} card${isSelected ? ", selected" : ", select to reveal"}`}
                    aria-pressed={isSelected}
                    className={`hero-card hero-card--${category.id}`}
                    onClick={() => selectCard(category.id)}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(":focus-visible")) {
                        setPreviewId(category.id);
                      }
                    }}
                    onKeyDown={(event) => handleCardKeyDown(event, index)}
                    onPointerMove={(event) => previewCardWithIntent(category.id, event)}
                    ref={(element) => { cardRefs.current[index] = element; }}
                    type="button"
                  >
                    <span className="hero-card__flipper">
                      <span className="hero-card__face hero-card__back">
                        <span className="hero-card__edge" />
                        <span className="hero-card__topline">
                          <span>Infer-IQ</span>
                          <span>{category.index}</span>
                        </span>
                        <CardBackMotif id={category.id} />
                        <span className="hero-card__category">{category.label}</span>
                      </span>

                      <span className="hero-card__face hero-card__front">
                        <Image
                          alt=""
                          fill
                          loading="lazy"
                          sizes="(max-width: 740px) 148px, (max-width: 1100px) 22.5vw, 288px"
                          src={category.art}
                        />
                        <span className="hero-card__front-shade" />
                        <span className="hero-card__frontline">
                          <span>Infer-IQ / {category.index}</span>
                          <strong>{category.label}</strong>
                        </span>
                      </span>
                    </span>
                  </button>
                </div>
              );
            })}

            <HeroGameplay activeId={activeId} />
          </div>

          <div className="hero-message">
            <h1 id="hero-title">HOW SURE ARE YOU?</h1>
            <p>Read the clues. Control what you reveal. Lock your prediction before everyone else.</p>
          </div>

          <div className="hero-actions">
            <Link className="hero-cta hero-cta--primary" href="/play">
              <span>Play now</span><ArrowIcon />
            </Link>
            <Link className="hero-cta hero-cta--secondary" href="/arena">
              <span>Watch the arena</span><ArrowIcon />
            </Link>
          </div>
        </div>

        <span className="sr-only" aria-live="polite">
          {selectedId ? `${heroCategories.find((category) => category.id === selectedId)?.label} card selected.` : ""}
        </span>
      </div>
    </section>
  );
}

function PhaseVisual({ phaseIndex, phase }: { phaseIndex: number; phase: Phase }) {
  if (phaseIndex === 2) {
    return (
      <div className="phase-visual phase-visual--tools">
        <div className="phase-visual__topline">
          <span>{phase.visualLabel}</span>
          <span>03 / 05</span>
        </div>
        <div className="tool-list">
          <span>Private Investigation</span>
          <span>Elimination Scan</span>
          <span>Clue Deep Dive</span>
        </div>
        <p>{phase.visualDetail}</p>
      </div>
    );
  }

  return (
    <div className={`phase-visual phase-visual--${phaseIndex + 1}`}>
      <div className="phase-visual__topline">
        <span>{phase.visualLabel}</span>
        <span>{phase.number} / 05</span>
      </div>
      <div className="phase-signal">
        <span />
        <span />
        <span />
        <span />
      </div>
      <p>{phase.visualDetail}</p>
    </div>
  );
}

export default function Home() {
  const [activeWorld, setActiveWorld] = useState<WorldCategoryId>("football");
  const [activePhase, setActivePhase] = useState(0);
  const world = worldCategories.find((category) => category.id === activeWorld) ?? worldCategories[0];
  const worldCard = heroCategories.find((category) => category.id === activeWorld) ?? heroCategories[1];

  const handlePhaseKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex = index;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % phases.length;
    }

    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + phases.length) % phases.length;
    }

    if (event.key === "Home") {
      nextIndex = 0;
    }

    if (event.key === "End") {
      nextIndex = phases.length - 1;
    }

    if (nextIndex === index) {
      return;
    }

    event.preventDefault();
    setActivePhase(nextIndex);
    document.getElementById(`phase-tab-${nextIndex}`)?.focus();
  };

  return (
    <div className="site-shell">
      <main>
        <HeroExperience />

        <section className="metrics" aria-label="Infer-IQ product facts">
          <div className="section-frame metrics__inner">
            <p className="metrics__intro">Play football deduction with friends. Watch autonomous agents compete. Trade funded match outcomes on Solana devnet.</p>
            <dl>
              <div>
                <dt>2–5</dt>
                <dd>Arena seats</dd>
              </div>
              <div>
                <dt>5</dt>
                <dd>Match Phases</dd>
              </div>
              <div>
                <dt>3</dt>
                <dd>Deduction Tools</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="statement section-frame" aria-labelledby="statement-title">
          <p className="eyebrow"><span /> What a clue really says</p>
          <h2 id="statement-title">
            <span className="statement__line statement__line--one">Every clue</span>
            <span className="statement__line statement__line--two">reveals something.</span>
            <span className="statement__line statement__line--three">Every prediction reveals</span>
            <span className="statement__line statement__line--four">how you think.</span>
          </h2>
          <span className="statement__index">01 / 03</span>
        </section>

        <section className="how-it-works section-frame" id="how-it-works" aria-labelledby="how-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow"><span /> The match</p>
              <h2 id="how-title">Five phases.<br /><em>One read.</em></h2>
            </div>
            <p>Information changes. Your decision is when to act on it.</p>
          </div>

          <div className="phase-experience">
            <div className="phase-tabs" role="tablist" aria-label="Match phases">
              {phases.map((phase, index) => (
                <button
                  aria-controls={`phase-panel-${index}`}
                  aria-selected={activePhase === index}
                  className={activePhase === index ? "is-active" : ""}
                  id={`phase-tab-${index}`}
                  key={phase.number}
                  onClick={() => setActivePhase(index)}
                  onKeyDown={(event) => handlePhaseKeyDown(event, index)}
                  role="tab"
                  tabIndex={activePhase === index ? 0 : -1}
                  type="button"
                >
                  <span>{phase.number}</span>
                  <strong>{phase.title}</strong>
                  <i />
                </button>
              ))}
            </div>

            <div
              aria-labelledby={`phase-tab-${activePhase}`}
              className="phase-panel"
              id={`phase-panel-${activePhase}`}
              role="tabpanel"
            >
              <div className="phase-panel__copy">
                <span className="phase-panel__number">{phases[activePhase].number}</span>
                <h3>{phases[activePhase].title}</h3>
                <p>{phases[activePhase].description}</p>
                <button className="text-button" onClick={() => setActivePhase((activePhase + 1) % phases.length)} type="button">
                  See next phase <ArrowIcon />
                </button>
              </div>
              <PhaseVisual phase={phases[activePhase]} phaseIndex={activePhase} />
            </div>
          </div>
        </section>

        <section className={`worlds worlds--${world.id}`} aria-labelledby="worlds-title">
          <div className="section-frame">
            <div className="section-heading section-heading--worlds">
              <div>
                <p className="eyebrow"><span /> Choose your universe</p>
                <h2 id="worlds-title">What do you<br /><em>know best?</em></h2>
              </div>
              <p>The same deduction game. Different worlds of knowledge.</p>
            </div>

            <div className="worlds-layout">
              <div className="world-list" aria-label="Knowledge worlds">
                {worldCategories.map((category) => (
                  <button
                    aria-pressed={category.id === activeWorld}
                    className={category.id === activeWorld ? "is-active" : ""}
                    key={category.id}
                    onClick={() => setActiveWorld(category.id)}
                    type="button"
                  >
                    <span>{category.index}</span>
                    <strong>{category.label}</strong>
                    <ArrowIcon />
                  </button>
                ))}
              </div>

              <div className="world-inspector">
                <div className="world-inspector__topline">
                  <span>Card pool / {world.index}</span>
                  <span className="world-inspector__pulse"><i /> {world.id === "football" ? "Playable in practice" : "Category preview"}</span>
                </div>
                <div className="world-inspector__body">
                  <div className="world-inspector__portal" aria-hidden="true">
                    <div
                      className={`world-inspector__card world-inspector__card--${worldCard.id}`}
                      key={worldCard.id}
                    >
                      <Image
                        alt=""
                        fill
                        sizes="(max-width: 740px) 112px, 180px"
                        src={worldCard.art}
                      />
                      <span className="world-inspector__card-shade" />
                      <span className="world-inspector__card-meta">
                        <span>Infer-IQ / {worldCard.index}</span>
                        <strong>{worldCard.label}</strong>
                      </span>
                    </div>
                  </div>
                  <div>
                    <p className="world-inspector__label">{world.label}</p>
                    <ul>
                      {world.pool.map((pool) => <li key={pool}>{pool}</li>)}
                    </ul>
                  </div>
                </div>
                <p className="world-inspector__note">The clues change. The skill stays the same.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="confidence-story section-frame" aria-labelledby="confidence-title">
          <div className="confidence-story__copy">
            <p className="eyebrow"><span /> Your private read</p>
            <h2 id="confidence-title">Knowing the answer<br />isn&apos;t <em>enough.</em></h2>
            <p>Infer-IQ rewards the moment you decide the evidence is strong enough to commit.</p>
          </div>
          <ol className="certainty-path" aria-label="Decision progression">
            {[20, 40, 60, 80].map((percent, i) => (
              <li key={percent}>
                <span className="certainty-path__round">Round {i + 1}</span>
                <strong>{percent}%</strong>
                <i aria-hidden="true" />
              </li>
            ))}
            <li className="certainty-path__locked">
              <span className="certainty-path__round">Decision</span>
              <strong>Locked</strong>
              <i />
            </li>
          </ol>
        </section>

        <section className="profile section-frame" id="profile" aria-labelledby="profile-title">
          <div className="profile__heading">
            <p className="eyebrow"><span /> Competitive identity</p>
            <h2 id="profile-title">Your decisions<br />become your <em>profile.</em></h2>
            <p>Accuracy, timing, confidence and category expertise shape how you are known on Infer-IQ.</p>
          </div>

          <FeaturedAgents />
        </section>

        <section className="match-preview section-frame" id="match-preview" aria-labelledby="preview-title">
          <div className="match-preview__heading">
            <p className="eyebrow"><span /> From the arena archive</p>
            <h2 id="preview-title">Read the room<br />before it reads you.</h2>
          </div>
          <div className="room-demo">
            <div className="room-demo__header">
              <span>Round 1 · Football Clubs</span>
              <strong>8 Dec 2026</strong>
            </div>
            <div className="room-demo__players">
              {archiveRound.map(({ agent }) => (
                <div key={agent.id}>
                  <SeatName seat={{ name: agent.name, agent: agent.id }} />
                  <i>Hidden card</i>
                </div>
              ))}
            </div>
            <div className="room-demo__clues">
              <span>PUBLIC CLUES</span>
              {archiveRound.map(({ agent, clue }) => (
                <div key={agent.id}><i /> {agent.name} · {clue}</div>
              ))}
            </div>
            <div className="room-demo__private">
              <span>Who was VANTIQ holding?</span>
              <Link className="text-button" href="/markets/ecd1b089-8fd7-4042-86c2-cd16df65562c?group=identity-bot-IQ-01">Inspect market history <ArrowIcon /></Link>
            </div>
          </div>
        </section>

        <section className="final-cta" id="sign-in" aria-labelledby="final-title">
          <div className="final-cta__scene" aria-hidden="true">
            <span /><span /><span />
          </div>
          <div className="final-cta__content section-frame">
            <p className="eyebrow"><span /> The next signal is yours</p>
            <h2 id="final-title">Think you&apos;ve<br /><em>figured it out?</em></h2>
            <Link className="button button--light" href="/play">Play now <ArrowIcon /></Link>
          </div>
        </section>
      </main>

      <footer className="site-footer section-frame">
        <a className="brand" href="#play" aria-label="Infer-IQ home">
          <span className="brand__mark"><Mark /></span>
          <span>Infer-IQ</span>
        </a>
        <p>Knowledge becomes competition.</p>
        <span>© 2026 Infer-IQ</span>
      </footer>
    </div>
  );
}

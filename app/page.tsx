"use client";

import Image from "next/image";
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
type Theme = "light" | "dark";

const THEME_STORAGE_KEY = "infer-iq-theme";
let themeTransitionTimer: number | undefined;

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

const categories: Category[] = [
  {
    id: "mix",
    label: "Culture Mix",
    index: "00",
    descriptor: "A shared signal, still unresolved.",
    clues: ["European", "Released after 2015", "Award winner"],
    confidence: "??? — 60%",
    confidenceNote: "Evidence gathering",
    pool: ["Football", "Music", "Movies"],
    signal: "Three worlds / one mystery",
  },
  {
    id: "football",
    label: "Football",
    index: "01",
    descriptor: "The archive narrows around the game.",
    clues: [
      "European club",
      "Won continental silverware",
      "Founded before 1900",
    ],
    confidence: "??? — 60%",
    confidenceNote: "Pattern forming",
    pool: ["Clubs", "Players", "Historic Matches"],
    signal: "Archive / silver / formation",
  },
  {
    id: "music",
    label: "Music",
    index: "02",
    descriptor: "A rhythm appears through the distortion.",
    clues: ["Debuted after 2010", "Award winner", "African artist"],
    confidence: "??? — 80%",
    confidenceNote: "Signal sharpened",
    pool: ["Artists", "Albums", "Songs"],
    signal: "Pulse / frequency / stage light",
  },
  {
    id: "movies",
    label: "Movies",
    index: "03",
    descriptor: "The frame has almost given it away.",
    clues: ["Released after 2015", "Award-winning", "Based on a true story"],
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
    clues: ["Debuted after 2010", "Award winner", "African artist"],
    prediction: "???",
    confidence: "80% SURE",
  },
  {
    id: "football",
    label: "Football",
    index: "01",
    art: "/hero/football-card.webp",
    clues: ["European", "Won continental silverware", "Founded before 1900"],
    prediction: "???",
    confidence: "60% SURE",
  },
  {
    id: "movies",
    label: "Movies",
    index: "03",
    art: "/hero/movies-card.webp",
    clues: ["Released after 2015", "Award-winning", "Based on a true story"],
    prediction: "???",
    confidence: "70% SURE",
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

const navItems = [
  { label: "Play", href: "#play" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Leaderboard", href: "#profile" },
  { label: "Sign In", href: "#sign-in" },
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

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
      {open ? (
        <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.7" />
      ) : (
        <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.7" />
      )}
    </svg>
  );
}

function getStoredTheme() {
  try {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    return storedTheme === "light" || storedTheme === "dark" ? storedTheme : null;
  } catch {
    return null;
  }
}

function getActiveTheme(): Theme {
  const documentTheme = document.documentElement.dataset.theme;

  if (documentTheme === "light" || documentTheme === "dark") {
    return documentTheme;
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme: Theme, animate = true) {
  const root = document.documentElement;
  const shouldAnimate = animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (shouldAnimate) {
    root.classList.add("theme-changing");
    window.clearTimeout(themeTransitionTimer);
    themeTransitionTimer = window.setTimeout(() => {
      root.classList.remove("theme-changing");
      themeTransitionTimer = undefined;
    }, 360);
  } else {
    window.clearTimeout(themeTransitionTimer);
    root.classList.remove("theme-changing");
  }

  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);
  const hasManualTheme = useRef(false);

  useEffect(() => {
    const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");

    const resolveTheme = () => {
      const storedTheme = getStoredTheme();
      hasManualTheme.current = Boolean(storedTheme);
      return storedTheme ?? (systemTheme.matches ? "dark" : "light");
    };

    const handleSystemThemeChange = (event: MediaQueryListEvent) => {
      if (hasManualTheme.current || getStoredTheme()) {
        return;
      }

      const nextTheme = event.matches ? "dark" : "light";
      applyTheme(nextTheme);
      setTheme(nextTheme);
    };

    const handleStoredThemeChange = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) {
        return;
      }

      try {
        if (event.storageArea && event.storageArea !== window.localStorage) {
          return;
        }
      } catch {
        return;
      }

      const nextTheme = resolveTheme();
      applyTheme(nextTheme);
      setTheme(nextTheme);
    };

    systemTheme.addEventListener("change", handleSystemThemeChange);
    window.addEventListener("storage", handleStoredThemeChange);

    const initialTheme = resolveTheme();

    if (getActiveTheme() !== initialTheme) {
      applyTheme(initialTheme, false);
    }

    setTheme(initialTheme);

    return () => {
      systemTheme.removeEventListener("change", handleSystemThemeChange);
      window.removeEventListener("storage", handleStoredThemeChange);
    };
  }, []);

  const toggleTheme = () => {
    const nextTheme = getActiveTheme() === "dark" ? "light" : "dark";
    hasManualTheme.current = true;
    applyTheme(nextTheme);

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {}

    setTheme(nextTheme);
  };

  return (
    <button
      aria-label={theme
        ? `${theme === "dark" ? "Dark" : "Light"} theme active. Switch to ${theme === "dark" ? "light" : "dark"} theme`
        : undefined}
      className="theme-toggle"
      onClick={toggleTheme}
      type="button"
    >
      <span className="theme-toggle__icons" aria-hidden="true">
        <span className="theme-toggle__icon theme-toggle__icon--sun" />
        <span className="theme-toggle__icon theme-toggle__icon--moon" />
      </span>
      <span className="theme-toggle__label theme-toggle__label--light">Light</span>
      <span className="theme-toggle__label theme-toggle__label--dark">Dark</span>
    </button>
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
  const activeIndex = heroCategories.findIndex((category) => category.id === activeId);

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
    let x = center * 168;
    let y = Math.abs(center) * 24;
    let rotate = center * 9;
    let scale = center === 0 ? 1.04 : 0.965;
    let zIndex = center === 0 ? 12 : 10;

    if (activeIndex >= 0) {
      if (index === activeIndex) {
        x = 0;
        y = -6;
        rotate = 0;
        scale = 1.11;
        zIndex = 20;
      } else {
        const recededIndices = heroCategories
          .map((_, categoryIndex) => categoryIndex)
          .filter((categoryIndex) => categoryIndex !== activeIndex);
        const side = recededIndices[0] === index ? -1 : 1;

        x = side * 190;
        y = 34;
        rotate = side * 10;
        scale = 0.91;
        zIndex = 10;
      }
    }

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
                          priority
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
            <h1
              aria-label={activeCard
                ? `${activeCard.label}. Read the clues. Control what you reveal. Lock your prediction before everyone else.`
                : "How sure are you?"}
              id="hero-title"
            >
              <span aria-hidden="true" className="hero-message__default" data-state={activeId ? "hidden" : "active"}>
                HOW SURE ARE YOU?
              </span>
              <span aria-hidden="true" className="hero-message__active" data-state={activeId ? "active" : "hidden"}>
                <small>{activeCard?.label ?? "Category"}</small>
                <span>Read the clues. Control what you reveal. Lock your prediction before everyone else.</span>
              </span>
            </h1>
          </div>

          <div className="hero-actions">
            <a className="hero-cta hero-cta--primary" href="#how-it-works">
              <span>Play now</span><ArrowIcon />
            </a>
            <a className="hero-cta hero-cta--secondary" href="#match-preview">
              <span>View demo</span><ArrowIcon />
            </a>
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
  const [menuOpen, setMenuOpen] = useState(false);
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
      <header className="site-header">
        <div className="nav-shell">
          <a className="brand" href="#play" aria-label="Infer-IQ home">
            <span className="brand__mark"><Mark /></span>
            <span>Infer-IQ</span>
          </a>

          <nav className="desktop-nav" aria-label="Primary navigation">
            {navItems.map((item) => (
              <a href={item.href} key={item.label}>{item.label}</a>
            ))}
          </nav>

          <ThemeToggle />

          <a className="nav-play" href="#play">
            <span>Play now</span>
            <ArrowIcon />
          </a>

          <button
            aria-controls="mobile-site-menu"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            <MenuIcon open={menuOpen} />
          </button>
        </div>

        <nav
          aria-hidden={!menuOpen}
          aria-label="Mobile navigation"
          className={`mobile-nav ${menuOpen ? "mobile-nav--open" : ""}`}
          id="mobile-site-menu"
          inert={!menuOpen}
        >
          {navItems.map((item) => (
            <a href={item.href} key={item.label} onClick={() => setMenuOpen(false)}>
              {item.label}
              <ArrowIcon />
            </a>
          ))}
        </nav>
      </header>

      <main>
        <HeroExperience />

        <section className="metrics" aria-label="Infer-IQ product facts">
          <div className="section-frame metrics__inner">
            <p className="metrics__intro">One room. Hidden cards. Decisions made before complete information.</p>
            <dl>
              <div>
                <dt>3–5</dt>
                <dd>Players</dd>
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
                  <span className="world-inspector__pulse"><i /> Live possibilities</span>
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
          <ol className="certainty-path">
            <li>
              <span className="certainty-path__round">Round 1</span>
              <strong>40%</strong>
              <i />
            </li>
            <li>
              <span className="certainty-path__round">Round 2</span>
              <strong>60%</strong>
              <i />
            </li>
            <li>
              <span className="certainty-path__round">Deduction</span>
              <strong>80%</strong>
              <i />
            </li>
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

          <article className="profile-card" aria-label="Fictional example Infer-IQ profile">
            <div className="profile-card__topline">
              <span>Demo profile</span>
              <span>Not a real player</span>
            </div>
            <div className="profile-card__identity">
              <div className="profile-card__avatar" aria-hidden="true"><Mark /></div>
              <div>
                <strong>Unresolved / 07</strong>
                <span>Pattern reader</span>
              </div>
              <i>IIQ</i>
            </div>
            <dl className="profile-card__stats">
              <div><dt>Category strength</dt><dd>Football</dd></div>
              <div><dt>Read style</dt><dd>Early signals</dd></div>
              <div><dt>Confidence</dt><dd>Calibrated</dd></div>
            </dl>
            <p className="profile-card__footnote">A profile is built from decisions over time—not a single guess.</p>
          </article>
        </section>

        <section className="match-preview section-frame" id="match-preview" aria-labelledby="preview-title">
          <div className="match-preview__heading">
            <p className="eyebrow"><span /> A room in progress</p>
            <h2 id="preview-title">Read the room<br />before it reads you.</h2>
          </div>
          <div className="room-demo">
            <div className="room-demo__header">
              <span><i /> Round 02 / Second Reveal</span>
              <strong>00:32</strong>
            </div>
            <div className="room-demo__players">
              {["01", "02", "03", "04"].map((player, index) => (
                <div className={index === 1 ? "is-current" : ""} key={player}>
                  <span>Player {player}</span>
                  <i>{index === 1 ? "Selecting clue" : "Hidden card"}</i>
                </div>
              ))}
            </div>
            <div className="room-demo__clues">
              <span>PUBLIC CLUES</span>
              <div><i /> Founded before 1900</div>
              <div><i /> Award winner</div>
              <div><i /> Released after 2015</div>
            </div>
            <div className="room-demo__private">
              <span>Your private prediction</span>
              <strong>??????? <i>60%</i></strong>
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
            <a className="button button--light" href="#play">Play now <ArrowIcon /></a>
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

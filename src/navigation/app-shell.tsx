"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { isActiveGameplayPhase } from "@/src/game/domain/state-machine";
import type { GamePhase } from "@/src/game/domain/types";

type NavigationRoute = "home" | "play" | "arena" | "markets" | "profile";
type Theme = "light" | "dark";
type NavigationState = "visible" | "hidden" | "resolving";

interface NavigationItem {
  label: string;
  href: string;
  activeRoute?: NavigationRoute;
}

interface RoomNavigationState {
  roomId: string;
  phase: GamePhase;
  resolved: boolean;
}

interface RoomNavigationController {
  clearRoom: (roomId: string) => void;
  registerRoom: (state: RoomNavigationState) => void;
}

const THEME_STORAGE_KEY = "infer-iq-theme";
const NAV_ITEMS: readonly NavigationItem[] = [
  { label: "Home", href: "/", activeRoute: "home" },
  { label: "Play", href: "/play", activeRoute: "play" },
  { label: "Arena", href: "/arena", activeRoute: "arena" },
  { label: "Markets", href: "/markets", activeRoute: "markets" },
  { label: "Profile", href: "/profile", activeRoute: "profile" },
];

const RoomNavigationContext = createContext<RoomNavigationController | null>(null);

let themeTransitionTimer: number | undefined;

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
  const requiresStableThemeSwitch = window.matchMedia(
    "(max-width: 740px), (hover: none), (pointer: coarse)",
  ).matches;
  const shouldAnimate = animate
    && !requiresStableThemeSwitch
    && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

function ArrowIcon() {
  return (
    <svg aria-hidden="true" fill="none" viewBox="0 0 18 18">
      <path d="M3 9h11M10 4l5 5-5 5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function BrandMark() {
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

function getActiveRoute(pathname: string): NavigationRoute | null {
  if (pathname === "/") {
    return "home";
  }

  if (/^\/(arena|watch|rankings|receipt)(\/|$)/.test(pathname)) return "arena";
  if (/^\/(markets|portfolio)(\/|$)/.test(pathname)) return "markets";
  if (pathname === "/profile") return "profile";
  return pathname === "/play" || pathname.startsWith("/play/") ? "play" : null;
}

function getRoomIdFromPathname(pathname: string) {
  const roomPrefix = "/play/room/";

  if (!pathname.startsWith(roomPrefix)) {
    return null;
  }

  const encodedRoomId = pathname.slice(roomPrefix.length).split("/")[0];

  try {
    return decodeURIComponent(encodedRoomId);
  } catch {
    return encodedRoomId;
  }
}

interface AppNavbarProps {
  hidden: boolean;
  pathname: string;
}

function AppNavbar({ hidden, pathname }: AppNavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const activeRoute = getActiveRoute(pathname);

  useLayoutEffect(() => {
    setMenuOpen(false);
  }, [hidden, pathname]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header
      aria-hidden={hidden}
      className="site-header"
      data-visibility={hidden ? "hidden" : "visible"}
      inert={hidden}
    >
      <div className="nav-shell">
        <Link
          aria-current={activeRoute === "home" ? "page" : undefined}
          aria-label="Infer-IQ home"
          className="brand"
          href="/"
          onClick={closeMenu}
        >
          <span className="brand__mark"><BrandMark /></span>
          <span>Infer-IQ</span>
        </Link>

        <nav className="desktop-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <Link
              aria-current={item.activeRoute === activeRoute ? "page" : undefined}
              href={item.href}
              key={item.label}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <ThemeToggle />

        <Link
          aria-current={activeRoute === "play" ? "page" : undefined}
          className="nav-play"
          href="/play"
        >
          <span>Play now</span>
          <ArrowIcon />
        </Link>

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
        {NAV_ITEMS.map((item) => (
          <Link
            aria-current={item.activeRoute === activeRoute ? "page" : undefined}
            href={item.href}
            key={item.label}
            onClick={closeMenu}
          >
            {item.label}
            <ArrowIcon />
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [roomState, setRoomState] = useState<RoomNavigationState | null>(null);

  const registerRoom = useCallback((nextState: RoomNavigationState) => {
    setRoomState((currentState) => (
      currentState?.roomId === nextState.roomId
      && currentState.phase === nextState.phase
      && currentState.resolved === nextState.resolved
        ? currentState
        : nextState
    ));
  }, []);

  const clearRoom = useCallback((roomId: string) => {
    setRoomState((currentState) => (
      currentState?.roomId === roomId ? null : currentState
    ));
  }, []);

  const roomNavigation = useMemo(
    () => ({ clearRoom, registerRoom }),
    [clearRoom, registerRoom],
  );
  const routeRoomId = getRoomIdFromPathname(pathname);
  const routeRoomState = routeRoomId && roomState?.roomId === routeRoomId
    ? roomState
    : null;
  const isMatchLayout = routeRoomState?.resolved && routeRoomState.phase !== "lobby";

  let navigationState: NavigationState = "visible";

  if (routeRoomId && !routeRoomState?.resolved) {
    navigationState = "resolving";
  } else if (routeRoomState && isActiveGameplayPhase(routeRoomState.phase)) {
    navigationState = "hidden";
  }

  return (
    <RoomNavigationContext.Provider value={roomNavigation}>
      <div
        className="app-shell"
        data-navigation-layout={isMatchLayout ? "match" : "standard"}
        data-navigation-state={navigationState}
      >
        <a className="skip-content" href="#app-content">Skip to content</a>
        <AppNavbar hidden={navigationState !== "visible"} pathname={pathname} />
        <div id="app-content" tabIndex={-1}>{children}</div>
      </div>
    </RoomNavigationContext.Provider>
  );
}

export function usePrepareRoomNavigation() {
  const controller = useContext(RoomNavigationContext);

  if (!controller) {
    throw new Error("Room navigation must be used within the Infer-IQ application shell.");
  }

  return useCallback((roomId: string, phase: GamePhase = "lobby") => {
    controller.registerRoom({ roomId, phase, resolved: true });
  }, [controller]);
}

export function useRoomNavigationPhase(
  roomId: string,
  phase: GamePhase,
  resolved: boolean,
) {
  const controller = useContext(RoomNavigationContext);

  if (!controller) {
    throw new Error("Room navigation must be used within the Infer-IQ application shell.");
  }

  useLayoutEffect(() => {
    controller.registerRoom({ roomId, phase, resolved });
  }, [controller, phase, resolved, roomId]);

  useLayoutEffect(() => () => {
    controller.clearRoom(roomId);
  }, [controller, roomId]);
}

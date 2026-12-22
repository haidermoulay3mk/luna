// Built with help from Claude (Anthropic).
// Words, lists and button commands that both the screens and the 3D views use.
// Nothing here may import three.js, so the screens stay small (see scene/lazy.tsx).
import planetsJson from '../data/planets.json';
import type { OlympusEnding } from '../engine/scoring';

export interface Planet {
  id: string;
  name: string;
  orbitYears: number;
  kind: 'rocky' | 'gas' | 'ice' | 'moon';
  visited: 'home' | 'humans' | 'robots';
  world?: 'moon' | 'mars';
  facts: string[];
  whyNot: string;
  sourceId: string;
}
export const PLANETS = planetsJson as Planet[];

export type PlanetStatus = 'missions' | 'locked' | 'noCrew' | 'home';

/** Commands for the zoom buttons. */
export const systemControls = { zoom: (_f: number) => {}, reset: () => {} };

export const STATUS_TEXT: Record<PlanetStatus, string> = {
  missions: 'Missions here',
  locked: 'Missions open later',
  noCrew: 'No crew can go yet',
  home: 'Home',
};

/** How a pin is drawn: the next mission glows, finished ones are calm, landmarks are grey. */
export type PinStatus = 'next' | 'done' | 'locked' | 'landmark' | 'station';

/** Commands for the zoom buttons on the home screen (set while the map is on screen). */
export const mapControls = { zoom: (_factor: number) => {}, reset: () => {} };

/** The loading trailer: when each shot starts (seconds), its length and its caption. */
export const SHOTS = { launch: 0, cruise: 4, dodge: 8.5, mars: 12, touchdown: 15.6, end: 17 } as const;
export const TRAILER_SECONDS = SHOTS.end;
export const SHOT_CAPTION = (t: number) =>
  t < SHOTS.cruise ? 'Lift-off from the Moon' : t < SHOTS.dodge ? 'Through the debris' : t < SHOTS.mars ? 'Dodging asteroids' : 'Landing on Mars';

/** How many station modules light up for each ending tier (B2: full base / some dark / one relay light). */
export const LIT_BY_TIER: Record<OlympusEnding, number> = { station: 5, outpost: 3, beacon: 1 };

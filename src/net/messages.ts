// Built with help from Claude (Anthropic).
// Crew mode messages: their shape, and the check every message passes before the game uses it.
// Messages come from another person's device, so nothing in them is trusted: a wrong type, a number
// out of range, an unknown mission, or a field we do not know is thrown away, never applied.
import { EVENTS_BY_ID, ORDERS, missionById, placeById } from '../data/content';
import type { Progress } from '../engine/campaign';
import { FACTORS } from '../engine/ripple';
import type { Difficulty, EffectTarget, MissionState, Phase } from '../engine/types';
import type { GatedAction, Screen, Step } from '../store/gameStore';
import type { WeatherStatus } from '../store/spaceWeather';
import { MAX_CREW, cleanName } from './crew';

export type PartyStatus = 'idle' | 'connecting' | 'lobby' | 'playing' | 'error';

export interface Member {
  id: string;
  name: string;
  /** Index into ROLES (join order). */
  role: number;
  ready: boolean;
  host: boolean;
}

export interface RemotePos {
  world: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  air: boolean;
  screen: string;
}

/** The part of the host's game that guests see. */
export type Snapshot = {
  screen: string;
  world: string;
  missionId: number;
  state: MissionState;
  storyRun: boolean;
  step: string;
  briefingPage: number;
  outcome: unknown;
  solReports: unknown[];
  whyOpen: boolean;
  ripple: unknown;
  rippleOpen: boolean;
  chapterShown: number | null;
  flightTarget: number | null;
  arrival: unknown;
  weather: unknown;
  progress: Progress | null;
};

/** What a guest may send to the host. */
export type GuestMsg =
  | { t: 'hello'; name: string }
  | { t: 'ready'; ready: boolean }
  | { t: 'pos'; p: RemotePos }
  | { t: 'vote'; eventId: string; choiceId: string }
  | { t: 'act'; name: GatedAction };

/** What the host may send to a guest. */
export type HostMsg =
  | { t: 'roster'; members: Member[]; status: PartyStatus }
  | { t: 'positions'; all: Record<string, RemotePos> }
  | { t: 'game'; snap: Snapshot }
  | { t: 'votes'; voted: string[] }
  | { t: 'full' };

/** The buttons a guest can press to move the host's story on. None of them takes any extra data. */
export const FORWARD: ReadonlySet<GatedAction> = new Set<GatedAction>([
  'next',
  'nextBriefingPage',
  'skipBriefing',
  'begin',
  'reachObjective',
  'playNextStory',
  'launchToMars',
  'boardRocket',
  'showChapterComplete',
  'retry',
  'showSummit',
  'showEnding',
]);

/** Guests only send small messages; the host sends the whole game (about 20 KB). Bigger ones are not read. */
const MAX_GUEST_CHARS = 4_000;
const MAX_HOST_CHARS = 1_000_000;

// ---- Small checks, put together below ----

type Check = (v: unknown) => boolean;
type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const bool: Check = (v) => typeof v === 'boolean';
/** A real number (not NaN or Infinity) inside a range. */
const num = (min: number, max: number): Check => (v) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const int = (min: number, max: number): Check => (v) => Number.isInteger(v) && num(min, max)(v);
const text = (max: number): Check => (v) => typeof v === 'string' && v.length <= max;
const oneOf = (list: readonly unknown[]): Check => (v) => list.includes(v);
const maybe = (check: Check): Check => (v) => v === undefined || check(v);
const orNull = (check: Check): Check => (v) => v === null || check(v);
const list = (check: Check, max: number): Check => (v) => Array.isArray(v) && v.length <= max && v.every(check);
const shape = (checks: Record<string, Check>): Check => (v) => isObj(v) && Object.entries(checks).every(([key, check]) => check(v[key]));
const map = (check: Check, key: Check = text(40), max = 60): Check => (v) =>
  isObj(v) && Object.keys(v).length <= max && Object.entries(v).every(([k, value]) => key(k) && check(value));

/** Lists made from Records, so TypeScript complains here when the game gets a new value. */
const keysOf = <K extends string>(all: Record<K, true>) => Object.keys(all) as K[];
const SCREENS = keysOf<Screen>({
  welcome: true, tutorial: true, system: true, home: true, flight: true, play: true, chapter: true,
  ending: true, credits: true, board: true, summit: true, party: true, hop: true,
});
const STEPS = keysOf<Step>({ walk: true, briefing: true, playing: true });
const PHASES = keysOf<Phase>({ choosing: true, outcome: true, complete: true, paused: true });
const LEVELS = keysOf<Difficulty>({ explorer: true, mission: true, commander: true });
const WEATHER = keysOf<WeatherStatus>({ loading: true, live: true, saved: true, archived: true });
const TARGETS = keysOf<EffectTarget>({
  power: true, life: true, crew: true, solar: true, battery: true, oxygen: true, water: true, food: true,
  health: true, morale: true, radiation: true, spareParts: true, bolt: true, progress: true, time: true,
});

const world = oneOf(['moon', 'mars']);
/** A PeerJS id. The names JavaScript uses itself are refused, because ids are used as keys. */
export const isId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9][\w-]{0,99}$/.test(v) && !(v in Object.prototype);
const missionId: Check = (v) => typeof v === 'number' && missionById(v) !== undefined;

const percent = num(0, 100);
const amount = num(-10_000, 10_000);
const day = int(0, 10_000);
const parts = shape({ solar: percent, battery: percent, oxygen: percent, water: percent, food: percent, health: percent, morale: percent, radiation: percent });
const gauges = shape({ power: percent, life: percent, crew: percent });
const gaugeAmounts = shape({ power: amount, life: amount, crew: amount });
const effect = shape({ target: oneOf(TARGETS), delta: num(-200, 200), delaySols: maybe(int(0, 100)) });
const pending = list(shape({ effect, dueSol: day, fromChoiceId: text(60) }), 60);
const rescues = list(shape({ gauge: oneOf(['power', 'life', 'crew']), message: text(400) }), 20);

const missionState = shape({
  missionId,
  difficulty: oneOf(LEVELS),
  sol: day,
  parts,
  spareParts: amount,
  bolt: amount,
  progress: amount,
  extraSols: int(0, 100),
  eventIndex: int(0, 20),
  phase: oneOf(PHASES),
  pending,
  rescuesLeft: int(0, 20),
  lowest: gauges,
  log: list(shape({ sol: day, text: text(400) }), 400),
  radiationPerSol: maybe(num(0, 100)),
  timedOut: maybe(bool),
  refill: maybe(shape({ power: maybe(percent), life: maybe(percent), crew: maybe(percent) })),
});

const outcome: Check = (v) =>
  shape({ timedOut: bool, riskTriggered: bool, before: gauges, after: gauges, scheduled: pending, rescues, message: maybe(text(400)) })(v) &&
  Boolean(EVENTS_BY_ID.get((v as Obj).eventId as string)?.choices.some((c) => c.id === (v as Obj).choiceId));

const solReport = shape({
  sol: day,
  drain: gaugeAmounts,
  radiation: maybe(amount),
  knockOns: maybe(list(shape({ id: text(60), reason: text(400), effects: list(effect, 20) }), 20)),
  arrived: pending,
  rescues,
  before: gauges,
  after: gauges,
});

const factor = oneOf(FACTORS);
const factorAmounts = map(amount, factor);
const ripple = shape({
  deltas: factorAmounts,
  choice: factorAmounts,
  daily: factorAmounts,
  direct: list(factor, 20),
  knockOn: list(factor, 20),
  rules: list(shape({ id: text(60), reason: text(400) }), 20),
  touched: int(0, 20),
  days: int(0, 200),
});

const flightResult = shape({
  hits: int(0, 1000),
  astronauts: int(0, 1000),
  flares: maybe(int(0, 1000)),
  autopilot: bool,
  skipped: maybe(bool),
  safety: maybe(percent),
});

const weather = shape({ level: maybe(oneOf(['LOW', 'MODERATE', 'HIGH'])), status: maybe(oneOf(WEATHER)), effects: maybe(list(effect, 20)) });

const ending = orNull(oneOf(['station', 'outpost', 'beacon', 'complete', 'bumpy', 'closeCall', 'paused']));
const storyIndex = int(0, Math.max(ORDERS.moon.length, ORDERS.mars.length));
const carry = orNull(shape({ parts, spareParts: amount, bolt: amount, sol: maybe(day) }));
const location = maybe((v) => typeof v === 'string' && placeById(v) !== undefined);
const track = shape({ storyIndex, carry, ending, location });
const progress = shape({
  name: text(40),
  difficulty: oneOf(LEVELS),
  tutorialDone: bool,
  stars: map(int(0, 3)),
  storyIndex,
  carry,
  location,
  cards: list(text(60), 100),
  ending,
  worlds: maybe(shape({ moon: maybe(track), mars: maybe(track) })),
  v: maybe(int(0, 100)),
  chapterStars: maybe(map(int(0, 5))),
  runs: maybe(
    map(shape({ finished: bool, objectiveMet: bool, neverCritical: bool, bonusMet: bool, rescuesUsed: int(0, 20), crates: maybe(int(0, 100)) })),
  ),
  cargo: maybe(int(0, 1000)),
  cleanFlights: maybe(shape({ 'earth-moon': maybe(bool), 'moon-mars': maybe(bool) })),
});

const snapshotChecks: Record<keyof Snapshot, Check> = {
  screen: oneOf(SCREENS),
  world,
  missionId,
  state: missionState,
  storyRun: bool,
  step: oneOf(STEPS),
  briefingPage: int(0, 100),
  outcome: orNull(outcome),
  solReports: list(solReport, 200),
  whyOpen: bool,
  ripple: orNull(ripple),
  rippleOpen: bool,
  chapterShown: orNull(int(1, 6)),
  flightTarget: orNull(missionId),
  arrival: orNull(flightResult),
  weather: orNull(weather),
  progress: orNull(progress),
};

/** Metres. The biggest world ends 700 m from its centre; Olympus Mons and the hopper go up. */
const position = shape({ world, x: num(-1000, 1000), y: num(-1000, 2000), z: num(-1000, 1000), yaw: num(-1e6, 1e6), speed: num(0, 200), air: bool, screen: oneOf(SCREENS) });

// ---- Reading a message ----

/** A copy with only the fields we know, so a message can never add or replace anything else. */
const readPos = (v: unknown): RemotePos | null => {
  if (!position(v)) return null;
  const p = v as RemotePos;
  return { world: p.world, x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: p.speed, air: p.air, screen: p.screen };
};

const readMember = (v: unknown): Member | null => {
  if (!shape({ id: isId, name: text(200), role: int(0, MAX_CREW - 1), ready: bool, host: bool })(v)) return null;
  const m = v as Member;
  return { id: m.id, name: cleanName(m.name) || 'Astronaut', role: m.role, ready: m.ready, host: m.host };
};

const readSnapshot = (v: unknown): Snapshot | null => {
  if (!shape(snapshotChecks)(v)) return null;
  const from = v as Snapshot;
  // Both must talk about the same mission, or the card on screen would belong to another one.
  if (from.state.missionId !== from.missionId) return null;
  const snap = Object.fromEntries(Object.keys(snapshotChecks).map((key) => [key, from[key as keyof Snapshot]])) as Snapshot;
  if (snap.weather) snap.weather = { level: 'LOW', status: 'archived', effects: [], ...(snap.weather as Obj) };
  if (snap.progress) snap.progress = { ...snap.progress, name: cleanName(snap.progress.name) || 'Commander' };
  return snap;
};

/** The JSON object in a raw message, or null if it is too big, not text or not valid JSON. */
const parse = (raw: unknown, maxChars: number): Obj | null => {
  if (typeof raw !== 'string' || raw.length > maxChars) return null;
  try {
    const msg: unknown = JSON.parse(raw);
    return isObj(msg) ? msg : null;
  } catch {
    return null;
  }
};

/** Host: a guest's message, checked. Null means "throw it away". */
export function readGuestMsg(raw: unknown): GuestMsg | null {
  const msg = parse(raw, MAX_GUEST_CHARS);
  if (!msg) return null;
  if (msg.t === 'hello') return typeof msg.name === 'string' ? { t: 'hello', name: cleanName(msg.name) } : null;
  if (msg.t === 'ready') return typeof msg.ready === 'boolean' ? { t: 'ready', ready: msg.ready } : null;
  if (msg.t === 'pos') {
    const p = readPos(msg.p);
    return p && { t: 'pos', p };
  }
  if (msg.t === 'vote') {
    const { eventId, choiceId } = msg;
    if (typeof eventId !== 'string' || typeof choiceId !== 'string') return null;
    return EVENTS_BY_ID.get(eventId)?.choices.some((c) => c.id === choiceId) ? { t: 'vote', eventId, choiceId } : null;
  }
  if (msg.t === 'act') return FORWARD.has(msg.name as GatedAction) ? { t: 'act', name: msg.name as GatedAction } : null;
  return null;
}

/** Guest: the host's message, checked. Null means "throw it away" (the last good game stays on screen). */
export function readHostMsg(raw: unknown): HostMsg | null {
  const msg = parse(raw, MAX_HOST_CHARS);
  if (!msg) return null;
  if (msg.t === 'full') return { t: 'full' };
  if (msg.t === 'votes') return list(isId, MAX_CREW)(msg.voted) ? { t: 'votes', voted: msg.voted as string[] } : null;
  if (msg.t === 'roster') {
    if (!Array.isArray(msg.members) || msg.members.length === 0 || msg.members.length > MAX_CREW) return null;
    const members = msg.members.map(readMember);
    if (members.some((m) => m === null)) return null;
    return { t: 'roster', members: members as Member[], status: msg.status === 'playing' ? 'playing' : 'lobby' };
  }
  if (msg.t === 'positions') {
    if (!isObj(msg.all) || Object.keys(msg.all).length > MAX_CREW) return null;
    const all: Record<string, RemotePos> = {};
    for (const [id, v] of Object.entries(msg.all)) {
      const p = readPos(v);
      if (isId(id) && p) all[id] = p;
    }
    return { t: 'positions', all };
  }
  if (msg.t === 'game') {
    const snap = readSnapshot(msg.snap);
    return snap && { t: 'game', snap };
  }
  return null;
}

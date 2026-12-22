// Built with help from Claude (Anthropic).
// The fixes from the 22 December play-test: numbers that never jump, a timeout that earns 1 star at
// most, an honest verdict, honest choice cards, the supply drop, and play-order mission numbers.
import { describe, expect, it } from 'vitest';
import { EVENTS, EVENTS_BY_ID, MISSIONS, ORDERS, missionById, missionNumber } from '../data/content';
import { countStep, progressOf } from '../ui/countTo';
import { DIFFICULTY, GAUGE_IDS, REFILL_ABOVE_TARGET, TIMEOUT_MAX_STARS } from './balance';
import { newProgress, startMission, supplyDrop } from './campaign';
import { isCleanFlight, starRules } from './chapters';
import { seeded } from './random';
import { applyChoice, applyTimeout, createMissionState, defaultChoiceOf, gaugesOf, nextStep, previewChoice } from './reducer';
import { rippleOf } from './ripple';
import { scoreMission, verdictOf } from './scoring';
import type { Difficulty, MissionState, Parts } from './types';

const LEVELS = Object.keys(DIFFICULTY) as Difficulty[];
const EVEN: Parts = { solar: 70, battery: 70, oxygen: 70, water: 70, food: 70, health: 70, morale: 70, radiation: 30 };
const FULL: Parts = { solar: 100, battery: 100, oxygen: 100, water: 100, food: 100, health: 100, morale: 100, radiation: 0 };
const withParts = (state: MissionState, parts: Partial<Parts>): MissionState => {
  const next = { ...state.parts, ...parts };
  return { ...state, parts: next, lowest: gaugesOf(next) };
};

describe('numbers that count up or down', () => {
  it('a frame whose clock is earlier than the start shows the old number, never a wild one', () => {
    expect(progressOf(990, 1000, 600)).toBe(0);
    expect(countStep(80, 72, progressOf(400, 1000, 600))).toBe(80);
  });
  it('every value on the way stays between the two numbers, and it ends exactly on the new one', () => {
    for (let now = 500; now <= 2500; now += 7) {
      const shown = countStep(80, 72, progressOf(now, 1000, 600));
      expect(shown).toBeGreaterThanOrEqual(72);
      expect(shown).toBeLessThanOrEqual(80);
    }
    expect(countStep(80, 72, progressOf(1600, 1000, 600))).toBe(72);
    expect(progressOf(5, 0, 0)).toBe(1);
  });
});

describe('when time runs out', () => {
  it('is never praised and earns 1 star at most, on every mission and level', () => {
    for (const mission of MISSIONS) {
      const event = EVENTS_BY_ID.get(mission.eventIds[0])!;
      for (const level of LEVELS) {
        const start = withParts(createMissionState(mission, level, { rng: seeded(3) }), FULL);
        const { state } = applyTimeout(start, event, { rng: seeded(3) });
        expect(verdictOf(state, mission)).toBe('timeout');
        const end = nextStep(state, mission).state;
        expect(scoreMission(end, mission).stars).toBeLessThanOrEqual(TIMEOUT_MAX_STARS);
        expect(scoreMission(end, mission).bonusMet).toBe(false);
      }
    }
  });
  it('the same choice made by the player can still earn more', () => {
    const better = MISSIONS.some((mission) => {
      const event = EVENTS_BY_ID.get(mission.eventIds[0])!;
      const start = createMissionState(mission, 'mission', { rng: seeded(3) });
      const picked = nextStep(applyChoice(start, event, defaultChoiceOf(event), { rng: () => 0.99 }).state, mission).state;
      return scoreMission(picked, mission).stars > TIMEOUT_MAX_STARS;
    });
    expect(better).toBe(true);
  });
});

describe('the verdict', () => {
  it('counts the days still to come: "Good call" always ends with the objective met, "Risky" never does', () => {
    for (const mission of MISSIONS) {
      const event = EVENTS_BY_ID.get(mission.eventIds[0])!;
      for (const level of LEVELS)
        for (let seed = 1; seed <= 12; seed++)
          for (const choice of event.choices) {
            const { state } = applyChoice(createMissionState(mission, level, { rng: seeded(seed) }), event, choice.id, { rng: seeded(seed) });
            if (state.phase !== 'outcome') continue;
            const end = nextStep(state, mission).state;
            const met = end.phase !== 'paused' && scoreMission(end, mission).objectiveMet;
            expect(verdictOf(state, mission), `${mission.id} ${choice.id}`).toBe(met ? 'good' : 'risky');
            if (end.phase === 'complete') expect(verdictOf(end, mission)).toBe(met ? 'good' : 'missed');
          }
    }
  });
});

describe('honest choice cards', () => {
  it('"Health +9" says what it does to Crew (+3, one part of three)', () => {
    const mission = MISSIONS[0];
    const state = withParts(createMissionState(mission, 'mission', { rng: seeded(1) }), EVEN);
    const choice = { ...EVENTS[0].choices[0], effects: [{ target: 'health', delta: 9 }, { target: 'power', delta: -10 }] } as (typeof EVENTS)[0]['choices'][0];
    const preview = previewChoice(state, choice, mission);
    expect(preview.gain).toEqual([{ gauge: 'crew', delta: 3 }]);
    expect(preview.cost).toEqual([]); // the card already names the gauge: "Power −10"
  });
  it('extra days show what the base really uses, and that is exactly what then happens', () => {
    const mission = missionById(3)!;
    const event = EVENTS_BY_ID.get('m3e1')!;
    const choice = event.choices[1]; // takes extra days
    const state = withParts(createMissionState(mission, 'mission', { rng: seeded(4) }), EVEN);
    const preview = previewChoice(state, choice, mission);
    expect(preview.extraDays).toBeGreaterThan(0);
    expect(preview.extraUse.every((d) => d.delta < 0)).toBe(true);
    const chosen = applyChoice(state, event, choice.id, { rng: () => 0.99 }).state;
    const slow = gaugesOf(nextStep(chosen, mission).state.parts);
    const fast = gaugesOf(nextStep({ ...chosen, extraSols: 0 }, mission).state.parts);
    for (const { gauge, delta } of preview.extraUse) expect(Math.round(slow[gauge]) - Math.round(fast[gauge])).toBe(delta);
  });
  it('the Ripple keeps "your choice" and "daily use" apart, and together they are the whole change', () => {
    const mission = missionById(3)!;
    const event = EVENTS_BY_ID.get('m3e1')!;
    const choice = event.choices[1];
    const before = withParts(createMissionState(mission, 'mission', { rng: seeded(4) }), EVEN);
    const after = nextStep(applyChoice(before, event, choice.id, { rng: () => 0.99 }).state, mission).state;
    const ripple = rippleOf(before, after, choice.effects, [], true);
    expect(ripple.choice.water).toBe(15);
    expect(ripple.daily.water).toBeLessThan(0);
    expect(ripple.days).toBeGreaterThan(0);
    for (const [factor, delta] of Object.entries(ripple.deltas)) {
      const key = factor as keyof typeof ripple.deltas;
      expect((ripple.choice[key] ?? 0) + (ripple.daily[key] ?? 0)).toBe(delta);
    }
  });
});

describe('the supply drop before each mission', () => {
  const mission = MISSIONS.find((m) => m.successIf.length === 1)!;
  const { gauge, min } = mission.successIf[0];
  const target = Math.min(100, min + REFILL_ABOVE_TARGET);
  const low = () => withParts(createMissionState(mission, 'mission', { rng: seeded(1) }), { solar: 40, battery: 30, oxygen: 40, water: 35, food: 30, health: 40, morale: 30, radiation: 65 });

  it('lifts only the gauge the objective needs, to 20 above its target, and remembers what it added', () => {
    const before = gaugesOf(low().parts);
    const state = supplyDrop(low(), mission);
    const after = gaugesOf(state.parts);
    expect(Math.round(after[gauge])).toBe(target);
    expect(state.refill?.[gauge]).toBe(target - Math.round(before[gauge]));
    for (const id of GAUGE_IDS) if (id !== gauge) expect(after[id]).toBe(before[id]);
  });
  it('never takes anything away: a base that is already high enough gets nothing', () => {
    const full = withParts(low(), FULL);
    expect(supplyDrop(full, mission)).toBe(full);
  });
  it('after the worst possible story, every mission still starts high enough to be won', () => {
    for (const id of [...ORDERS.moon, ...ORDERS.mars]) {
      const m = missionById(id)!;
      const order = ORDERS[m.world === 'mars' ? 'mars' : 'moon'];
      const parts: Parts = { solar: 5, battery: 5, oxygen: 5, water: 5, food: 5, health: 5, morale: 5, radiation: 95 };
      const progress = { ...newProgress('Test', 'mission'), storyIndex: order.indexOf(id), carry: { parts, spareParts: 0, bolt: 10, sol: m.day } };
      const gauges = gaugesOf(startMission(progress, m, order, seeded(1)).parts);
      for (const need of m.successIf) expect(Math.round(gauges[need.gauge]), `mission ${id}`).toBeGreaterThanOrEqual(Math.min(100, need.min + REFILL_ABOVE_TARGET));
    }
  });
});

describe('names and numbers players see', () => {
  it('missions count 1–12 on the Moon and 13–18 on Mars, in the order they are played', () => {
    expect([...ORDERS.moon, ...ORDERS.mars].map(missionNumber)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
  });
  it('the flight star says where the flight goes', () => {
    expect(starRules({ flightIn: 'earth-moon' })[4]).toContain('a clean flight to the Moon');
    expect(starRules({ flightIn: 'moon-mars' })[4]).toContain('a clean flight to Mars');
    expect(starRules({})[4]).not.toContain('flight');
  });
  it('a device without 3D has no flight to play, so it loses no star; choosing autopilot still does', () => {
    expect(isCleanFlight({ hits: 0, autopilot: true, skipped: true })).toBe(true);
    expect(isCleanFlight({ hits: 0, autopilot: true })).toBe(false);
  });
});

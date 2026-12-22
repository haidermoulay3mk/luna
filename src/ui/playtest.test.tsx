// @vitest-environment jsdom
// Built with help from Claude (Anthropic).
// The 22 December play-test fixes, on screen: story lines that wait for the reader, a timeout that is
// not praised, a working Replay button, and a kind note on devices without 3D.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});
beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function openGame() {
  vi.resetModules();
  const { App } = await import('../App');
  const { useGameStore } = await import('../store/gameStore');
  const { useSettings } = await import('../store/settings');
  render(<App />);
  return { useGameStore, useSettings };
}

/** Signs in, skips the tutorial and lands: the first story page of Mission 1. */
async function openMission1() {
  const game = await openGame();
  act(() => game.useGameStore.getState().signIn('Sam', 'mission'));
  act(() => game.useGameStore.getState().finishTutorial());
  fireEvent.click(screen.getByRole('button', { name: 'Continue to the base' }));
  return game;
}

const page = (game: Awaited<ReturnType<typeof openGame>>) => game.useGameStore.getState().briefingPage;
const wait = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('story lines', () => {
  it('stay at least 5 seconds, and wait while the mouse is over the card or a key is held', async () => {
    const game = await openMission1();
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: /^Next/ })); // a fresh line on the fake clock
    const start = page(game);
    await wait(4900);
    expect(page(game)).toBe(start);

    const card = screen.getByRole('article', { name: 'Mission card' });
    fireEvent.pointerEnter(card);
    await wait(60_000);
    expect(page(game)).toBe(start);
    fireEvent.pointerLeave(card);

    fireEvent.keyDown(window, { key: 'Shift', code: 'ShiftLeft' });
    await wait(60_000);
    expect(page(game)).toBe(start);
    fireEvent.keyUp(window, { key: 'Shift', code: 'ShiftLeft' });

    await wait(20_000);
    expect(page(game)).toBeGreaterThan(start);
  });

  it('"Read at my own pace" waits for the Next button, and is remembered', async () => {
    const game = await openMission1();
    act(() => game.useSettings.getState().setOwnPace(true));
    vi.useFakeTimers();
    const start = page(game);
    await wait(120_000);
    expect(page(game)).toBe(start);
    fireEvent.click(screen.getByRole('button', { name: /^Next/ }));
    expect(page(game)).toBe(start + 1);
    expect(JSON.parse(window.localStorage.getItem('luna.settings.v1')!).ownPace).toBe(true);
  });
});

describe('the timer', () => {
  it('marks the safe default on its card, and a timeout says "Time ran out" with 1 star at most', async () => {
    const game = await openMission1();
    act(() => game.useGameStore.getState().begin());
    const card = () => within(screen.getByRole('article', { name: 'Mission card' }));
    expect(card().getAllByText(/Safe default/)).toHaveLength(1);
    act(() => game.useGameStore.getState().timeout());
    act(() => game.useGameStore.getState().finishRipple());
    expect(card().getByRole('status').textContent).toContain('Time ran out');
    expect(screen.queryByText(/Good call/)).toBeNull();
    expect(card().getByText(/The crew chose/)).toBeTruthy();
    act(() => game.useGameStore.getState().next());
    expect(game.useGameStore.getState().progress!.stars['1']).toBeLessThanOrEqual(1);
    expect(screen.queryByText(/Good call/)).toBeNull();
    // Finished means finished: the stars never say "Not yet".
    expect(card().queryByText(/Not yet/)).toBeNull();
  });
});

describe('replay', () => {
  it('a finished mission plays again, keeps the best stars and never moves the story', async () => {
    const game = await openMission1();
    act(() => {
      const s = game.useGameStore.getState();
      game.useGameStore.setState({ progress: { ...s.progress!, storyIndex: 2, stars: { '1': 2 } } });
      s.playMission(1);
    });
    expect(game.useGameStore.getState()).toMatchObject({ screen: 'play', storyRun: false });
    expect(game.useGameStore.getState().mission.id).toBe(1);
    act(() => game.useGameStore.getState().begin());
    act(() => game.useGameStore.getState().timeout());
    act(() => game.useGameStore.getState().next());
    expect(game.useGameStore.getState().state.phase).not.toBe('outcome');
    expect(game.useGameStore.getState().progress).toMatchObject({ storyIndex: 2, stars: { '1': 2 } });
  });
});

describe('without 3D', () => {
  it('says once, kindly, what is different, and offers "Try 3D again"', async () => {
    const game = await openGame();
    act(() => game.useGameStore.getState().signIn('Ana', 'mission'));
    expect(screen.getByText("You won't walk, hop or fly here. You lose no stars for that.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try 3D again' }));
    expect(screen.getByText(/3D still can't start here/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Play without 3D' }));
    act(() => game.useGameStore.getState().showSystem());
    expect(screen.queryByText(/You won't walk, hop or fly here/)).toBeNull();
  });

  it('hides the drag and zoom hints and buttons, and the skipped flight counts as clean', async () => {
    const game = await openMission1();
    expect(game.useGameStore.getState().progress?.cleanFlights?.['earth-moon']).toBe(true);
    act(() => game.useGameStore.getState().goHome());
    expect(screen.queryByText(/Drag to spin/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Zoom in' })).toBeNull();
    act(() => game.useGameStore.getState().showSystem());
    expect(screen.queryByText(/Drag to turn/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Zoom in' })).toBeNull();
  });
});

describe('Ripple: "Your choice" (3D play-test)', () => {
  it('names the parts when they cancel out inside a gauge, instead of saying nothing changed', async () => {
    const { choiceLine } = await import('./components/RippleView');
    expect(choiceLine({ health: -15, morale: 15 })).toBe('Health −15, Morale +15');
    expect(choiceLine({ spareParts: -1 })).toMatch(/−1$/);
    expect(choiceLine({ solar: 10, battery: 10 })).toBe('Power +10');
    expect(choiceLine({})).toBe('no change to the gauges');
  });
});

describe('found while playing in 3D', () => {
  it('a demo jump or a replay starts at the mission\'s own site, not at the last one', async () => {
    const game = await openMission1();
    const { useWalk, walkLive } = await import('../store/walk');
    const { outpostOfMission } = await import('../scene/walk/objective');
    const { missionById } = await import('../data/content');
    const away = (id: number) => {
      const spot = useWalk.getState().saved.moon!;
      const site = outpostOfMission(missionById(id)!);
      return Math.hypot(spot.x - site.work[0], spot.z - site.work[1]);
    };
    Object.assign(walkLive, { world: 'moon', x: -30, z: 3 });
    act(() => game.useGameStore.getState().demoJump(7, false)); // out at the rim solar array
    expect(outpostOfMission(missionById(7)!).id).toBe('ridge');
    expect(away(7)).toBeLessThan(30);
    Object.assign(walkLive, useWalk.getState().saved.moon);
    act(() => game.useGameStore.getState().demoJump(1, false)); // and back at the base
    expect(away(1)).toBeLessThan(30);
    // Already there: the astronaut stays put.
    const before = useWalk.getState().placed;
    Object.assign(walkLive, { x: 3, z: 20 });
    act(() => game.useGameStore.getState().demoJump(1, false));
    expect(useWalk.getState().placed).toBe(before);
  });

  it('radiation from a solar flare on the way is called a solar flare', async () => {
    const game = await openMission1();
    act(() => {
      game.useGameStore.setState({ screen: 'flight', flightTarget: 1 });
      game.useGameStore.getState().arrive({ hits: 1, astronauts: 0, flares: 1, autopilot: false });
    });
    expect(screen.getByText(/Solar flare: Radiation \+/)).toBeTruthy();
    expect(screen.getByText(/Rock repairs: Power −/)).toBeTruthy();
    expect(screen.queryByText(/Astronauts aboard/)).toBeNull();
  });
});

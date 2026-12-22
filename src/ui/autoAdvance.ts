// Built with help from Claude (Anthropic).
// Story lines move on by themselves, but never while the player is still reading: the clock stops
// while the mouse is over the card or any key is held down.
import { useEffect, useRef, useState } from 'react';

/** Every line stays at least 5 seconds; longer lines stay longer. */
export const MIN_LINE_MS = 5000;
export const lineTime = (line: string): number => Math.max(MIN_LINE_MS, line.length * 75);

/** True while any key is held down. */
export function useKeyHeld(): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const keys = new Set<string>();
    const update = () => setHeld(keys.size > 0);
    const down = (e: KeyboardEvent) => {
      keys.add(e.code);
      update();
    };
    const up = (e: KeyboardEvent) => {
      keys.delete(e.code);
      update();
    };
    // Alt+Tab and similar: the key-up never arrives, so forget every key.
    const clear = () => {
      keys.clear();
      update();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);
  return held;
}

/** Calls `onDone` after `ms` of unpaused time. `key` restarts the clock; `ms` 0 switches it off. */
export function useAutoAdvance(key: string, ms: number, paused: boolean, onDone: () => void): void {
  const clock = useRef({ key, left: ms });
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (clock.current.key !== key) clock.current = { key, left: ms };
    if (ms === 0 || paused) return;
    const started = performance.now();
    const id = window.setTimeout(() => done.current(), clock.current.left);
    return () => {
      window.clearTimeout(id);
      clock.current.left = Math.max(0, clock.current.left - (performance.now() - started));
    };
  }, [key, ms, paused]);
}

// Built with help from Claude (Anthropic).
import { GAUGE_LABEL, TARGET_LABEL } from '../engine/balance';
import type { GaugeDelta } from '../engine/reducer';
import type { Difficulty, Effect, GaugeState, Mission } from '../engine/types';

export const STATE_LABEL: Record<GaugeState, string> = { good: 'Good', caution: 'Caution', critical: 'Critical' };
export const STATE_TEXT: Record<GaugeState, string> = { good: 'text-ok', caution: 'text-warn', critical: 'text-bad' };

export const DIFFICULTY_NOTE: Record<Difficulty, string> = {
  explorer: 'No timer, and the base uses less each day.',
  mission: '20 seconds to decide on each card.',
  commander: '15 seconds on each card, and the base uses more each day.',
};

/** "+12" or "−8" with a real minus sign; one decimal only when needed. */
export function signed(value: number): string {
  const size = Math.abs(value);
  const text = Number.isInteger(size) ? String(size) : size.toFixed(1);
  return `${value < 0 ? '−' : '+'}${text}`;
}

/** The Moon counts in days. Mars counts in sols (a sol is a Mars day, explained once on Mars). */
export const dayWord = (world: Mission['world']): 'Day' | 'Sol' => (world === 'mars' ? 'Sol' : 'Day');
/** "1 more day", "2 more sols". */
export const moreDays = (n: number, world: Mission['world']) => `${n} more ${dayWord(world).toLowerCase()}${n === 1 ? '' : 's'}`;

/** "Power −12, Life Support −8" */
export const gaugeText = (deltas: readonly GaugeDelta[]) => deltas.map((d) => `${GAUGE_LABEL[d.gauge]} ${signed(d.delta)}`).join(', ');

export const effectText = (effect: Effect, world?: Mission['world']) =>
  effect.target === 'time'
    ? moreDays(effect.delta, world)
    : `${TARGET_LABEL[effect.target]} ${signed(effect.delta)}`;

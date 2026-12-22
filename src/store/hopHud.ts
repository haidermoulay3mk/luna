// Built with help from Claude (Anthropic).
// What the hopper's screen shows (updated about 10 times a second by the 3D scene).
import { create } from 'zustand';
import { SAFETY } from '../engine/flight';

export type HopPhase = 'pad' | 'flying' | 'landed' | 'crashed';

export interface HopHud {
  phase: HopPhase;
  distance: number;
  /** Target bearing relative to the nose, radians (0 = straight ahead, + = to the right). */
  bearing: number;
  altitude: number;
  climb: number;
  speed: number;
  fuel: number;
  safety: number;
  grazes: number;
  crashes: number;
  /** Seconds left to land before a solar flare dose (null = no flare warning now). */
  flareLeft: number | null;
  flareHit: boolean;
  /** The nearest rock in the way: metres to it and which side it is on (null = clear). */
  rock: { distance: number; side: 1 | -1 } | null;
  toast: { id: number; text: string; tone: 'good' | 'bad' | 'info' } | null;
}

export const initialHopHud = (): HopHud => ({
  phase: 'pad',
  distance: 0,
  bearing: 0,
  altitude: 0,
  climb: 0,
  speed: 0,
  fuel: 100,
  safety: SAFETY.start,
  grazes: 0,
  crashes: 0,
  flareLeft: null,
  flareHit: false,
  rock: null,
  toast: null,
});

export const useHopHud = create<HopHud>()(() => initialHopHud());

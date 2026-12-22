// Built with help from Claude (Anthropic).
// What surrounds a 3D view: the crash net, and the 2D drawings for devices with no WebGL.
// Nothing here may import three.js (see scene/lazy.tsx).
import { Component, type ReactNode } from 'react';
import earthUrl from '../assets/earth-1k.jpg';
import marsUrl from '../assets/mars-color-2k.jpg';
import moonUrl from '../assets/moon-color-2k.jpg';
import { gaugesOf } from '../engine/reducer';
import type { ModuleId, Parts } from '../engine/types';
import type { Body } from './space/Planet';
import { restart3D, useGfx } from './space/webgl';

/** Shown when a 3D view cannot be drawn. */
export function SceneFallback({ text = "This device can't show the 3D view. The game still works.", behindPanels = false }: { text?: string; behindPanels?: boolean }) {
  // Panels sit on top here: visible text would show through them, so only screen readers get it.
  if (behindPanels) return <p className="sr-only">{text}</p>;
  return (
    <div className="grid h-full place-items-center p-6 text-center text-white/70">
      <p>{text}</p>
    </div>
  );
}

/**
 * Catches a crash inside a 3D view and rebuilds the 3D (webgl.ts restart3D, with a back-off).
 * Luna is 3D only: there is no switch to 2D, and nothing in the game is skipped meanwhile.
 */
export function SceneBoundary({ children }: { children: ReactNode }) {
  const epoch = useGfx((s) => s.epoch);
  return <Boundary key={epoch}>{children}</Boundary>;
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Luna 3D view error', error);
    restart3D(error instanceof Error ? error.message : String(error));
  }

  render() {
    return this.state.failed ? <SceneFallback text="Restarting the 3D view…" /> : this.props.children;
  }
}

/** Where each module sits in the 2D drawing (Lite mode), so the focus ring can circle it. */
const LITE_SPOT: Partial<Record<ModuleId, [number, number, number]>> = {
  habitat: [400, 268, 70],
  solar: [180, 262, 70],
  battery: [290, 290, 34],
  greenhouse: [540, 280, 50],
  recycler: [640, 296, 32],
  oxygen: [470, 300, 30],
  shelter: [700, 270, 46],
  antenna: [610, 200, 40],
  rover: [110, 318, 34],
  bolt: [350, 318, 26],
};

/**
 * Lite mode (SPEC Part 8): the base as a flat drawing for slow computers or no WebGL.
 * Lights, battery level and plants still follow the real gauges, and the focus ring
 * circles the module the current problem is about.
 */
export function LiteBase({ focus, parts }: { focus: ModuleId | null; parts: Parts }) {
  const g = gaugesOf(parts);
  const spot = focus ? LITE_SPOT[focus] : undefined;
  const leaves = Math.max(2, Math.round((parts.food / 100) * 7));
  return (
    <svg viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label="Drawing of the base (Lite mode)">
      <defs>
        <radialGradient id="lite-earth" cx="40%" cy="35%">
          <stop offset="0%" stopColor="#7fb2ff" />
          <stop offset="100%" stopColor="#1d3c75" />
        </radialGradient>
      </defs>
      <rect width="800" height="400" fill="#04060c" />
      {Array.from({ length: 40 }, (_, i) => (
        <circle key={i} cx={(i * 197) % 800} cy={(i * 89) % 210} r={i % 7 === 0 ? 1.6 : 0.9} fill="#fff" opacity={0.5} />
      ))}
      <circle cx="120" cy="90" r="34" fill="url(#lite-earth)" />
      <ellipse cx="400" cy="420" rx="520" ry="150" fill="#8d8d96" />
      <ellipse cx="300" cy="350" rx="40" ry="8" fill="#76767f" />
      <ellipse cx="620" cy="370" rx="60" ry="10" fill="#76767f" />
      {/* Solar panels: brighter with more solar input */}
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${120 + i * 45} 230)`}>
          <rect x="18" y="20" width="4" height="40" fill="#555b66" />
          <polygon points="0,0 40,-10 44,18 4,28" fill="#1e3768" stroke="#c7d2e6" strokeWidth="1" opacity={0.45 + (parts.solar / 100) * 0.55} />
        </g>
      ))}
      {/* Battery with its charge level */}
      <rect x="272" y="258" width="36" height="60" rx="4" fill="#394155" />
      <rect x="276" y={314 - (parts.battery / 100) * 52} width="28" height={(parts.battery / 100) * 52} rx="2" fill="#FFB547" />
      {/* Habitat dome with lit windows */}
      <path d="M330 320 A70 70 0 0 1 470 320 Z" fill="#ECEAE4" />
      {[360, 395, 430].map((x) => (
        <rect key={x} x={x} y="290" width="16" height="10" rx="3" fill="#ffd27a" opacity={0.25 + (g.power / 100) * 0.75} />
      ))}
      <rect x="455" y="292" width="30" height="26" rx="5" fill="#ECEAE4" />
      {/* Greenhouse with plants that grow with food */}
      <rect x="500" y="262" width="80" height="56" rx="10" fill="#bfe8ff" opacity={0.35} stroke="#dff3ff" />
      {Array.from({ length: leaves }, (_, i) => (
        <ellipse key={i} cx={510 + i * 10} cy={308} rx="4" ry={6 + (parts.food / 100) * 6} fill="#8BD450" />
      ))}
      <rect x="620" y="280" width="36" height="36" rx="6" fill="#d6dbe3" />
      {/* Antenna */}
      <line x1="610" y1="262" x2="610" y2="210" stroke="#9aa0aa" strokeWidth="4" />
      <path d="M585 205 Q610 230 635 205 Z" fill="#ECEAE4" />
      {/* Shelter mound */}
      <path d="M660 320 Q700 240 745 320 Z" fill="#7d7d86" />
      <rect x="690" y="294" width="20" height="26" rx="3" fill="#2a2d33" />
      {/* Rover and BOLT */}
      <rect x="90" y="304" width="44" height="16" rx="4" fill="#d9dbe0" />
      <circle cx="98" cy="322" r="6" fill="#2a2d33" />
      <circle cx="126" cy="322" r="6" fill="#2a2d33" />
      <rect x="340" y="304" width="20" height="18" rx="4" fill="#FFD84D" />
      <circle cx="350" cy="312" r="4" fill="#1b1d22" />
      {spot && <circle cx={spot[0]} cy={spot[1]} r={spot[2]} fill="none" stroke="#7cf0ff" strokeWidth="3" strokeDasharray="8 6" />}
    </svg>
  );
}

const LITE_MAP: Record<Body, string> = { earth: earthUrl, moon: moonUrl, mars: marsUrl };

/** Lite mode: the NASA map as a shaded circle (no WebGL). */
export function LiteHero({ body }: { body: Body }) {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      <div
        className="absolute right-[-18vh] top-[12vh] aspect-square h-[62vh] rounded-full max-sm:right-[-25vw] max-sm:top-[-6vh] max-sm:h-auto max-sm:w-[85vw]"
        style={{
          backgroundImage: `radial-gradient(circle at 28% 45%, transparent 35%, rgb(5 7 13 / 0.55) 62%, rgb(5 7 13 / 0.96) 80%), url(${LITE_MAP[body]})`,
          backgroundSize: 'cover, 200% 100%',
          backgroundPosition: 'center, 30% center',
        }}
      />
    </div>
  );
}
